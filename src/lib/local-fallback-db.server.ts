import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MAA_MENU_SEED } from './maa-menu-seed';
import { deleteStorageObject } from './neon-storage.server';
import {
  canTransitionStatus,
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

const globalForLocal = globalThis as unknown as {
  __maaFallbackDb?: DatabaseSync | undefined;
};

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

function getLocalDb(): DatabaseSync {
  if (globalForLocal.__maaFallbackDb) return globalForLocal.__maaFallbackDb;

  const dataDir = join(process.cwd(), 'data');
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'maa-qr.db'));
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS tables (
      id TEXT PRIMARY KEY,
      table_number INTEGER NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      capacity INTEGER,
      qr_slug TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS tables_active_number_uidx
      ON tables(table_number)
      WHERE deleted_at IS NULL;

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_hi TEXT NOT NULL DEFAULT '',
      name_or TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      description_hi TEXT NOT NULL DEFAULT '',
      description_or TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      portion TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL DEFAULT 0,
      is_veg INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL DEFAULT '',
      storage_key TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS table_sessions (
      id TEXT PRIMARY KEY,
      table_id TEXT NOT NULL REFERENCES tables(id),
      table_number_snapshot INTEGER NOT NULL,
      guest_name TEXT NOT NULL,
      guest_email TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'QR',
      session_token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      opened_at TEXT NOT NULL,
      closed_at TEXT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_session_per_table
      ON table_sessions(table_id)
      WHERE status = 'ACTIVE';

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_code TEXT NOT NULL UNIQUE,
      table_id TEXT NOT NULL REFERENCES tables(id),
      session_id TEXT REFERENCES table_sessions(id),
      table_number_snapshot INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      total_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'NEW',
      tracking_token TEXT NOT NULL DEFAULT '',
      received_at TEXT,
      preparing_at TEXT,
      served_at TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL,
      item_name_snapshot TEXT NOT NULL,
      unit_price_snapshot INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_images (
      id TEXT PRIMARY KEY,
      image_url TEXT NOT NULL,
      storage_key TEXT NOT NULL DEFAULT '',
      blur_placeholder TEXT NOT NULL DEFAULT '',
      width INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      caption TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'restaurant',
      is_featured_hero INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      group_type TEXT NOT NULL DEFAULT 'CHEF',
      bio_or_specialty TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      storage_key TEXT NOT NULL DEFAULT '',
      blur_placeholder TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

    try { db.exec(`ALTER TABLE orders ADD COLUMN tracking_token TEXT NOT NULL DEFAULT ''`); } catch {}
    try { db.exec(`ALTER TABLE orders ADD COLUMN session_id TEXT`); } catch {}
    try { db.exec(`ALTER TABLE orders ADD COLUMN received_at TEXT`); } catch {}
    try { db.exec(`ALTER TABLE orders ADD COLUMN preparing_at TEXT`); } catch {}
    try { db.exec(`ALTER TABLE orders ADD COLUMN served_at TEXT`); } catch {}
    try { db.exec(`ALTER TABLE orders ADD COLUMN paid_at TEXT`); } catch {}

  const tCount = db.prepare('SELECT COUNT(*) AS c FROM tables').get() as { c: number };
  if (tCount.c === 0) {
    const now = new Date().toISOString();
    const ins = db.prepare(
      `INSERT INTO tables (id, table_number, label, capacity, qr_slug, is_active, deleted_at, created_at, updated_at)
       VALUES (?, ?, '', 4, ?, 1, NULL, ?, ?)`,
    );
    for (let n = 1; n <= 10; n++) {
      ins.run(randomUUID(), n, generateQrSlug(n), now, now);
    }
  }

  const mCount = db.prepare('SELECT COUNT(*) AS c FROM menu_items').get() as { c: number };
  if (mCount.c === 0) {
    const now = new Date().toISOString();
    const ins = db.prepare(
      `INSERT INTO menu_items (
        id, name, category, portion, price, is_veg, is_available, image_url, storage_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, '', ?, ?)`,
    );
    for (const item of MAA_MENU_SEED) {
      ins.run(
        randomUUID(),
        item.name,
        item.category,
        item.portion,
        item.price_paise,
        item.is_veg ? 1 : 0,
        item.image_url,
        now,
        now,
      );
    }
  }

  globalForLocal.__maaFallbackDb = db;
  return db;
}

function mapTable(row: Record<string, unknown>): RestaurantTable {
  return {
    id: String(row['id']),
    table_number: Number(row['table_number']),
    label: String(row['label'] ?? ''),
    capacity: row['capacity'] === null || row['capacity'] === undefined ? null : Number(row['capacity']),
    qr_slug: String(row['qr_slug']),
    is_active: Number(row['is_active']) === 1,
    deleted_at: row['deleted_at'] ? String(row['deleted_at']) : null,
    created_at: String(row['created_at']),
    updated_at: String(row['updated_at']),
    open_orders_count: row['open_orders_count'] !== undefined ? Number(row['open_orders_count']) : undefined,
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
    category: String(row['category']),
    portion: String(row['portion'] ?? ''),
    price: Number(row['price']),
    is_veg: Number(row['is_veg']) === 1,
    is_available: Number(row['is_available']) === 1,
    image_url: String(row['image_url'] ?? ''),
    storage_key: String(row['storage_key'] ?? ''),
    created_at: String(row['created_at']),
    updated_at: String(row['updated_at']),
  };
}

function mapGallery(row: Record<string, unknown>): GalleryImage {
  return {
    id: String(row['id']),
    image_url: String(row['image_url']),
    storage_key: String(row['storage_key'] ?? ''),
    blur_placeholder: String(row['blur_placeholder'] ?? ''),
    width: Number(row['width'] ?? 0),
    height: Number(row['height'] ?? 0),
    caption: String(row['caption'] ?? ''),
    category: String(row['category'] ?? 'restaurant'),
    is_featured_hero: Number(row['is_featured_hero']) === 1,
    sort_order: Number(row['sort_order'] ?? 0),
    is_visible: Number(row['is_visible']) === 1,
    created_at: String(row['created_at']),
  };
}

export const localFallbackDb = {
  listTables(includeArchived = true): RestaurantTable[] {
    const db = getLocalDb();
    const where = includeArchived ? '' : 'WHERE t.deleted_at IS NULL';
    const rows = db
      .prepare(
        `SELECT t.*, (SELECT COUNT(*) FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('PAID','CANCELLED')) AS open_orders_count
         FROM tables t ${where} ORDER BY (t.deleted_at IS NOT NULL) ASC, t.table_number ASC`,
      )
      .all() as Record<string, unknown>[];
    return rows.map(mapTable);
  },

  getActiveTableBySlug(qrSlug: string): RestaurantTable | null {
    const db = getLocalDb();
    const row = db
      .prepare('SELECT * FROM tables WHERE qr_slug = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1')
      .get(qrSlug.trim()) as Record<string, unknown> | undefined;
    return row ? mapTable(row) : null;
  },

  createTable(input: { table_number: number; label?: string | undefined; capacity?: number | null | undefined }): RestaurantTable {
    const db = getLocalDb();
    const conflict = db
      .prepare('SELECT id FROM tables WHERE table_number = ? AND deleted_at IS NULL LIMIT 1')
      .get(input.table_number);
    if (conflict) throw new Error(`CONFLICT:Table ${input.table_number} already exists.`);
    const id = randomUUID();
    const now = new Date().toISOString();
    const slug = generateQrSlug(input.table_number);
    db.prepare(
      `INSERT INTO tables (id, table_number, label, capacity, qr_slug, is_active, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, NULL, ?, ?)`,
    ).run(id, input.table_number, (input.label ?? '').trim(), input.capacity ?? null, slug, now, now);
    const row = db.prepare('SELECT *, 0 AS open_orders_count FROM tables WHERE id = ?').get(id) as Record<string, unknown>;
    return mapTable(row);
  },

  updateTable(
    id: string,
    patch: { table_number?: number | undefined; label?: string | undefined; capacity?: number | null | undefined; is_active?: boolean | undefined },
  ): RestaurantTable {
    const db = getLocalDb();
    const cur = db.prepare('SELECT * FROM tables WHERE id = ? AND deleted_at IS NULL').get(id) as Record<string, unknown> | undefined;
    if (!cur) throw new Error('NOT_FOUND:Table not found.');
    const nextNum = patch.table_number ?? Number(cur['table_number']);
    if (nextNum !== Number(cur['table_number'])) {
      const conflict = db.prepare('SELECT id FROM tables WHERE table_number = ? AND deleted_at IS NULL AND id <> ? LIMIT 1').get(nextNum, id);
      if (conflict) throw new Error(`CONFLICT:Table ${nextNum} is already in use.`);
    }
    const now = new Date().toISOString();
    db.prepare('UPDATE tables SET table_number = ?, label = ?, capacity = ?, is_active = ?, updated_at = ? WHERE id = ?').run(
      nextNum,
      patch.label !== undefined ? patch.label.trim() : String(cur['label'] ?? ''),
      patch.capacity !== undefined ? patch.capacity : (cur['capacity'] as number | null),
      patch.is_active !== undefined ? (patch.is_active ? 1 : 0) : Number(cur['is_active']),
      now,
      id,
    );
    const row = db
      .prepare(`SELECT t.*, (SELECT COUNT(*) FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('PAID','CANCELLED')) AS open_orders_count FROM tables t WHERE t.id = ?`)
      .get(id) as Record<string, unknown>;
    return mapTable(row);
  },

  rotateTableQr(id: string): RestaurantTable {
    const db = getLocalDb();
    const cur = db.prepare('SELECT * FROM tables WHERE id = ? AND deleted_at IS NULL').get(id) as Record<string, unknown> | undefined;
    if (!cur) throw new Error('NOT_FOUND:Table not found.');
    const now = new Date().toISOString();
    db.prepare('UPDATE tables SET qr_slug = ?, updated_at = ? WHERE id = ?').run(generateQrSlug(Number(cur['table_number'])), now, id);
    const row = db
      .prepare(`SELECT t.*, (SELECT COUNT(*) FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('PAID','CANCELLED')) AS open_orders_count FROM tables t WHERE t.id = ?`)
      .get(id) as Record<string, unknown>;
    return mapTable(row);
  },

  softDeleteTable(id: string): void {
    const db = getLocalDb();
    const cur = db.prepare('SELECT * FROM tables WHERE id = ? AND deleted_at IS NULL').get(id) as Record<string, unknown> | undefined;
    if (!cur) throw new Error('NOT_FOUND:Table not found.');
    const open = db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE table_id = ? AND status NOT IN ('PAID','CANCELLED')`).get(id) as { c: number };
    if (open.c > 0) throw new Error(`CONFLICT:Table ${cur['table_number']} has ${open.c} open order(s). Settle them before deleting.`);
    const now = new Date().toISOString();
    db.prepare('UPDATE tables SET deleted_at = ?, is_active = 0, updated_at = ? WHERE id = ?').run(now, now, id);
  },

  listMenuItems(onlyAvailable = false): NeonMenuItem[] {
    const db = getLocalDb();
    const where = onlyAvailable ? 'WHERE is_available = 1' : '';
    const rows = db.prepare(`SELECT * FROM menu_items ${where} ORDER BY created_at ASC, name ASC`).all() as Record<string, unknown>[];
    return rows.map(mapMenuItem);
  },

  upsertMenuItem(input: {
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
  }): NeonMenuItem {
    const db = getLocalDb();
    const now = new Date().toISOString();
    if (input.id) {
      db.prepare(
        `UPDATE menu_items SET name = ?, category = ?, portion = ?, price = ?, is_veg = ?, is_available = ?,
         image_url = COALESCE(NULLIF(?, ''), image_url), storage_key = COALESCE(NULLIF(?, ''), storage_key), updated_at = ?
         WHERE id = ?`,
      ).run(
        input.name.trim(),
        input.category,
        (input.portion ?? '').trim(),
        input.price,
        input.is_veg ? 1 : 0,
        input.is_available ? 1 : 0,
        (input.image_url ?? '').trim(),
        (input.storage_key ?? '').trim(),
        now,
        input.id,
      );
      const row = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(input.id) as Record<string, unknown> | undefined;
      if (!row) throw new Error('NOT_FOUND:Menu item not found.');
      return mapMenuItem(row);
    }
    const id = randomUUID();
    db.prepare(
      `INSERT INTO menu_items (id, name, category, portion, price, is_veg, is_available, image_url, storage_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.name.trim(),
      input.category,
      (input.portion ?? '').trim(),
      input.price,
      input.is_veg ? 1 : 0,
      input.is_available ? 1 : 0,
      (input.image_url ?? '').trim(),
      (input.storage_key ?? '').trim(),
      now,
      now,
    );
    const row = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as Record<string, unknown>;
    return mapMenuItem(row);
  },

  deleteMenuItem(id: string): void {
    const db = getLocalDb();
    const row = db.prepare('SELECT storage_key FROM menu_items WHERE id = ?').get(id) as { storage_key?: string } | undefined;
    const res = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
    if (res.changes === 0) throw new Error('NOT_FOUND:Menu item not found.');
    if (row?.storage_key) void deleteStorageObject(row.storage_key);
  },

  createQrOrder(input: {
    qr_slug: string;
    customer_name: string;
    customer_email?: string | undefined;
    source?: TableSessionSource | undefined;
    items: Array<{ menu_item_id: string; quantity: number }>;
  }): { order: QrOrderWithItems; session: TableSessionSummary } {
    const db = getLocalDb();
    const table = this.getActiveTableBySlug(input.qr_slug);
    if (!table) throw new Error('ORDER_404:This table QR is no longer active—please ask your server.');

    const allMenu = this.listMenuItems(true);
    const byId = new Map(allMenu.map(m => [m.id, m]));
    let total = 0;
    const lines: QrOrderItem[] = [];
    const orderId = randomUUID();
    const orderCode = generateOrderCode();
    const trackingToken = randomBytes(16).toString('hex');
    const now = new Date().toISOString();

    for (const item of input.items) {
      const dish = byId.get(item.menu_item_id);
      if (!dish) throw new Error('ORDER_400:One or more selected dishes are unavailable.');
      const lineTotal = dish.price * item.quantity;
      total += lineTotal;
      lines.push({
        id: randomUUID(),
        order_id: orderId,
        menu_item_id: dish.id,
        item_name_snapshot: dish.name,
        unit_price_snapshot: dish.price,
        quantity: item.quantity,
        line_total: lineTotal,
      });
    }

    let sessRow: Record<string, unknown> | undefined;
    db.exec('BEGIN IMMEDIATE');
    try {
      sessRow = db
        .prepare(`SELECT * FROM table_sessions WHERE table_id = ? AND status = 'ACTIVE' LIMIT 1`)
        .get(table.id) as Record<string, unknown> | undefined;
      if (!sessRow) {
        const sessId = randomUUID();
        const sessToken = randomBytes(24).toString('hex');
        const source: TableSessionSource = input.source === 'WEBSITE' ? 'WEBSITE' : 'QR';
        db.prepare(
          `INSERT INTO table_sessions (id, table_id, table_number_snapshot, guest_name, guest_email, source, session_token, status, opened_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
        ).run(
          sessId,
          table.id,
          table.table_number,
          input.customer_name.trim(),
          (input.customer_email ?? '').trim(),
          source,
          sessToken,
          now,
        );
        sessRow = db.prepare('SELECT * FROM table_sessions WHERE id = ?').get(sessId) as Record<string, unknown>;
      }
      const sessionId = String(sessRow['id']);

      db.prepare(
        `INSERT INTO orders (id, order_code, table_id, session_id, table_number_snapshot, customer_name, customer_email, total_amount, status, tracking_token, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?, ?, ?)`,
      ).run(
        orderId,
        orderCode,
        table.id,
        sessionId,
        table.table_number,
        input.customer_name.trim(),
        (input.customer_email ?? '').trim(),
        total,
        trackingToken,
        now,
        now,
      );
      const ins = db.prepare(
        `INSERT INTO order_items (id, order_id, menu_item_id, item_name_snapshot, unit_price_snapshot, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const l of lines) {
        ins.run(l.id, orderId, l.menu_item_id, l.item_name_snapshot, l.unit_price_snapshot, l.quantity, l.line_total);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    return {
      order: {
        id: orderId,
        order_code: orderCode,
        table_id: table.id,
        session_id: String(sessRow['id']),
        table_number_snapshot: table.table_number,
        customer_name: input.customer_name.trim(),
        customer_email: (input.customer_email ?? '').trim(),
        total_amount: total,
        status: 'NEW',
        tracking_token: trackingToken,
        received_at: null,
        preparing_at: null,
        served_at: null,
        paid_at: null,
        created_at: now,
        updated_at: now,
        items: lines,
      },
      session: {
        id: String(sessRow['id']),
        table_id: String(sessRow['table_id']),
        table_number: Number(sessRow['table_number_snapshot']),
        guest_name: String(sessRow['guest_name']),
        guest_email: String(sessRow['guest_email'] ?? ''),
        source: String(sessRow['source'] ?? 'QR') as TableSessionSource,
        session_token: String(sessRow['session_token']),
        status: String(sessRow['status'] ?? 'ACTIVE') as TableSessionStatus,
        opened_at: String(sessRow['opened_at']),
        closed_at: sessRow['closed_at'] ? String(sessRow['closed_at']) : null,
      },
    };
  },

  listQrOrders(limit = 150): QrOrderWithItems[] {
    const db = getLocalDb();
    const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    if (orders.length === 0) return [];
    const ids = orders.map(o => String(o['id']));
    const ph = ids.map(() => '?').join(',');
    const items = db.prepare(`SELECT * FROM order_items WHERE order_id IN (${ph})`).all(...ids) as Record<string, unknown>[];
    const map = new Map<string, QrOrderItem[]>();
    for (const r of items) {
      const oid = String(r['order_id']);
      const arr = map.get(oid) ?? [];
      arr.push({
        id: String(r['id']),
        order_id: oid,
        menu_item_id: String(r['menu_item_id']),
        item_name_snapshot: String(r['item_name_snapshot']),
        unit_price_snapshot: Number(r['unit_price_snapshot']),
        quantity: Number(r['quantity']),
        line_total: Number(r['line_total']),
      });
      map.set(oid, arr);
    }
    return orders.map(o => ({
      id: String(o['id']),
      order_code: String(o['order_code']),
      table_id: String(o['table_id']),
      table_number_snapshot: Number(o['table_number_snapshot']),
      customer_name: String(o['customer_name']),
      customer_email: String(o['customer_email'] ?? ''),
      total_amount: Number(o['total_amount']),
      status: String(o['status']) as OrderStatus,
      tracking_token: o['tracking_token'] ? String(o['tracking_token']) : undefined,
      received_at: o['received_at'] ? String(o['received_at']) : null,
      preparing_at: o['preparing_at'] ? String(o['preparing_at']) : null,
      served_at: o['served_at'] ? String(o['served_at']) : null,
      paid_at: o['paid_at'] ? String(o['paid_at']) : null,
      created_at: String(o['created_at']),
      updated_at: String(o['updated_at']),
      items: map.get(String(o['id'])) ?? [],
    }));
  },

  getOrderByIdWithToken(id: string, trackingToken: string): QrOrderWithItems | null {
    const db = getLocalDb();
    const o = db
      .prepare('SELECT * FROM orders WHERE id = ? AND tracking_token = ? LIMIT 1')
      .get(id, trackingToken.trim()) as Record<string, unknown> | undefined;
    if (!o) return null;
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id) as Record<string, unknown>[];
    return {
      id: String(o['id']),
      order_code: String(o['order_code']),
      table_id: String(o['table_id']),
      table_number_snapshot: Number(o['table_number_snapshot']),
      customer_name: String(o['customer_name']),
      customer_email: String(o['customer_email'] ?? ''),
      total_amount: Number(o['total_amount']),
      status: String(o['status']) as OrderStatus,
      tracking_token: o['tracking_token'] ? String(o['tracking_token']) : undefined,
      received_at: o['received_at'] ? String(o['received_at']) : null,
      preparing_at: o['preparing_at'] ? String(o['preparing_at']) : null,
      served_at: o['served_at'] ? String(o['served_at']) : null,
      paid_at: o['paid_at'] ? String(o['paid_at']) : null,
      created_at: String(o['created_at']),
      updated_at: String(o['updated_at']),
      items: items.map(r => ({
        id: String(r['id']),
        order_id: String(r['order_id']),
        menu_item_id: String(r['menu_item_id']),
        item_name_snapshot: String(r['item_name_snapshot']),
        unit_price_snapshot: Number(r['unit_price_snapshot']),
        quantity: Number(r['quantity']),
        line_total: Number(r['line_total']),
      })),
    };
  },

  updateQrOrderStatus(id: string, status: OrderStatus, cancellationReason?: string): QrOrderWithItems {
    const db = getLocalDb();
    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) throw new Error('ORDER_404:Order not found.');
    const curStatus = String(existing['status']) as OrderStatus;
    if (!canTransitionStatus(curStatus, status)) {
      throw new Error('ORDER_409:Status cannot be reversed or skipped.');
    }
    const now = new Date().toISOString();
    const tsCol =
      status === 'RECEIVED'
        ? ', received_at = ?'
        : status === 'PREPARING'
          ? ', preparing_at = ?'
          : status === 'SERVED'
            ? ', served_at = ?'
            : status === 'PAID'
              ? ', paid_at = ?'
              : status === 'CANCELLED'
                ? ', cancelled_at = ?, cancellation_reason = ?'
                : '';
    if (status === 'CANCELLED') {
      try {
        db.exec('ALTER TABLE orders ADD COLUMN cancellation_reason TEXT; ALTER TABLE orders ADD COLUMN cancelled_at TEXT;');
      } catch {
        // Columns already exist
      }
      db.prepare(`UPDATE orders SET status = ?, updated_at = ?${tsCol} WHERE id = ?`).run(
        status,
        now,
        now,
        (cancellationReason ?? '').trim() || null,
        id,
      );
    } else if (tsCol) {
      db.prepare(`UPDATE orders SET status = ?, updated_at = ?${tsCol} WHERE id = ?`).run(status, now, now, id);
    } else {
      db.prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ?`).run(status, now, id);
    }
    const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
    const sessionId = o['session_id'] ? String(o['session_id']) : null;
    if ((status === 'PAID' || status === 'CANCELLED') && sessionId) {
      const unpaid = db
        .prepare(`SELECT COUNT(*) AS unpaid_count FROM orders WHERE session_id = ? AND status NOT IN ('PAID', 'CANCELLED')`)
        .get(sessionId) as { unpaid_count: number };
      if (Number(unpaid.unpaid_count) === 0) {
        db.prepare(`UPDATE table_sessions SET status = 'PAID_CLOSED', closed_at = ? WHERE id = ? AND status = 'ACTIVE'`).run(
          now,
          sessionId,
        );
      }
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id) as Record<string, unknown>[];
    return {
      id: String(o['id']),
      order_code: String(o['order_code']),
      table_id: String(o['table_id']),
      session_id: sessionId,
      table_number_snapshot: Number(o['table_number_snapshot']),
      customer_name: String(o['customer_name']),
      customer_email: String(o['customer_email'] ?? ''),
      total_amount: Number(o['total_amount']),
      status: String(o['status']) as OrderStatus,
      tracking_token: o['tracking_token'] ? String(o['tracking_token']) : undefined,
      received_at: o['received_at'] ? String(o['received_at']) : null,
      preparing_at: o['preparing_at'] ? String(o['preparing_at']) : null,
      served_at: o['served_at'] ? String(o['served_at']) : null,
      paid_at: o['paid_at'] ? String(o['paid_at']) : null,
      created_at: String(o['created_at']),
      updated_at: String(o['updated_at']),
      items: items.map(r => ({
        id: String(r['id']),
        order_id: String(r['order_id']),
        menu_item_id: String(r['menu_item_id']),
        item_name_snapshot: String(r['item_name_snapshot']),
        unit_price_snapshot: Number(r['unit_price_snapshot']),
        quantity: Number(r['quantity']),
        line_total: Number(r['line_total']),
      })),
    };
  },

  settleTableOrders(tableId: string): { settled: number; pending_kitchen_count: number; closed_session_ids: string[] } {
    const db = getLocalDb();
    const now = new Date().toISOString();
    const res = db
      .prepare(`UPDATE orders SET status = 'PAID', paid_at = ?, updated_at = ? WHERE table_id = ? AND status = 'SERVED'`)
      .run(now, now, tableId);
    const pending = db
      .prepare(`SELECT COUNT(*) AS c FROM orders WHERE table_id = ? AND status IN ('NEW','RECEIVED','PREPARING')`)
      .get(tableId) as { c: number };
    const activeSessions = db
      .prepare(`SELECT id FROM table_sessions WHERE table_id = ? AND status = 'ACTIVE'`)
      .all(tableId) as Array<{ id: string }>;
    const closedSessionIds: string[] = [];
    for (const s of activeSessions) {
      const unpaid = db
        .prepare(`SELECT COUNT(*) AS c FROM orders WHERE session_id = ? AND status NOT IN ('PAID', 'CANCELLED')`)
        .get(s.id) as { c: number };
      if (Number(unpaid.c) === 0) {
        db.prepare(`UPDATE table_sessions SET status = 'PAID_CLOSED', closed_at = ? WHERE id = ? AND status = 'ACTIVE'`).run(
          now,
          s.id,
        );
        closedSessionIds.push(s.id);
      }
    }
    return {
      settled: Number(res.changes),
      pending_kitchen_count: Number(pending.c),
      closed_session_ids: closedSessionIds,
    };
  },

  getSessionByToken(sessionToken: string): TableSessionSummary | null {
    const db = getLocalDb();
    const s = db.prepare('SELECT * FROM table_sessions WHERE session_token = ? LIMIT 1').get(sessionToken.trim()) as
      | Record<string, unknown>
      | undefined;
    if (!s) return null;
    return {
      id: String(s['id']),
      table_id: String(s['table_id']),
      table_number: Number(s['table_number_snapshot']),
      guest_name: String(s['guest_name']),
      guest_email: String(s['guest_email'] ?? ''),
      source: String(s['source'] ?? 'QR') as TableSessionSource,
      session_token: String(s['session_token']),
      status: String(s['status'] ?? 'ACTIVE') as TableSessionStatus,
      opened_at: String(s['opened_at']),
      closed_at: s['closed_at'] ? String(s['closed_at']) : null,
    };
  },

  getActiveSessionSummaryForTable(tableId: string): TableSessionSummary | null {
    const db = getLocalDb();
    const s = db
      .prepare(`SELECT * FROM table_sessions WHERE table_id = ? AND status = 'ACTIVE' LIMIT 1`)
      .get(tableId) as Record<string, unknown> | undefined;
    if (!s) return null;
    return {
      id: String(s['id']),
      table_id: String(s['table_id']),
      table_number: Number(s['table_number_snapshot']),
      guest_name: String(s['guest_name']),
      guest_email: String(s['guest_email'] ?? ''),
      source: String(s['source'] ?? 'QR') as TableSessionSource,
      session_token: String(s['session_token']),
      status: String(s['status'] ?? 'ACTIVE') as TableSessionStatus,
      opened_at: String(s['opened_at']),
      closed_at: s['closed_at'] ? String(s['closed_at']) : null,
    };
  },

  getActiveTableProfileByToken(sessionToken: string): { activeProfile: ActiveTableProfile | null; settled: boolean } {
    const db = getLocalDb();
    const s = db.prepare('SELECT * FROM table_sessions WHERE session_token = ? LIMIT 1').get(sessionToken.trim()) as
      | Record<string, unknown>
      | undefined;
    if (!s) return { activeProfile: null, settled: false };
    if (String(s['status']) === 'PAID_CLOSED') return { activeProfile: null, settled: true };

    const sessionId = String(s['id']);
    const ordersRows = db
      .prepare('SELECT * FROM orders WHERE session_id = ? ORDER BY created_at ASC')
      .all(sessionId) as Record<string, unknown>[];
    const orders: QrOrderWithItems[] = ordersRows.map(o => {
      const itemsRows = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(String(o['id'])) as Record<
        string,
        unknown
      >[];
      return {
        id: String(o['id']),
        order_code: String(o['order_code']),
        table_id: String(o['table_id']),
        session_id: sessionId,
        table_number_snapshot: Number(o['table_number_snapshot']),
        customer_name: String(o['customer_name']),
        customer_email: String(o['customer_email'] ?? ''),
        total_amount: Number(o['total_amount']),
        status: String(o['status']) as OrderStatus,
        tracking_token: o['tracking_token'] ? String(o['tracking_token']) : undefined,
        received_at: o['received_at'] ? String(o['received_at']) : null,
        preparing_at: o['preparing_at'] ? String(o['preparing_at']) : null,
        served_at: o['served_at'] ? String(o['served_at']) : null,
        paid_at: o['paid_at'] ? String(o['paid_at']) : null,
        created_at: String(o['created_at']),
        updated_at: String(o['updated_at']),
        items: itemsRows.map(r => ({
          id: String(r['id']),
          order_id: String(r['order_id']),
          menu_item_id: String(r['menu_item_id']),
          item_name_snapshot: String(r['item_name_snapshot']),
          unit_price_snapshot: Number(r['unit_price_snapshot']),
          quantity: Number(r['quantity']),
          line_total: Number(r['line_total']),
        })),
      };
    });
    let totalBillPaise = 0;
    let paidPaise = 0;
    for (const o of orders) {
      if (o.status === 'CANCELLED') continue;
      totalBillPaise += o.total_amount;
      if (o.status === 'PAID') paidPaise += o.total_amount;
    }
    return {
      activeProfile: {
        id: sessionId,
        table_id: String(s['table_id']),
        table_number: Number(s['table_number_snapshot']),
        guest_name: String(s['guest_name']),
        guest_email: String(s['guest_email'] ?? ''),
        source: String(s['source'] ?? 'QR') as TableSessionSource,
        status: String(s['status']) as TableSessionStatus,
        opened_at: String(s['opened_at']),
        closed_at: s['closed_at'] ? String(s['closed_at']) : null,
        total_bill_paise: totalBillPaise,
        paid_paise: paidPaise,
        remaining_due_paise: Math.max(0, totalBillPaise - paidPaise),
        orders,
      },
      settled: false,
    };
  },

  listManagerTableSessions(): { activeSessions: ActiveTableProfile[]; paidHistory: PaidSessionHistoryItem[] } {
    const db = getLocalDb();
    const activeRows = db
      .prepare(`SELECT * FROM table_sessions WHERE status = 'ACTIVE' ORDER BY opened_at DESC`)
      .all() as Record<string, unknown>[];
    const activeSessions = activeRows
      .map(s => this.getActiveTableProfileByToken(String(s['session_token'])).activeProfile)
      .filter((p): p is ActiveTableProfile => Boolean(p));

    const histRows = db
      .prepare(`SELECT * FROM table_sessions WHERE status = 'PAID_CLOSED' ORDER BY closed_at DESC LIMIT 50`)
      .all() as Record<string, unknown>[];
    const paidHistory: PaidSessionHistoryItem[] = histRows.map(s => {
      const orders = db
        .prepare(`SELECT status, total_amount FROM orders WHERE session_id = ?`)
        .all(String(s['id'])) as Array<{ status: string; total_amount: number }>;
      return {
        id: String(s['id']),
        table_id: String(s['table_id']),
        table_number: Number(s['table_number_snapshot']),
        guest_name: String(s['guest_name']),
        guest_email: String(s['guest_email'] ?? ''),
        source: String(s['source'] ?? 'QR') as TableSessionSource,
        opened_at: String(s['opened_at']),
        closed_at: String(s['closed_at'] ?? s['opened_at']),
        order_count: orders.filter(o => o.status !== 'CANCELLED').length,
        total_paid_paise: orders.filter(o => o.status === 'PAID').reduce((sum, o) => sum + Number(o.total_amount), 0),
      };
    });
    return { activeSessions, paidHistory };
  },

  listGalleryImages(onlyVisible = false): GalleryImage[] {
    const db = getLocalDb();
    const where = onlyVisible ? 'WHERE is_visible = 1' : '';
    const rows = db.prepare(`SELECT * FROM gallery_images ${where} ORDER BY sort_order ASC, created_at DESC`).all() as Record<string, unknown>[];
    return rows.map(mapGallery);
  },

  createGalleryImage(input: {
    image_url: string;
    storage_key: string;
    blur_placeholder: string;
    width: number;
    height: number;
    caption?: string | undefined;
    category?: string | undefined;
    is_featured_hero?: boolean | undefined;
    sort_order?: number | undefined;
  }): GalleryImage {
    const db = getLocalDb();
    const rowCount = db.prepare('SELECT COUNT(*) AS cnt FROM gallery_images').get() as { cnt: number };
    if ((rowCount?.cnt ?? 0) >= 15) {
      throw new Error('Gallery is at the 15-photo maximum.');
    }
    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO gallery_images (id, image_url, storage_key, blur_placeholder, width, height, caption, category, is_featured_hero, sort_order, is_visible, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).run(
      id,
      input.image_url.trim(),
      input.storage_key.trim(),
      input.blur_placeholder,
      input.width,
      input.height,
      (input.caption ?? '').trim(),
      (input.category ?? 'AMBIENCE').trim(),
      input.is_featured_hero ? 1 : 0,
      input.sort_order ?? rowCount.cnt ?? 0,
      now,
    );
    const row = db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id) as Record<string, unknown>;
    return mapGallery(row);
  },

  updateGalleryImage(id: string, patch: { is_visible?: boolean | undefined; is_featured_hero?: boolean | undefined; caption?: string | undefined }): GalleryImage {
    const db = getLocalDb();
    const cur = db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!cur) throw new Error('NOT_FOUND:Gallery image not found.');
    db.prepare('UPDATE gallery_images SET is_visible = ?, is_featured_hero = ?, caption = ? WHERE id = ?').run(
      patch.is_visible !== undefined ? (patch.is_visible ? 1 : 0) : Number(cur['is_visible']),
      patch.is_featured_hero !== undefined ? (patch.is_featured_hero ? 1 : 0) : Number(cur['is_featured_hero']),
      patch.caption !== undefined ? patch.caption.trim() : String(cur['caption'] ?? ''),
      id,
    );
    const row = db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id) as Record<string, unknown>;
    return mapGallery(row);
  },

  deleteGalleryImage(id: string): void {
    const db = getLocalDb();
    const row = db.prepare('SELECT storage_key FROM gallery_images WHERE id = ?').get(id) as { storage_key?: string } | undefined;
    const res = db.prepare('DELETE FROM gallery_images WHERE id = ?').run(id);
    if (res.changes === 0) throw new Error('NOT_FOUND:Gallery image not found.');
    if (row?.storage_key) void deleteStorageObject(row.storage_key);
  },

  listTeamMembers(onlyVisible = false): TeamMember[] {
    const db = getLocalDb();
    const where = onlyVisible ? 'WHERE is_visible = 1' : '';
    const rows = db
      .prepare(
        `SELECT * FROM team_members ${where}
         ORDER BY CASE group_type WHEN 'OWNER' THEN 0 WHEN 'CHEF' THEN 1 ELSE 2 END, sort_order ASC, created_at ASC`,
      )
      .all() as Record<string, unknown>[];
    return rows.map(r => ({
      id: String(r['id']),
      name: String(r['name']),
      role_title: String(r['role_title']),
      group_type: String(r['group_type']) as TeamMemberGroup,
      bio_or_specialty: String(r['bio_or_specialty'] ?? ''),
      image_url: r['image_url'] ? String(r['image_url']) : null,
      storage_key: String(r['storage_key'] ?? ''),
      blur_placeholder: String(r['blur_placeholder'] ?? ''),
      sort_order: Number(r['sort_order'] ?? 0),
      is_visible: Boolean(r['is_visible']),
      created_at: String(r['created_at']),
    }));
  },

  upsertTeamMember(input: {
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
  }): TeamMember {
    const db = getLocalDb();
    const now = new Date().toISOString();
    if (input.id) {
      const cur = db.prepare('SELECT * FROM team_members WHERE id = ?').get(input.id) as
        | Record<string, unknown>
        | undefined;
      if (!cur) throw new Error('NOT_FOUND:Team member not found.');
      const prevKey = String(cur['storage_key'] ?? '');
      const nextKey = input.storage_key !== undefined ? input.storage_key : prevKey;
      if (prevKey && input.storage_key !== undefined && input.storage_key !== prevKey) {
        void deleteStorageObject(prevKey);
      }
      const nextUrl =
        input.image_url === undefined
          ? (cur['image_url'] ? String(cur['image_url']) : null)
          : input.image_url || null;
      db.prepare(
        `UPDATE team_members
         SET name = ?, role_title = ?, group_type = ?, bio_or_specialty = ?,
             image_url = ?, storage_key = ?, blur_placeholder = ?, sort_order = ?, is_visible = ?
         WHERE id = ?`,
      ).run(
        input.name.trim(),
        input.role_title.trim(),
        input.group_type,
        (input.bio_or_specialty ?? '').trim(),
        nextUrl,
        nextKey,
        input.blur_placeholder || String(cur['blur_placeholder'] ?? ''),
        input.sort_order ?? Number(cur['sort_order'] ?? 0),
        input.is_visible !== undefined ? (input.is_visible ? 1 : 0) : Number(cur['is_visible'] ?? 1),
        input.id,
      );
      return this.listTeamMembers(false).find(m => m.id === input.id)!;
    }

    const id = randomUUID();
    db.prepare(
      `INSERT INTO team_members (id, name, role_title, group_type, bio_or_specialty, image_url, storage_key, blur_placeholder, sort_order, is_visible, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.name.trim(),
      input.role_title.trim(),
      input.group_type,
      (input.bio_or_specialty ?? '').trim(),
      input.image_url || null,
      (input.storage_key ?? '').trim(),
      input.blur_placeholder ?? '',
      input.sort_order ?? 0,
      input.is_visible ?? true ? 1 : 0,
      now,
    );
    return this.listTeamMembers(false).find(m => m.id === id)!;
  },

  deleteTeamMember(id: string): void {
    const db = getLocalDb();
    const row = db.prepare('SELECT storage_key FROM team_members WHERE id = ?').get(id) as
      | { storage_key?: string }
      | undefined;
    const res = db.prepare('DELETE FROM team_members WHERE id = ?').run(id);
    if (res.changes === 0) throw new Error('NOT_FOUND:Team member not found.');
    if (row?.storage_key) void deleteStorageObject(row.storage_key);
  },
};
