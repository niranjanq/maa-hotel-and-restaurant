import { neon, neonConfig, Pool } from '@neondatabase/serverless';
import { randomBytes } from 'node:crypto';
import { localFallbackDb } from './local-fallback-db.server';
import { MAA_MENU_SEED } from './maa-menu-seed';
import { deleteStorageObject } from './neon-storage.server';
import {
  getAllowedPreviousStatuses,
  type ActiveTableProfile,
  type GalleryImage,
  type NeonMenuItem,
  type OrderStatus,
  type PaidSessionHistoryItem,
  type QrOrderItem,
  type QrOrderWithItems,
  type RestaurantTable,
  type TableSessionSource,
  type TableSessionStatus,
  type TableSessionSummary,
  type TeamMember,
  type TeamMemberGroup,
} from './qr-types';

if (typeof globalThis.WebSocket !== 'undefined') {
  neonConfig.webSocketConstructor = globalThis.WebSocket;
}

export class GalleryLimitError extends Error {}

const SCHEMA_VERSION = 5;

const globalForNeon = globalThis as unknown as {
  __maaNeonPool?: Pool | undefined;
  __maaNeonSchemaReady?: Promise<void> | undefined;
  __maaNeonSchemaVersion?: number | undefined;
};

function getDatabaseUrl(): string {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error('DATABASE_URL is missing in environment.');
  }
  return connectionString;
}

/** Run a parameterized SQL query over Neon's HTTP fetch driver (zero WebSocket dependency). */
async function dbQuery<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; rowCount: number }> {
  const sql = neon(getDatabaseUrl());
  const rows = (await sql.query(text, params)) as T[];
  return { rows, rowCount: rows.length };
}

function isConnectivityError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (err instanceof TableConflictError || err instanceof TableNotFoundError || err instanceof OrderValidationError) {
    return false;
  }
  const msg = String((err as { message?: unknown }).message ?? err);
  const name = String((err as { name?: unknown }).name ?? '');
  return (
    name === 'ErrorEvent' ||
    msg.includes('fetch failed') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('EAI_AGAIN') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('Error connecting to database') ||
    msg.includes('WebSocket')
  );
}

function mapLocalError(err: unknown): never {
  if (err instanceof Error) {
    if (err.message.startsWith('CONFLICT:')) throw new TableConflictError(err.message.slice(9));
    if (err.message.startsWith('NOT_FOUND:')) throw new TableNotFoundError(err.message.slice(10));
    if (err.message.startsWith('ORDER_404:')) throw new OrderValidationError(err.message.slice(10), 404);
    if (err.message.startsWith('ORDER_409:')) throw new OrderValidationError(err.message.slice(10), 409);
    if (err.message.startsWith('ORDER_400:')) throw new OrderValidationError(err.message.slice(10), 400);
  }
  throw err;
}

async function withNeonFallback<T>(neonFn: () => Promise<T>, localFn: () => T): Promise<T> {
  try {
    return await neonFn();
  } catch (err) {
    if (!isConnectivityError(err)) throw err;
    try {
      return localFn();
    } catch (localErr) {
      mapLocalError(localErr);
    }
  }
}

export function getNeonPool(): Pool {
  if (globalForNeon.__maaNeonPool) return globalForNeon.__maaNeonPool;
  const pool = new Pool({ connectionString: getDatabaseUrl() });
  globalForNeon.__maaNeonPool = pool;
  return pool;
}

function generateQrSlug(tableNumber: number): string {
  const padded = String(tableNumber).padStart(2, '0');
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(5);
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += alphabet[bytes[i]! % alphabet.length];
  }
  return `t${padded}-${suffix}`;
}

function generateOrderCode(): string {
  return `MAA-${randomBytes(3).toString('hex').toUpperCase()}`;
}

/** Ensure Neon Postgres tables, indexes, and initial seed rows exist. */
export async function ensureNeonSchema(): Promise<void> {
  if (globalForNeon.__maaNeonSchemaReady && globalForNeon.__maaNeonSchemaVersion === SCHEMA_VERSION) {
    return globalForNeon.__maaNeonSchemaReady;
  }
  globalForNeon.__maaNeonSchemaVersion = SCHEMA_VERSION;

  globalForNeon.__maaNeonSchemaReady = (async () => {
    const sql = neon(getDatabaseUrl());
    const statements = [
      `CREATE EXTENSION IF NOT EXISTS pgcrypto`,
      `CREATE TABLE IF NOT EXISTS tables (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        table_number INTEGER NOT NULL,
        label TEXT NOT NULL DEFAULT '',
        capacity INTEGER,
        qr_slug TEXT NOT NULL UNIQUE,
        is_active BOOLEAN NOT NULL DEFAULT true,
        deleted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS tables_active_number_uidx ON tables(table_number) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS menu_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        name_hi TEXT NOT NULL DEFAULT '',
        name_or TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        description_hi TEXT NOT NULL DEFAULT '',
        description_or TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL,
        portion TEXT NOT NULL DEFAULT '',
        price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),
        is_veg BOOLEAN NOT NULL DEFAULT false,
        is_available BOOLEAN NOT NULL DEFAULT true,
        image_url TEXT NOT NULL DEFAULT '',
        storage_key TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `ALTER TABLE menu_items DROP CONSTRAINT IF EXISTS menu_items_category_check`,
      `ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS portion TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS is_veg BOOLEAN NOT NULL DEFAULT false`,
      `CREATE UNIQUE INDEX IF NOT EXISTS menu_items_category_name_uidx ON menu_items(category, name)`,
      `CREATE INDEX IF NOT EXISTS menu_items_avail_idx ON menu_items(is_available, category, created_at)`,
      `CREATE TABLE IF NOT EXISTS table_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        table_id UUID NOT NULL REFERENCES tables(id),
        table_number_snapshot INTEGER NOT NULL,
        guest_name TEXT NOT NULL,
        guest_email TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'QR' CHECK (source IN ('QR', 'WEBSITE')),
        session_token TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAID_CLOSED')),
        opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        closed_at TIMESTAMPTZ
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_session_per_table ON table_sessions(table_id) WHERE status = 'ACTIVE'`,
      `CREATE TABLE IF NOT EXISTS orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_code TEXT NOT NULL UNIQUE,
        table_id UUID NOT NULL REFERENCES tables(id),
        session_id UUID REFERENCES table_sessions(id),
        table_number_snapshot INTEGER NOT NULL,
        customer_name TEXT NOT NULL,
        customer_email TEXT NOT NULL DEFAULT '',
        total_amount INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'NEW',
        tracking_token TEXT NOT NULL DEFAULT '',
        received_at TIMESTAMPTZ,
        preparing_at TIMESTAMPTZ,
        served_at TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        cancellation_reason TEXT,
        cancelled_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES table_sessions(id)`,
      `CREATE INDEX IF NOT EXISTS orders_session_idx ON orders(session_id, created_at)`,
      `ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check`,
      `ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN ('NEW','RECEIVED','PREPARING','SERVED','PAID','CANCELLED'))`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_token TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS preparing_at TIMESTAMPTZ`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS served_at TIMESTAMPTZ`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancellation_reason TEXT`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ`,
      `CREATE OR REPLACE FUNCTION enforce_order_status_forward()
       RETURNS TRIGGER AS $$
       BEGIN
         IF OLD.status = NEW.status THEN
           RETURN NEW;
         END IF;
         IF OLD.status IN ('PAID', 'CANCELLED') THEN
           RAISE EXCEPTION 'Order is in terminal status % and cannot transition to %', OLD.status, NEW.status;
         END IF;
         IF NOT (
           (OLD.status = 'NEW' AND NEW.status IN ('RECEIVED', 'CANCELLED')) OR
           (OLD.status = 'RECEIVED' AND NEW.status IN ('PREPARING', 'CANCELLED')) OR
           (OLD.status = 'PREPARING' AND NEW.status = 'SERVED') OR
           (OLD.status = 'SERVED' AND NEW.status = 'PAID')
         ) THEN
           RAISE EXCEPTION 'Invalid forward status transition from % to %', OLD.status, NEW.status;
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql`,
      `DROP TRIGGER IF EXISTS trg_enforce_order_status_forward ON orders`,
      `CREATE TRIGGER trg_enforce_order_status_forward
       BEFORE UPDATE OF status ON orders
       FOR EACH ROW
       EXECUTE FUNCTION enforce_order_status_forward()`,
      `CREATE INDEX IF NOT EXISTS orders_created_idx ON orders(created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS order_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        menu_item_id UUID NOT NULL,
        item_name_snapshot TEXT NOT NULL,
        unit_price_snapshot INTEGER NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
        line_total INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS gallery_images (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        image_url TEXT NOT NULL,
        storage_key TEXT NOT NULL DEFAULT '',
        blur_placeholder TEXT NOT NULL DEFAULT '',
        width INTEGER NOT NULL DEFAULT 0,
        height INTEGER NOT NULL DEFAULT 0,
        caption TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'restaurant',
        is_featured_hero BOOLEAN NOT NULL DEFAULT false,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_visible BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS team_members (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        role_title TEXT NOT NULL,
        group_type TEXT NOT NULL DEFAULT 'CHEF' CHECK (group_type IN ('OWNER', 'CHEF', 'STAFF')),
        bio_or_specialty TEXT NOT NULL DEFAULT '',
        image_url TEXT,
        storage_key TEXT NOT NULL DEFAULT '',
        blur_placeholder TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_visible BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS team_members_order_idx ON team_members(group_type, sort_order, created_at)`,
    ];

    for (const stmt of statements) {
      await sql.query(stmt);
    }

    // Backfill any unpaid legacy orders without session_id into an ACTIVE session per table
    const orphanOrders = (await sql.query(
      `SELECT DISTINCT ON (table_id) table_id, table_number_snapshot, customer_name, customer_email
       FROM orders
       WHERE session_id IS NULL AND status NOT IN ('PAID', 'CANCELLED')
       ORDER BY table_id, created_at ASC`,
    )) as Array<Record<string, unknown>>;

    for (const row of orphanOrders) {
      const tableId = String(row['table_id']);
      const token = randomBytes(24).toString('hex');
      await sql.query(
        `INSERT INTO table_sessions (table_id, table_number_snapshot, guest_name, guest_email, source, session_token, status)
         VALUES ($1, $2, $3, $4, 'QR', $5, 'ACTIVE')
         ON CONFLICT (table_id) WHERE status = 'ACTIVE' DO NOTHING`,
        [
          tableId,
          Number(row['table_number_snapshot']),
          String(row['customer_name'] ?? 'Guest'),
          String(row['customer_email'] ?? ''),
          token,
        ],
      );
      const sessRows = (await sql.query(
        `SELECT id FROM table_sessions WHERE table_id = $1 AND status = 'ACTIVE' LIMIT 1`,
        [tableId],
      )) as Array<Record<string, unknown>>;
      const sessId = sessRows[0]?.['id'];
      if (sessId) {
        await sql.query(
          `UPDATE orders SET session_id = $1
           WHERE table_id = $2 AND session_id IS NULL AND status NOT IN ('PAID', 'CANCELLED')`,
          [String(sessId), tableId],
        );
      }
    }

    // Seed 10 initial tables if empty
    const tableCount = (await sql.query('SELECT COUNT(*)::text AS c FROM tables')) as { c: string }[];
    if (Number(tableCount[0]?.c ?? 0) === 0) {
      for (let n = 1; n <= 10; n++) {
        await sql.query(
          `INSERT INTO tables (table_number, label, capacity, qr_slug, is_active)
           VALUES ($1, '', 4, $2, true)
           ON CONFLICT DO NOTHING`,
          [n, generateQrSlug(n)],
        );
      }
    }

    // Seed starter team_members if empty
    const teamCount = (await sql.query('SELECT COUNT(*)::text AS c FROM team_members')) as { c: string }[];
    if (Number(teamCount[0]?.c ?? 0) === 0) {
      const starterTeam: Array<{
        name: string;
        role_title: string;
        group_type: TeamMemberGroup;
        bio_or_specialty: string;
        sort_order: number;
      }> = [
        {
          name: 'Owner Name',
          role_title: 'Owner & Host',
          group_type: 'OWNER',
          bio_or_specialty:
            'Every plate at MAA Hotel and Restaurant carries the warmth of coastal Odisha—fresh seafood from Chandipur, unhurried family hospitality, and a table where everyone is welcome.',
          sort_order: 0,
        },
        {
          name: 'Head Chef',
          role_title: 'Executive Kitchen Lead',
          group_type: 'CHEF',
          bio_or_specialty: 'Signature Odia Thalis, Handi Chicken & slow-simmered homestyle curries',
          sort_order: 1,
        },
        {
          name: 'Tandoor & Grill Specialist',
          role_title: 'Clay Oven Master',
          group_type: 'CHEF',
          bio_or_specialty: 'Char-kissed Tandoori Chicken, Pomfret Tandoor & butter-brushed naans',
          sort_order: 2,
        },
        {
          name: 'Coastal Seafood Chef',
          role_title: 'Seafood & Curry Specialist',
          group_type: 'CHEF',
          bio_or_specialty: 'Fresh Chandipur Crab Masala, Prawn Malai Curry & Fish Kalia',
          sort_order: 3,
        },
        {
          name: 'Guest Care & Floor Lead',
          role_title: 'Dining Room Host',
          group_type: 'STAFF',
          bio_or_specialty: 'Walk-in table seating, rooftop hospitality & family dining care',
          sort_order: 4,
        },
      ];
      for (const m of starterTeam) {
        await sql.query(
          `INSERT INTO team_members (name, role_title, group_type, bio_or_specialty, image_url, storage_key, blur_placeholder, sort_order, is_visible)
           VALUES ($1, $2, $3, $4, NULL, '', '', $5, true)`,
          [m.name, m.role_title, m.group_type, m.bio_or_specialty, m.sort_order],
        );
      }
    }

    // Seed full MAA menu if empty
    const menuCount = (await sql.query('SELECT COUNT(*)::text AS c FROM menu_items')) as { c: string }[];
    if (Number(menuCount[0]?.c ?? 0) === 0) {
      for (const item of MAA_MENU_SEED) {
        await sql.query(
          `INSERT INTO menu_items (
            name, category, portion, price, is_veg, is_available, image_url, storage_key
          ) VALUES ($1,$2,$3,$4,$5,true,$6,'')
          ON CONFLICT (category, name) DO NOTHING`,
          [item.name, item.category, item.portion, item.price_paise, item.is_veg, item.image_url],
        );
      }
    }
  })().catch(err => {
    globalForNeon.__maaNeonSchemaReady = undefined;
    throw err;
  });

  return globalForNeon.__maaNeonSchemaReady;
}

function mapTable(row: Record<string, unknown>): RestaurantTable {
  return {
    id: String(row['id']),
    table_number: Number(row['table_number']),
    label: String(row['label'] ?? ''),
    capacity: row['capacity'] === null || row['capacity'] === undefined ? null : Number(row['capacity']),
    qr_slug: String(row['qr_slug']),
    is_active: Boolean(row['is_active']),
    deleted_at: row['deleted_at'] ? new Date(String(row['deleted_at'])).toISOString() : null,
    created_at: new Date(String(row['created_at'])).toISOString(),
    updated_at: new Date(String(row['updated_at'])).toISOString(),
    open_orders_count:
      row['open_orders_count'] !== undefined ? Number(row['open_orders_count']) : undefined,
  };
}

function mapMenuItem(row: Record<string, unknown>): NeonMenuItem {
  return {
    id: String(row['id']),
    name: String(row['name']),
    name_hi: String(row['name_hi'] ?? ''),
    name_or: String(row['name_or'] ?? ''),
    description: String(row['description'] ?? ''),
    description_hi: String(row['description_hi'] ?? ''),
    description_or: String(row['description_or'] ?? ''),
    category: String(row['category']) as NeonMenuItem['category'],
    portion: String(row['portion'] ?? ''),
    price: Number(row['price']),
    is_veg: Boolean(row['is_veg']),
    is_available: Boolean(row['is_available']),
    image_url: String(row['image_url'] ?? ''),
    storage_key: String(row['storage_key'] ?? ''),
    created_at: new Date(String(row['created_at'])).toISOString(),
    updated_at: new Date(String(row['updated_at'])).toISOString(),
  };
}

function mapTableSessionSummary(s: Record<string, unknown>): TableSessionSummary {
  return {
    id: String(s['id']),
    table_id: String(s['table_id']),
    table_number: Number(s['table_number_snapshot']),
    guest_name: String(s['guest_name']),
    guest_email: String(s['guest_email'] ?? ''),
    source: (String(s['source'] ?? 'QR') as TableSessionSource),
    session_token: String(s['session_token']),
    status: (String(s['status'] ?? 'ACTIVE') as TableSessionStatus),
    opened_at: new Date(String(s['opened_at'])).toISOString(),
    closed_at: s['closed_at'] ? new Date(String(s['closed_at'])).toISOString() : null,
  };
}

function mapOrderRow(o: Record<string, unknown>, items: QrOrderItem[]): QrOrderWithItems {
  return {
    id: String(o['id']),
    order_code: String(o['order_code']),
    table_id: String(o['table_id']),
    session_id: o['session_id'] ? String(o['session_id']) : null,
    table_number_snapshot: Number(o['table_number_snapshot']),
    customer_name: String(o['customer_name']),
    customer_email: String(o['customer_email'] ?? ''),
    total_amount: Number(o['total_amount']),
    status: String(o['status']) as OrderStatus,
    tracking_token: o['tracking_token'] ? String(o['tracking_token']) : undefined,
    received_at: o['received_at'] ? new Date(String(o['received_at'])).toISOString() : null,
    preparing_at: o['preparing_at'] ? new Date(String(o['preparing_at'])).toISOString() : null,
    served_at: o['served_at'] ? new Date(String(o['served_at'])).toISOString() : null,
    paid_at: o['paid_at'] ? new Date(String(o['paid_at'])).toISOString() : null,
    cancellation_reason: o['cancellation_reason'] ? String(o['cancellation_reason']) : null,
    cancelled_at: o['cancelled_at'] ? new Date(String(o['cancelled_at'])).toISOString() : null,
    created_at: new Date(String(o['created_at'])).toISOString(),
    updated_at: new Date(String(o['updated_at'])).toISOString(),
    items,
  };
}

function mapGalleryImage(row: Record<string, unknown>): GalleryImage {
  return {
    id: String(row['id']),
    image_url: String(row['image_url']),
    storage_key: String(row['storage_key'] ?? ''),
    blur_placeholder: String(row['blur_placeholder'] ?? ''),
    width: Number(row['width'] ?? 0),
    height: Number(row['height'] ?? 0),
    caption: String(row['caption'] ?? ''),
    category: String(row['category'] ?? 'restaurant'),
    is_featured_hero: Boolean(row['is_featured_hero']),
    sort_order: Number(row['sort_order'] ?? 0),
    is_visible: Boolean(row['is_visible']),
    created_at: new Date(String(row['created_at'])).toISOString(),
  };
}

/* ========================= TABLES CRUD ========================= */

export async function listTables(includeArchived = true): Promise<RestaurantTable[]> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const where = includeArchived ? '' : 'WHERE t.deleted_at IS NULL';
      const res = await dbQuery(
        `
        SELECT
          t.*,
          (
            SELECT COUNT(*)::int
            FROM orders o
            WHERE o.table_id = t.id AND o.status NOT IN ('PAID','CANCELLED')
          ) AS open_orders_count
        FROM tables t
        ${where}
        ORDER BY (t.deleted_at IS NOT NULL) ASC, t.table_number ASC, t.created_at ASC
        `,
      );
      return res.rows.map(r => mapTable(r));
    },
    () => localFallbackDb.listTables(includeArchived),
  );
}

export async function getActiveTableByNumber(tableNumber: number): Promise<RestaurantTable | null> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const res = await dbQuery(
        `SELECT * FROM tables WHERE table_number = $1 AND is_active = true AND deleted_at IS NULL LIMIT 1`,
        [tableNumber],
      );
      const row = res.rows[0];
      return row ? mapTable(row) : null;
    },
    () => {
      const tables = localFallbackDb.listTables(false);
      return tables.find(t => t.table_number === tableNumber && t.is_active) ?? null;
    },
  );
}

export async function getActiveTableBySlug(qrSlug: string): Promise<RestaurantTable | null> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const res = await dbQuery(
        `SELECT * FROM tables WHERE qr_slug = $1 AND is_active = true AND deleted_at IS NULL LIMIT 1`,
        [qrSlug.trim()],
      );
      const row = res.rows[0];
      return row ? mapTable(row) : null;
    },
    () => localFallbackDb.getActiveTableBySlug(qrSlug),
  );
}

export async function createTable(input: {
  table_number: number;
  label?: string | undefined;
  capacity?: number | null | undefined;
}): Promise<RestaurantTable> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const conflict = await dbQuery(
        'SELECT id FROM tables WHERE table_number = $1 AND deleted_at IS NULL LIMIT 1',
        [input.table_number],
      );
      if (conflict.rows.length > 0) {
        throw new TableConflictError(`Table ${input.table_number} already exists.`);
      }

      const res = await dbQuery(
        `INSERT INTO tables (table_number, label, capacity, qr_slug, is_active)
         VALUES ($1, $2, $3, $4, true)
         RETURNING *, 0 AS open_orders_count`,
        [input.table_number, (input.label ?? '').trim(), input.capacity ?? null, generateQrSlug(input.table_number)],
      );
      return mapTable(res.rows[0]!);
    },
    () => localFallbackDb.createTable(input),
  );
}

export async function updateTable(
  id: string,
  patch: {
    table_number?: number | undefined;
    label?: string | undefined;
    capacity?: number | null | undefined;
    is_active?: boolean | undefined;
  },
): Promise<RestaurantTable> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const currentRes = await dbQuery('SELECT * FROM tables WHERE id = $1 AND deleted_at IS NULL', [id]);
      const current = currentRes.rows[0];
      if (!current) throw new TableNotFoundError('Table not found.');

      const nextNumber = patch.table_number ?? Number(current['table_number']);
      if (nextNumber !== Number(current['table_number'])) {
        const conflict = await dbQuery(
          'SELECT id FROM tables WHERE table_number = $1 AND deleted_at IS NULL AND id <> $2 LIMIT 1',
          [nextNumber, id],
        );
        if (conflict.rows.length > 0) {
          throw new TableConflictError(`Table ${nextNumber} is already in use.`);
        }
      }

      const res = await dbQuery(
        `UPDATE tables
         SET table_number = $1, label = $2, capacity = $3, is_active = $4, updated_at = now()
         WHERE id = $5
         RETURNING *, (SELECT COUNT(*)::int FROM orders o WHERE o.table_id = tables.id AND o.status IN ('NEW','PREPARING','SERVED')) AS open_orders_count`,
        [
          nextNumber,
          patch.label !== undefined ? patch.label.trim() : String(current['label'] ?? ''),
          patch.capacity !== undefined ? patch.capacity : current['capacity'],
          patch.is_active !== undefined ? patch.is_active : Boolean(current['is_active']),
          id,
        ],
      );
      return mapTable(res.rows[0]!);
    },
    () => localFallbackDb.updateTable(id, patch),
  );
}

export async function rotateTableQr(id: string): Promise<RestaurantTable> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const currentRes = await dbQuery('SELECT * FROM tables WHERE id = $1 AND deleted_at IS NULL', [id]);
      const current = currentRes.rows[0];
      if (!current) throw new TableNotFoundError('Table not found.');

      const nextSlug = generateQrSlug(Number(current['table_number']));
      const res = await dbQuery(
        `UPDATE tables SET qr_slug = $1, updated_at = now() WHERE id = $2
         RETURNING *, (SELECT COUNT(*)::int FROM orders o WHERE o.table_id = tables.id AND o.status IN ('NEW','PREPARING','SERVED')) AS open_orders_count`,
        [nextSlug, id],
      );
      return mapTable(res.rows[0]!);
    },
    () => localFallbackDb.rotateTableQr(id),
  );
}

export async function softDeleteTable(id: string): Promise<void> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const currentRes = await dbQuery('SELECT * FROM tables WHERE id = $1 AND deleted_at IS NULL', [id]);
      const current = currentRes.rows[0];
      if (!current) throw new TableNotFoundError('Table not found.');

      const openRes = await dbQuery<{ c: string }>(
        `SELECT COUNT(*)::text AS c FROM orders WHERE table_id = $1 AND status NOT IN ('PAID','CANCELLED')`,
        [id],
      );
      const openCount = Number(openRes.rows[0]?.c ?? 0);
      if (openCount > 0) {
        throw new TableConflictError(
          `Table ${current['table_number']} has ${openCount} open order(s). Settle them before deleting.`,
        );
      }

      await dbQuery(`UPDATE tables SET deleted_at = now(), is_active = false, updated_at = now() WHERE id = $1`, [
        id,
      ]);
    },
    () => localFallbackDb.softDeleteTable(id),
  );
}

/* ========================= MENU ITEMS CRUD ========================= */

export async function listMenuItems(onlyAvailable = false): Promise<NeonMenuItem[]> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const where = onlyAvailable ? 'WHERE is_available = true' : '';
      const res = await dbQuery(`SELECT * FROM menu_items ${where} ORDER BY created_at ASC, name ASC`);
      return res.rows.map(r => mapMenuItem(r));
    },
    () => localFallbackDb.listMenuItems(onlyAvailable),
  );
}

export async function upsertMenuItem(input: {
  id?: string | undefined;
  name: string;
  name_hi?: string | undefined;
  name_or?: string | undefined;
  description?: string | undefined;
  description_hi?: string | undefined;
  description_or?: string | undefined;
  category: string;
  portion?: string | undefined;
  price: number;
  is_veg: boolean;
  is_available: boolean;
  image_url?: string | undefined;
  storage_key?: string | undefined;
}): Promise<NeonMenuItem> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      if (input.id) {
        const prevRes = await dbQuery('SELECT storage_key FROM menu_items WHERE id = $1', [input.id]);
        const prevKey = String(prevRes.rows[0]?.['storage_key'] ?? '');
        const nextKey = input.storage_key ?? prevKey;

        if (prevKey && input.storage_key !== undefined && input.storage_key !== prevKey) {
          await deleteStorageObject(prevKey).catch(() => {});
        }

        const res = await dbQuery(
          `UPDATE menu_items
           SET name = $1, name_hi = $2, name_or = $3, description = $4, description_hi = $5, description_or = $6,
               category = $7, portion = $8, price = $9, is_veg = $10, is_available = $11,
               image_url = COALESCE(NULLIF($12, ''), image_url), storage_key = $13, updated_at = now()
           WHERE id = $14
           RETURNING *`,
          [
            input.name.trim(),
            (input.name_hi ?? '').trim(),
            (input.name_or ?? '').trim(),
            (input.description ?? '').trim(),
            (input.description_hi ?? '').trim(),
            (input.description_or ?? '').trim(),
            input.category,
            (input.portion ?? '').trim(),
            input.price,
            input.is_veg,
            input.is_available,
            (input.image_url ?? '').trim(),
            nextKey,
            input.id,
          ],
        );
        if (res.rows.length === 0) throw new TableNotFoundError('Menu item not found.');
        return mapMenuItem(res.rows[0]!);
      }

      const res = await dbQuery(
        `INSERT INTO menu_items (
           name, name_hi, name_or, description, description_hi, description_or,
           category, portion, price, is_veg, is_available, image_url, storage_key
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [
          input.name.trim(),
          (input.name_hi ?? '').trim(),
          (input.name_or ?? '').trim(),
          (input.description ?? '').trim(),
          (input.description_hi ?? '').trim(),
          (input.description_or ?? '').trim(),
          input.category,
          (input.portion ?? '').trim(),
          input.price,
          input.is_veg,
          input.is_available,
          (input.image_url ?? '').trim(),
          (input.storage_key ?? '').trim(),
        ],
      );
      return mapMenuItem(res.rows[0]!);
    },
    () => localFallbackDb.upsertMenuItem(input),
  );
}

export async function deleteMenuItem(id: string): Promise<void> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const res = await dbQuery('DELETE FROM menu_items WHERE id = $1 RETURNING storage_key', [id]);
      if (res.rows.length === 0) throw new TableNotFoundError('Menu item not found.');
      const key = String(res.rows[0]?.['storage_key'] ?? '');
      if (key) {
        await deleteStorageObject(key).catch(() => {});
      }
    },
    () => localFallbackDb.deleteMenuItem(id),
  );
}

/* ========================= ORDERS (SERVER-SIDE PRICING) ========================= */

export async function createQrOrder(input: {
  qr_slug: string;
  customer_name: string;
  customer_email?: string | undefined;
  source?: TableSessionSource | undefined;
  items: Array<{ menu_item_id: string; quantity: number }>;
}): Promise<{ order: QrOrderWithItems; session: TableSessionSummary }> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const table = await getActiveTableBySlug(input.qr_slug);
      if (!table) {
        throw new OrderValidationError('This table QR is no longer active—please ask your server.', 404);
      }

      const pool = getNeonPool();
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const requestedIds = input.items.map(i => i.menu_item_id);
        const menuRes = await client.query(
          'SELECT id, name, price, is_available FROM menu_items WHERE id = ANY($1::uuid[]) AND is_available = true',
          [requestedIds],
        );
        const menuById = new Map<string, { id: string; name: string; price: number }>();
        for (const row of menuRes.rows as Record<string, unknown>[]) {
          menuById.set(String(row['id']), {
            id: String(row['id']),
            name: String(row['name']),
            price: Number(row['price']),
          });
        }

        let totalAmount = 0;
        const resolvedLines: Array<{
          menu_item_id: string;
          item_name_snapshot: string;
          unit_price_snapshot: number;
          quantity: number;
          line_total: number;
        }> = [];

        for (const line of input.items) {
          if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) {
            throw new OrderValidationError('Item quantity must be between 1 and 20.', 400);
          }
          const dish = menuById.get(line.menu_item_id);
          if (!dish) {
            throw new OrderValidationError('One or more selected dishes are unavailable.', 400);
          }
          const lineTotal = dish.price * line.quantity;
          totalAmount += lineTotal;
          resolvedLines.push({
            menu_item_id: dish.id,
            item_name_snapshot: dish.name,
            unit_price_snapshot: dish.price,
            quantity: line.quantity,
            line_total: lineTotal,
          });
        }

        // Find or atomically create the single ACTIVE table_sessions profile for this table
        const existingSessRes = await client.query(
          `SELECT * FROM table_sessions WHERE table_id = $1 AND status = 'ACTIVE' FOR UPDATE LIMIT 1`,
          [table.id],
        );
        let sessionRow = existingSessRes.rows[0] as Record<string, unknown> | undefined;
        if (!sessionRow) {
          const freshToken = randomBytes(24).toString('hex');
          const source: TableSessionSource = input.source === 'WEBSITE' ? 'WEBSITE' : 'QR';
          const insSessRes = await client.query(
            `INSERT INTO table_sessions (
               table_id, table_number_snapshot, guest_name, guest_email, source, session_token, status
             ) VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
             ON CONFLICT (table_id) WHERE status = 'ACTIVE' DO NOTHING
             RETURNING *`,
            [
              table.id,
              table.table_number,
              input.customer_name.trim(),
              (input.customer_email ?? '').trim(),
              source,
              freshToken,
            ],
          );
          sessionRow = insSessRes.rows[0] as Record<string, unknown> | undefined;
          if (!sessionRow) {
            const retryRes = await client.query(
              `SELECT * FROM table_sessions WHERE table_id = $1 AND status = 'ACTIVE' LIMIT 1`,
              [table.id],
            );
            sessionRow = retryRes.rows[0] as Record<string, unknown>;
          }
        }
        const sessionId = String(sessionRow['id']);

        const orderCode = generateOrderCode();
        const trackingToken = randomBytes(16).toString('hex');
        const orderRes = await client.query(
          `INSERT INTO orders (order_code, table_id, session_id, table_number_snapshot, customer_name, customer_email, total_amount, status, tracking_token)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'NEW', $8)
           RETURNING *`,
          [
            orderCode,
            table.id,
            sessionId,
            table.table_number,
            input.customer_name.trim(),
            (input.customer_email ?? '').trim(),
            totalAmount,
            trackingToken,
          ],
        );
        const orderRow = orderRes.rows[0] as Record<string, unknown>;
        const orderId = String(orderRow['id']);

        const insertedItems: QrOrderItem[] = [];
        for (const line of resolvedLines) {
          const itemRes = await client.query(
            `INSERT INTO order_items (order_id, menu_item_id, item_name_snapshot, unit_price_snapshot, quantity, line_total)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
              orderId,
              line.menu_item_id,
              line.item_name_snapshot,
              line.unit_price_snapshot,
              line.quantity,
              line.line_total,
            ],
          );
          const r = itemRes.rows[0] as Record<string, unknown>;
          insertedItems.push({
            id: String(r['id']),
            order_id: orderId,
            menu_item_id: String(r['menu_item_id']),
            item_name_snapshot: String(r['item_name_snapshot']),
            unit_price_snapshot: Number(r['unit_price_snapshot']),
            quantity: Number(r['quantity']),
            line_total: Number(r['line_total']),
          });
        }

        await client.query('COMMIT');

        return {
          order: mapOrderRow(orderRow, insertedItems),
          session: mapTableSessionSummary(sessionRow),
        };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    () => localFallbackDb.createQrOrder(input),
  );
}

export async function listQrOrders(limit = 150): Promise<QrOrderWithItems[]> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const ordersRes = await dbQuery('SELECT * FROM orders ORDER BY created_at DESC LIMIT $1', [limit]);
      if (ordersRes.rows.length === 0) return [];

      const orderIds = ordersRes.rows.map(r => String(r['id']));
      const itemsRes = await dbQuery('SELECT * FROM order_items WHERE order_id = ANY($1::uuid[])', [orderIds]);

      const itemsByOrder = new Map<string, QrOrderItem[]>();
      for (const row of itemsRes.rows) {
        const oid = String(row['order_id']);
        const arr = itemsByOrder.get(oid) ?? [];
        arr.push({
          id: String(row['id']),
          order_id: oid,
          menu_item_id: String(row['menu_item_id']),
          item_name_snapshot: String(row['item_name_snapshot']),
          unit_price_snapshot: Number(row['unit_price_snapshot']),
          quantity: Number(row['quantity']),
          line_total: Number(row['line_total']),
        });
        itemsByOrder.set(oid, arr);
      }

      return ordersRes.rows.map(o => mapOrderRow(o, itemsByOrder.get(String(o['id'])) ?? []));
    },
    () => localFallbackDb.listQrOrders(limit),
  );
}

export async function getOrderByIdWithToken(id: string, trackingToken: string): Promise<QrOrderWithItems | null> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const orderRes = await dbQuery(
        'SELECT * FROM orders WHERE id = $1 AND tracking_token = $2 LIMIT 1',
        [id, trackingToken.trim()],
      );
      const o = orderRes.rows[0];
      if (!o) return null;
      const itemsRes = await dbQuery('SELECT * FROM order_items WHERE order_id = $1', [id]);
      const items: QrOrderItem[] = itemsRes.rows.map(row => ({
        id: String(row['id']),
        order_id: String(row['order_id']),
        menu_item_id: String(row['menu_item_id']),
        item_name_snapshot: String(row['item_name_snapshot']),
        unit_price_snapshot: Number(row['unit_price_snapshot']),
        quantity: Number(row['quantity']),
        line_total: Number(row['line_total']),
      }));
      return mapOrderRow(o, items);
    },
    () => localFallbackDb.getOrderByIdWithToken(id, trackingToken),
  );
}

export async function updateQrOrderStatus(
  id: string,
  status: OrderStatus,
  cancellationReason?: string,
): Promise<QrOrderWithItems> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const allowedPrevious = getAllowedPreviousStatuses(status);
      if (allowedPrevious.length === 0) {
        throw new OrderValidationError('Status cannot be reversed or skipped.', 409);
      }

      const stageTimestampSet =
        status === 'RECEIVED'
          ? ', received_at = now()'
          : status === 'PREPARING'
            ? ', preparing_at = now()'
            : status === 'SERVED'
              ? ', served_at = now()'
              : status === 'PAID'
                ? ', paid_at = now()'
                : status === 'CANCELLED'
                  ? ', cancelled_at = now()'
                  : '';

      const pool = getNeonPool();
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const cleanReason = (cancellationReason ?? '').trim();
        const orderRes =
          status === 'CANCELLED'
            ? await client.query(
                `UPDATE orders SET status = $1, updated_at = now()${stageTimestampSet}, cancellation_reason = $4
                 WHERE id = $2 AND status = ANY($3::text[])
                 RETURNING *`,
                [status, id, allowedPrevious, cleanReason || null],
              )
            : await client.query(
                `UPDATE orders SET status = $1, updated_at = now()${stageTimestampSet}
                 WHERE id = $2 AND status = ANY($3::text[])
                 RETURNING *`,
                [status, id, allowedPrevious],
              );
        if (orderRes.rows.length === 0) {
          const existsRes = await client.query('SELECT id FROM orders WHERE id = $1 LIMIT 1', [id]);
          if (existsRes.rows.length === 0) {
            throw new OrderValidationError('Order not found.', 404);
          }
          throw new OrderValidationError('Status cannot be reversed or skipped.', 409);
        }

        const o = orderRes.rows[0] as Record<string, unknown>;
        const sessionId = o['session_id'] ? String(o['session_id']) : null;

        if ((status === 'PAID' || status === 'CANCELLED') && sessionId) {
          const unpaidRes = await client.query(
            `SELECT COUNT(*)::int AS unpaid_count
             FROM orders
             WHERE session_id = $1 AND status NOT IN ('PAID', 'CANCELLED')`,
            [sessionId],
          );
          const unpaidCount = Number((unpaidRes.rows[0] as Record<string, unknown> | undefined)?.['unpaid_count'] ?? 0);
          if (unpaidCount === 0) {
            await client.query(
              `UPDATE table_sessions
               SET status = 'PAID_CLOSED', closed_at = NOW()
               WHERE id = $1 AND status = 'ACTIVE'`,
              [sessionId],
            );
          }
        }

        const itemsRes = await client.query('SELECT * FROM order_items WHERE order_id = $1', [id]);
        await client.query('COMMIT');

        const items: QrOrderItem[] = (itemsRes.rows as Record<string, unknown>[]).map(row => ({
          id: String(row['id']),
          order_id: String(row['order_id']),
          menu_item_id: String(row['menu_item_id']),
          item_name_snapshot: String(row['item_name_snapshot']),
          unit_price_snapshot: Number(row['unit_price_snapshot']),
          quantity: Number(row['quantity']),
          line_total: Number(row['line_total']),
        }));
        return mapOrderRow(o, items);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    () => localFallbackDb.updateQrOrderStatus(id, status, cancellationReason),
  );
}

export async function settleTableOrders(
  tableId: string,
): Promise<{ settled: number; pending_kitchen_count: number; closed_session_ids: string[] }> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const pool = getNeonPool();
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const res = await client.query(
          `UPDATE orders SET status = 'PAID', paid_at = now(), updated_at = now()
           WHERE table_id = $1 AND status = 'SERVED'
           RETURNING id, session_id`,
          [tableId],
        );

        const pendingRes = await client.query(
          `SELECT COUNT(*)::text AS c FROM orders WHERE table_id = $1 AND status IN ('NEW','RECEIVED','PREPARING')`,
          [tableId],
        );

        const sessionIds = new Set<string>();
        for (const r of res.rows as Record<string, unknown>[]) {
          if (r['session_id']) sessionIds.add(String(r['session_id']));
        }
        const activeSessRes = await client.query(
          `SELECT id FROM table_sessions WHERE table_id = $1 AND status = 'ACTIVE'`,
          [tableId],
        );
        for (const r of activeSessRes.rows as Record<string, unknown>[]) {
          if (r['id']) sessionIds.add(String(r['id']));
        }

        const closedSessionIds: string[] = [];
        for (const sessId of sessionIds) {
          const unpaidRes = await client.query(
            `SELECT COUNT(*)::int AS unpaid_count
             FROM orders
             WHERE session_id = $1 AND status NOT IN ('PAID', 'CANCELLED')`,
            [sessId],
          );
          const unpaidCount = Number((unpaidRes.rows[0] as Record<string, unknown> | undefined)?.['unpaid_count'] ?? 0);
          if (unpaidCount === 0) {
            const closeRes = await client.query(
              `UPDATE table_sessions
               SET status = 'PAID_CLOSED', closed_at = NOW()
               WHERE id = $1 AND status = 'ACTIVE'
               RETURNING id`,
              [sessId],
            );
            if (closeRes.rows.length > 0) {
              closedSessionIds.push(sessId);
            }
          }
        }

        await client.query('COMMIT');
        return {
          settled: res.rowCount ?? res.rows.length,
          pending_kitchen_count: Number((pendingRes.rows[0] as Record<string, unknown> | undefined)?.['c'] ?? 0),
          closed_session_ids: closedSessionIds,
        };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    () => localFallbackDb.settleTableOrders(tableId),
  );
}

/* ========================= TABLE DINING SESSIONS ========================= */

function buildActiveProfileFromRows(
  sess: Record<string, unknown>,
  orders: QrOrderWithItems[],
): ActiveTableProfile {
  let totalBillPaise = 0;
  let paidPaise = 0;
  for (const o of orders) {
    if (o.status === 'CANCELLED') continue;
    totalBillPaise += o.total_amount;
    if (o.status === 'PAID') {
      paidPaise += o.total_amount;
    }
  }
  return {
    id: String(sess['id']),
    table_id: String(sess['table_id']),
    table_number: Number(sess['table_number_snapshot']),
    guest_name: String(sess['guest_name']),
    guest_email: String(sess['guest_email'] ?? ''),
    source: (String(sess['source'] ?? 'QR') as TableSessionSource),
    status: (String(sess['status'] ?? 'ACTIVE') as TableSessionStatus),
    opened_at: new Date(String(sess['opened_at'])).toISOString(),
    closed_at: sess['closed_at'] ? new Date(String(sess['closed_at'])).toISOString() : null,
    total_bill_paise: totalBillPaise,
    paid_paise: paidPaise,
    remaining_due_paise: Math.max(0, totalBillPaise - paidPaise),
    orders,
  };
}

export async function getSessionByToken(
  sessionToken: string,
): Promise<TableSessionSummary | null> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const res = await dbQuery(
        'SELECT * FROM table_sessions WHERE session_token = $1 LIMIT 1',
        [sessionToken.trim()],
      );
      const s = res.rows[0];
      return s ? mapTableSessionSummary(s) : null;
    },
    () => localFallbackDb.getSessionByToken(sessionToken),
  );
}

export async function getActiveSessionSummaryForTable(
  tableId: string,
): Promise<TableSessionSummary | null> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const res = await dbQuery(
        `SELECT * FROM table_sessions WHERE table_id = $1 AND status = 'ACTIVE' LIMIT 1`,
        [tableId],
      );
      const s = res.rows[0];
      return s ? mapTableSessionSummary(s) : null;
    },
    () => localFallbackDb.getActiveSessionSummaryForTable(tableId),
  );
}

export async function getActiveTableProfileByToken(
  sessionToken: string,
): Promise<{ activeProfile: ActiveTableProfile | null; settled: boolean }> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const sessRes = await dbQuery(
        'SELECT * FROM table_sessions WHERE session_token = $1 LIMIT 1',
        [sessionToken.trim()],
      );
      const sess = sessRes.rows[0];
      if (!sess) {
        return { activeProfile: null, settled: false };
      }
      if (String(sess['status']) === 'PAID_CLOSED') {
        return { activeProfile: null, settled: true };
      }

      const sessionId = String(sess['id']);
      const ordersRes = await dbQuery(
        'SELECT * FROM orders WHERE session_id = $1 ORDER BY created_at ASC',
        [sessionId],
      );

      let orders: QrOrderWithItems[] = [];
      if (ordersRes.rows.length > 0) {
        const orderIds = ordersRes.rows.map(r => String(r['id']));
        const itemsRes = await dbQuery('SELECT * FROM order_items WHERE order_id = ANY($1::uuid[])', [orderIds]);
        const itemsByOrder = new Map<string, QrOrderItem[]>();
        for (const row of itemsRes.rows) {
          const oid = String(row['order_id']);
          const arr = itemsByOrder.get(oid) ?? [];
          arr.push({
            id: String(row['id']),
            order_id: oid,
            menu_item_id: String(row['menu_item_id']),
            item_name_snapshot: String(row['item_name_snapshot']),
            unit_price_snapshot: Number(row['unit_price_snapshot']),
            quantity: Number(row['quantity']),
            line_total: Number(row['line_total']),
          });
          itemsByOrder.set(oid, arr);
        }
        orders = ordersRes.rows.map(o => mapOrderRow(o, itemsByOrder.get(String(o['id'])) ?? []));
      }

      return {
        activeProfile: buildActiveProfileFromRows(sess, orders),
        settled: false,
      };
    },
    () => localFallbackDb.getActiveTableProfileByToken(sessionToken),
  );
}

export async function listManagerTableSessions(): Promise<{
  activeSessions: ActiveTableProfile[];
  paidHistory: PaidSessionHistoryItem[];
}> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const activeRes = await dbQuery(
        `SELECT * FROM table_sessions WHERE status = 'ACTIVE' ORDER BY opened_at DESC`,
      );
      let activeSessions: ActiveTableProfile[] = [];
      if (activeRes.rows.length > 0) {
        const sessIds = activeRes.rows.map(r => String(r['id']));
        const ordersRes = await dbQuery(
          'SELECT * FROM orders WHERE session_id = ANY($1::uuid[]) ORDER BY created_at ASC',
          [sessIds],
        );
        const orderIds = ordersRes.rows.map(r => String(r['id']));
        const itemsByOrder = new Map<string, QrOrderItem[]>();
        if (orderIds.length > 0) {
          const itemsRes = await dbQuery('SELECT * FROM order_items WHERE order_id = ANY($1::uuid[])', [orderIds]);
          for (const row of itemsRes.rows) {
            const oid = String(row['order_id']);
            const arr = itemsByOrder.get(oid) ?? [];
            arr.push({
              id: String(row['id']),
              order_id: oid,
              menu_item_id: String(row['menu_item_id']),
              item_name_snapshot: String(row['item_name_snapshot']),
              unit_price_snapshot: Number(row['unit_price_snapshot']),
              quantity: Number(row['quantity']),
              line_total: Number(row['line_total']),
            });
            itemsByOrder.set(oid, arr);
          }
        }
        const ordersBySess = new Map<string, QrOrderWithItems[]>();
        for (const o of ordersRes.rows) {
          const sid = String(o['session_id']);
          const arr = ordersBySess.get(sid) ?? [];
          arr.push(mapOrderRow(o, itemsByOrder.get(String(o['id'])) ?? []));
          ordersBySess.set(sid, arr);
        }
        activeSessions = activeRes.rows.map(s =>
          buildActiveProfileFromRows(s, ordersBySess.get(String(s['id'])) ?? []),
        );
      }

      const historyRes = await dbQuery(
        `SELECT s.*,
                COUNT(o.id) FILTER (WHERE o.status != 'CANCELLED')::int AS order_count,
                COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PAID'), 0)::int AS total_paid_paise
         FROM table_sessions s
         LEFT JOIN orders o ON o.session_id = s.id
         WHERE s.status = 'PAID_CLOSED'
         GROUP BY s.id
         ORDER BY s.closed_at DESC NULLS LAST, s.opened_at DESC
         LIMIT 50`,
      );
      const paidHistory: PaidSessionHistoryItem[] = historyRes.rows.map(r => ({
        id: String(r['id']),
        table_id: String(r['table_id']),
        table_number: Number(r['table_number_snapshot']),
        guest_name: String(r['guest_name']),
        guest_email: String(r['guest_email'] ?? ''),
        source: (String(r['source'] ?? 'QR') as TableSessionSource),
        opened_at: new Date(String(r['opened_at'])).toISOString(),
        closed_at: r['closed_at'] ? new Date(String(r['closed_at'])).toISOString() : new Date(String(r['opened_at'])).toISOString(),
        order_count: Number(r['order_count'] ?? 0),
        total_paid_paise: Number(r['total_paid_paise'] ?? 0),
      }));

      return { activeSessions, paidHistory };
    },
    () => localFallbackDb.listManagerTableSessions(),
  );
}

/* ========================= GALLERY IMAGES ========================= */

export async function listGalleryImages(onlyVisible = false): Promise<GalleryImage[]> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const where = onlyVisible ? 'WHERE is_visible = true' : '';
      const res = await dbQuery(
        `SELECT * FROM gallery_images ${where} ORDER BY sort_order ASC, created_at DESC`,
      );
      return res.rows.map(r => mapGalleryImage(r));
    },
    () => localFallbackDb.listGalleryImages(onlyVisible),
  );
}

export async function createGalleryImage(input: {
  image_url: string;
  storage_key: string;
  blur_placeholder: string;
  width: number;
  height: number;
  caption?: string | undefined;
  category?: string | undefined;
  is_featured_hero?: boolean | undefined;
  sort_order?: number | undefined;
}): Promise<GalleryImage> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const countRes = await dbQuery('SELECT COUNT(*)::int AS cnt FROM gallery_images');
      const count = Number(countRes.rows[0]?.['cnt'] ?? 0);
      if (count >= 15) {
        throw new GalleryLimitError('Gallery is at the 15-photo maximum. Delete a photo before adding more.');
      }
      const res = await dbQuery(
        `INSERT INTO gallery_images (
           image_url, storage_key, blur_placeholder, width, height,
           caption, category, is_featured_hero, sort_order, is_visible
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)
         RETURNING *`,
        [
          input.image_url.trim(),
          input.storage_key.trim(),
          input.blur_placeholder,
          input.width,
          input.height,
          (input.caption ?? '').trim(),
          (input.category ?? 'AMBIENCE').trim(),
          Boolean(input.is_featured_hero),
          input.sort_order ?? count,
        ],
      );
      return mapGalleryImage(res.rows[0]!);
    },
    () => localFallbackDb.createGalleryImage(input),
  );
}

export async function updateGalleryImage(
  id: string,
  patch: { is_visible?: boolean | undefined; is_featured_hero?: boolean | undefined; caption?: string | undefined },
): Promise<GalleryImage> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const curRes = await dbQuery('SELECT * FROM gallery_images WHERE id = $1', [id]);
      const cur = curRes.rows[0];
      if (!cur) throw new TableNotFoundError('Gallery image not found.');

      const res = await dbQuery(
        `UPDATE gallery_images
         SET is_visible = $1, is_featured_hero = $2, caption = $3
         WHERE id = $4
         RETURNING *`,
        [
          patch.is_visible !== undefined ? patch.is_visible : Boolean(cur['is_visible']),
          patch.is_featured_hero !== undefined ? patch.is_featured_hero : Boolean(cur['is_featured_hero']),
          patch.caption !== undefined ? patch.caption.trim() : String(cur['caption'] ?? ''),
          id,
        ],
      );
      return mapGalleryImage(res.rows[0]!);
    },
    () => localFallbackDb.updateGalleryImage(id, patch),
  );
}

export async function deleteGalleryImage(id: string): Promise<void> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const res = await dbQuery('DELETE FROM gallery_images WHERE id = $1 RETURNING storage_key', [id]);
      if (res.rows.length === 0) throw new TableNotFoundError('Gallery image not found.');
      const key = String(res.rows[0]?.['storage_key'] ?? '');
      if (key) {
        await deleteStorageObject(key).catch(() => {});
      }
    },
    () => localFallbackDb.deleteGalleryImage(id),
  );
}

/* ========================= TEAM MEMBERS CRUD ========================= */

function mapTeamMember(row: Record<string, unknown>): TeamMember {
  return {
    id: String(row['id']),
    name: String(row['name']),
    role_title: String(row['role_title']),
    group_type: String(row['group_type']) as TeamMemberGroup,
    bio_or_specialty: String(row['bio_or_specialty'] ?? ''),
    image_url: row['image_url'] ? String(row['image_url']) : null,
    storage_key: String(row['storage_key'] ?? ''),
    blur_placeholder: String(row['blur_placeholder'] ?? ''),
    sort_order: Number(row['sort_order'] ?? 0),
    is_visible: Boolean(row['is_visible']),
    created_at: new Date(String(row['created_at'])).toISOString(),
  };
}

export async function listTeamMembers(onlyVisible = false): Promise<TeamMember[]> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const where = onlyVisible ? 'WHERE is_visible = true' : '';
      const res = await dbQuery(
        `SELECT * FROM team_members ${where}
         ORDER BY CASE group_type WHEN 'OWNER' THEN 0 WHEN 'CHEF' THEN 1 ELSE 2 END, sort_order ASC, created_at ASC`,
      );
      return res.rows.map(r => mapTeamMember(r));
    },
    () => localFallbackDb.listTeamMembers(onlyVisible),
  );
}

export async function upsertTeamMember(input: {
  id?: string | undefined;
  name: string;
  role_title: string;
  group_type: TeamMemberGroup;
  bio_or_specialty?: string | undefined;
  image_url?: string | null | undefined;
  storage_key?: string | undefined;
  blur_placeholder?: string | undefined;
  sort_order?: number | undefined;
  is_visible?: boolean | undefined;
}): Promise<TeamMember> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      if (input.id) {
        const prevRes = await dbQuery('SELECT storage_key FROM team_members WHERE id = $1', [input.id]);
        if (prevRes.rows.length === 0) throw new TableNotFoundError('Team member not found.');
        const prevKey = String(prevRes.rows[0]?.['storage_key'] ?? '');
        const nextKey = input.storage_key !== undefined ? input.storage_key : prevKey;
        if (prevKey && input.storage_key !== undefined && input.storage_key !== prevKey) {
          await deleteStorageObject(prevKey).catch(() => {});
        }
        const res = await dbQuery(
          `UPDATE team_members
           SET name = $1, role_title = $2, group_type = $3, bio_or_specialty = $4,
               image_url = CASE WHEN $5::text IS NULL THEN image_url ELSE NULLIF($5::text, '') END,
               storage_key = $6,
               blur_placeholder = COALESCE(NULLIF($7, ''), blur_placeholder),
               sort_order = COALESCE($8, sort_order),
               is_visible = COALESCE($9, is_visible)
           WHERE id = $10
           RETURNING *`,
          [
            input.name.trim(),
            input.role_title.trim(),
            input.group_type,
            (input.bio_or_specialty ?? '').trim(),
            input.image_url === undefined ? null : input.image_url,
            nextKey,
            input.blur_placeholder ?? '',
            input.sort_order ?? null,
            input.is_visible ?? null,
            input.id,
          ],
        );
        return mapTeamMember(res.rows[0]!);
      }

      const res = await dbQuery(
        `INSERT INTO team_members (
           name, role_title, group_type, bio_or_specialty, image_url, storage_key, blur_placeholder, sort_order, is_visible
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          input.name.trim(),
          input.role_title.trim(),
          input.group_type,
          (input.bio_or_specialty ?? '').trim(),
          input.image_url ? input.image_url.trim() : null,
          (input.storage_key ?? '').trim(),
          input.blur_placeholder ?? '',
          input.sort_order ?? 0,
          input.is_visible ?? true,
        ],
      );
      return mapTeamMember(res.rows[0]!);
    },
    () => localFallbackDb.upsertTeamMember(input),
  );
}

export async function deleteTeamMember(id: string): Promise<void> {
  return withNeonFallback(
    async () => {
      await ensureNeonSchema();
      const res = await dbQuery('DELETE FROM team_members WHERE id = $1 RETURNING storage_key', [id]);
      if (res.rows.length === 0) throw new TableNotFoundError('Team member not found.');
      const key = String(res.rows[0]?.['storage_key'] ?? '');
      if (key) {
        await deleteStorageObject(key).catch(() => {});
      }
    },
    () => localFallbackDb.deleteTeamMember(id),
  );
}

export class TableConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TableConflictError';
  }
}

export class TableNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TableNotFoundError';
  }
}

export class OrderValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'OrderValidationError';
    this.status = status;
  }
}
