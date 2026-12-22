import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { MenuItem } from './restaurant';
import { sampleMenu } from './restaurant';
import { publicRestaurantClient } from './restaurant.server';
import type { OrderStatus, QrOrderItem, QrOrderWithItems, RestaurantTable } from './qr-types';

const OPEN_STATUSES: OrderStatus[] = ['NEW', 'PREPARING', 'SERVED'];

const globalForDb = globalThis as unknown as {
  __maaQrDb?: DatabaseSync;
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

function getDb(): DatabaseSync {
  if (globalForDb.__maaQrDb) {
    globalForDb.__maaQrDb.exec(`
      CREATE TABLE IF NOT EXISTS owner_menu_items (
        id TEXT PRIMARY KEY,
        name_en TEXT NOT NULL,
        name_hi TEXT NOT NULL DEFAULT '',
        name_or TEXT NOT NULL DEFAULT '',
        description_en TEXT NOT NULL DEFAULT '',
        description_hi TEXT NOT NULL DEFAULT '',
        description_or TEXT NOT NULL DEFAULT '',
        price_paise INTEGER NOT NULL,
        category TEXT NOT NULL,
        image_key TEXT NOT NULL DEFAULT 'thali',
        vegetarian INTEGER NOT NULL DEFAULT 0,
        available INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `);
    return globalForDb.__maaQrDb;
  }

  const dataDir = join(process.cwd(), 'data');
  mkdirSync(dataDir, { recursive: true });
  const dbPath = join(dataDir, 'maa-qr.db');
  const db = new DatabaseSync(dbPath);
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

    CREATE TABLE IF NOT EXISTS qr_orders (
      id TEXT PRIMARY KEY,
      order_code TEXT NOT NULL UNIQUE,
      table_id TEXT NOT NULL REFERENCES tables(id),
      table_number INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'NEW'
        CHECK(status IN ('NEW','PREPARING','SERVED','PAID','CANCELLED')),
      total_paise INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS qr_orders_created_idx
      ON qr_orders(created_at DESC);

    CREATE TABLE IF NOT EXISTS qr_order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES qr_orders(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      unit_price_paise INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total_paise INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS owner_menu_items (
      id TEXT PRIMARY KEY,
      name_en TEXT NOT NULL,
      name_hi TEXT NOT NULL DEFAULT '',
      name_or TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      description_hi TEXT NOT NULL DEFAULT '',
      description_or TEXT NOT NULL DEFAULT '',
      price_paise INTEGER NOT NULL,
      category TEXT NOT NULL,
      image_key TEXT NOT NULL DEFAULT 'thali',
      vegetarian INTEGER NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS c FROM tables').get() as { c: number };
  if (countRow.c === 0) {
    const now = new Date().toISOString();
    const insert = db.prepare(`
      INSERT INTO tables (id, table_number, label, capacity, qr_slug, is_active, deleted_at, created_at, updated_at)
      VALUES (?, ?, '', 4, ?, 1, NULL, ?, ?)
    `);
    for (let n = 1; n <= 10; n++) {
      insert.run(randomUUID(), n, generateQrSlug(n), now, now);
    }
  }

  globalForDb.__maaQrDb = db;
  return db;
}

interface TableRow {
  id: string;
  table_number: number;
  label: string;
  capacity: number | null;
  qr_slug: string;
  is_active: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  open_orders_count?: number;
}

interface OrderRow {
  id: string;
  order_code: string;
  table_id: string;
  table_number: number;
  customer_name: string;
  customer_email: string;
  status: string;
  total_paise: number;
  created_at: string;
  updated_at: string;
}

interface OrderItemRow {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
}

function mapTable(row: TableRow): RestaurantTable {
  return {
    id: String(row.id),
    table_number: Number(row.table_number),
    label: String(row.label ?? ''),
    capacity: row.capacity === null || row.capacity === undefined ? null : Number(row.capacity),
    qr_slug: String(row.qr_slug),
    is_active: Number(row.is_active) === 1,
    deleted_at: row.deleted_at ? String(row.deleted_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    open_orders_count: row.open_orders_count !== undefined ? Number(row.open_orders_count) : undefined,
  };
}

/** List all tables (active and soft-deleted) with live open-order counts. */
export function listTables(includeArchived = true): RestaurantTable[] {
  const db = getDb();
  const where = includeArchived ? '' : 'WHERE t.deleted_at IS NULL';
  const rows = db
    .prepare(
      `
      SELECT
        t.*,
        (
          SELECT COUNT(*)
          FROM qr_orders o
          WHERE o.table_id = t.id AND o.status IN ('NEW','PREPARING','SERVED')
        ) AS open_orders_count
      FROM tables t
      ${where}
      ORDER BY t.deleted_at IS NOT NULL ASC, t.table_number ASC, t.created_at ASC
    `,
    )
    .all() as unknown as TableRow[];
  return rows.map(mapTable);
}

/** Find an active, non-deleted table by its unpredictable qr_slug. */
export function getActiveTableBySlug(qrSlug: string): RestaurantTable | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT * FROM tables
      WHERE qr_slug = ? AND is_active = 1 AND deleted_at IS NULL
      LIMIT 1
    `,
    )
    .get(qrSlug.trim()) as unknown as TableRow | undefined;
  return row ? mapTable(row) : null;
}

/** Create a new table with an auto-generated cryptographic qr_slug. */
export function createTable(input: {
  table_number: number;
  label?: string | undefined;
  capacity?: number | null | undefined;
}): RestaurantTable {
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM tables WHERE table_number = ? AND deleted_at IS NULL LIMIT 1')
    .get(input.table_number);
  if (existing) {
    throw new TableConflictError(`Table ${input.table_number} already exists.`);
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  const slug = generateQrSlug(input.table_number);
  db.prepare(
    `
    INSERT INTO tables (id, table_number, label, capacity, qr_slug, is_active, deleted_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 1, NULL, ?, ?)
  `,
  ).run(
    id,
    input.table_number,
    (input.label ?? '').trim(),
    input.capacity ?? null,
    slug,
    now,
    now,
  );

  const created = db
    .prepare('SELECT *, 0 AS open_orders_count FROM tables WHERE id = ?')
    .get(id) as unknown as TableRow;
  return mapTable(created);
}

/** Update table number, label, capacity, or active status. */
export function updateTable(
  id: string,
  patch: {
    table_number?: number | undefined;
    label?: string | undefined;
    capacity?: number | null | undefined;
    is_active?: boolean | undefined;
  },
): RestaurantTable {
  const db = getDb();
  const current = db.prepare('SELECT * FROM tables WHERE id = ? AND deleted_at IS NULL').get(id) as
    | TableRow
    | undefined;
  if (!current) {
    throw new TableNotFoundError('Table not found.');
  }

  const nextNumber = patch.table_number ?? Number(current.table_number);
  if (nextNumber !== Number(current.table_number)) {
    const conflict = db
      .prepare('SELECT id FROM tables WHERE table_number = ? AND deleted_at IS NULL AND id <> ? LIMIT 1')
      .get(nextNumber, id);
    if (conflict) {
      throw new TableConflictError(`Table ${nextNumber} is already in use.`);
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    `
    UPDATE tables
    SET table_number = ?, label = ?, capacity = ?, is_active = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(
    nextNumber,
    patch.label !== undefined ? patch.label.trim() : String(current.label ?? ''),
    patch.capacity !== undefined ? patch.capacity : current.capacity,
    patch.is_active !== undefined ? (patch.is_active ? 1 : 0) : Number(current.is_active),
    now,
    id,
  );

  const updated = db
    .prepare(
      `
      SELECT t.*, (SELECT COUNT(*) FROM qr_orders o WHERE o.table_id = t.id AND o.status IN ('NEW','PREPARING','SERVED')) AS open_orders_count
      FROM tables t WHERE t.id = ?
    `,
    )
    .get(id) as unknown as TableRow;
  return mapTable(updated);
}

/** Rotate a table's qr_slug to immediately invalidate leaked or old QR links. */
export function rotateTableQr(id: string): RestaurantTable {
  const db = getDb();
  const current = db.prepare('SELECT * FROM tables WHERE id = ? AND deleted_at IS NULL').get(id) as
    | TableRow
    | undefined;
  if (!current) {
    throw new TableNotFoundError('Table not found.');
  }

  const now = new Date().toISOString();
  const nextSlug = generateQrSlug(Number(current.table_number));
  db.prepare('UPDATE tables SET qr_slug = ?, updated_at = ? WHERE id = ?').run(nextSlug, now, id);

  const updated = db
    .prepare(
      `
      SELECT t.*, (SELECT COUNT(*) FROM qr_orders o WHERE o.table_id = t.id AND o.status IN ('NEW','PREPARING','SERVED')) AS open_orders_count
      FROM tables t WHERE t.id = ?
    `,
    )
    .get(id) as unknown as TableRow;
  return mapTable(updated);
}

/** Soft-delete a table unless it has open orders (NEW, PREPARING, SERVED). */
export function softDeleteTable(id: string): void {
  const db = getDb();
  const current = db.prepare('SELECT * FROM tables WHERE id = ? AND deleted_at IS NULL').get(id) as
    | TableRow
    | undefined;
  if (!current) {
    throw new TableNotFoundError('Table not found.');
  }

  const openRow = db
    .prepare(
      `SELECT COUNT(*) AS c FROM qr_orders WHERE table_id = ? AND status IN ('NEW','PREPARING','SERVED')`,
    )
    .get(id) as { c: number };
  if (openRow.c > 0) {
    throw new TableConflictError(
      `Table ${current.table_number} has ${openRow.c} open order(s). Settle them before deleting.`,
    );
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE tables SET deleted_at = ?, is_active = 0, updated_at = ? WHERE id = ?').run(now, now, id);
}

interface OwnerMenuRow {
  id: string;
  name_en: string;
  name_hi: string;
  name_or: string;
  description_en: string;
  description_hi: string;
  description_or: string;
  price_paise: number;
  category: string;
  image_key: string;
  vegetarian: number;
  available: number;
  created_at: string;
}

function mapOwnerMenuRow(row: OwnerMenuRow): MenuItem {
  return {
    id: String(row.id),
    name_en: String(row.name_en),
    name_hi: String(row.name_hi ?? ''),
    name_or: String(row.name_or ?? ''),
    description_en: String(row.description_en ?? ''),
    description_hi: String(row.description_hi ?? ''),
    description_or: String(row.description_or ?? ''),
    price_paise: Number(row.price_paise),
    category: String(row.category),
    image_key: String(row.image_key),
    vegetarian: Number(row.vegetarian) === 1,
    available: Number(row.available) === 1,
    created_at: String(row.created_at),
  };
}

/** List all owner-managed dishes from local SQLite plus any live Supabase dishes. */
export async function listAllOwnerMenuItems(): Promise<MenuItem[]> {
  const db = getDb();
  const localRows = db
    .prepare('SELECT * FROM owner_menu_items ORDER BY created_at DESC')
    .all() as unknown as OwnerMenuRow[];
  const localItems = localRows.map(mapOwnerMenuRow);

  let liveMenu: MenuItem[] = [];
  try {
    const { data, error } = await publicRestaurantClient()
      .from('menu_items')
      .select('*')
      .order('created_at')
      .order('id')
      .limit(300);
    if (!error && Array.isArray(data)) {
      liveMenu = data;
    }
  } catch {
    // Ignore Supabase error
  }

  const seenIds = new Set(localItems.map(i => i.id));
  return [...localItems, ...liveMenu.filter(i => !seenIds.has(i.id))];
}

/** Create or update a dish in owner_menu_items. */
export function saveOwnerMenuItem(input: {
  id?: string | undefined;
  name_en: string;
  name_hi: string;
  name_or: string;
  description_en: string;
  description_hi: string;
  description_or: string;
  price_paise: number;
  category: string;
  image_key: string;
  vegetarian: boolean;
  available: boolean;
}): MenuItem {
  const db = getDb();
  const id = input.id?.trim() || randomUUID();
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id, created_at FROM owner_menu_items WHERE id = ?').get(id) as
    | { id: string; created_at: string }
    | undefined;

  if (existing) {
    db.prepare(
      `
      UPDATE owner_menu_items
      SET name_en = ?, name_hi = ?, name_or = ?, description_en = ?, description_hi = ?, description_or = ?,
          price_paise = ?, category = ?, image_key = ?, vegetarian = ?, available = ?
      WHERE id = ?
    `,
    ).run(
      input.name_en,
      input.name_hi,
      input.name_or,
      input.description_en,
      input.description_hi,
      input.description_or,
      input.price_paise,
      input.category,
      input.image_key,
      input.vegetarian ? 1 : 0,
      input.available ? 1 : 0,
      id,
    );
  } else {
    db.prepare(
      `
      INSERT INTO owner_menu_items (
        id, name_en, name_hi, name_or, description_en, description_hi, description_or,
        price_paise, category, image_key, vegetarian, available, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
      id,
      input.name_en,
      input.name_hi,
      input.name_or,
      input.description_en,
      input.description_hi,
      input.description_or,
      input.price_paise,
      input.category,
      input.image_key,
      input.vegetarian ? 1 : 0,
      input.available ? 1 : 0,
      now,
    );
  }

  const row = db.prepare('SELECT * FROM owner_menu_items WHERE id = ?').get(id) as unknown as OwnerMenuRow;
  return mapOwnerMenuRow(row);
}

/** Fetch the combined available menu (local owner dishes + live Supabase menu_items + sampleMenu fallback). */
export async function getAuthoritativeAvailableMenu(): Promise<MenuItem[]> {
  const db = getDb();
  const localRows = db
    .prepare('SELECT * FROM owner_menu_items WHERE available = 1 ORDER BY created_at DESC')
    .all() as unknown as OwnerMenuRow[];
  const localItems = localRows.map(mapOwnerMenuRow);

  let liveMenu: MenuItem[] = [];
  try {
    const { data, error } = await publicRestaurantClient()
      .from('menu_items')
      .select('*')
      .eq('available', true)
      .order('created_at')
      .order('id')
      .limit(300);
    if (!error && Array.isArray(data)) {
      liveMenu = data;
    }
  } catch {
    // Fall back to sampleMenu if Supabase is unreachable
  }

  const combined = [...localItems];
  const seenIds = new Set(combined.map(i => i.id));
  for (const item of liveMenu) {
    if (!seenIds.has(item.id)) {
      combined.push(item);
      seenIds.add(item.id);
    }
  }

  if (combined.length === 0) return sampleMenu;
  const liveNames = new Set(combined.map(i => i.name_en.trim().toLowerCase()));
  return [...combined, ...sampleMenu.filter(i => !liveNames.has(i.name_en.trim().toLowerCase()))];
}

/** Atomically validate table, look up server-side dish prices, and create a QR order. */
export async function createQrOrder(input: {
  qr_slug: string;
  customer_name: string;
  customer_email?: string;
  items: Array<{ menu_item_id: string; quantity: number }>;
}): Promise<QrOrderWithItems> {
  const table = getActiveTableBySlug(input.qr_slug);
  if (!table) {
    throw new OrderValidationError('This table QR is no longer active—please ask your server.', 404);
  }

  const menu = await getAuthoritativeAvailableMenu();
  const menuById = new Map(menu.map(item => [item.id, item]));

  const resolvedItems: Array<{
    id: string;
    menu_item_id: string;
    item_name: string;
    unit_price_paise: number;
    quantity: number;
    line_total_paise: number;
  }> = [];

  let totalPaise = 0;
  for (const line of input.items) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) {
      throw new OrderValidationError('Item quantity must be between 1 and 20.', 400);
    }
    const dish = menuById.get(line.menu_item_id);
    if (!dish || !dish.available) {
      throw new OrderValidationError('One or more selected dishes are unavailable.', 400);
    }
    const unitPrice = Math.max(0, Number(dish.price_paise) || 0);
    const lineTotal = unitPrice * line.quantity;
    totalPaise += lineTotal;
    resolvedItems.push({
      id: randomUUID(),
      menu_item_id: dish.id,
      item_name: dish.name_en,
      unit_price_paise: unitPrice,
      quantity: line.quantity,
      line_total_paise: lineTotal,
    });
  }

  const db = getDb();
  const orderId = randomUUID();
  const orderCode = generateOrderCode();
  const now = new Date().toISOString();
  const customerName = input.customer_name.trim();
  const customerEmail = (input.customer_email ?? '').trim();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `
      INSERT INTO qr_orders (id, order_code, table_id, table_number, customer_name, customer_email, status, total_paise, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'NEW', ?, ?, ?)
    `,
    ).run(orderId, orderCode, table.id, table.table_number, customerName, customerEmail, totalPaise, now, now);

    const insertItem = db.prepare(`
      INSERT INTO qr_order_items (id, order_id, menu_item_id, item_name, unit_price_paise, quantity, line_total_paise)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of resolvedItems) {
      insertItem.run(
        item.id,
        orderId,
        item.menu_item_id,
        item.item_name,
        item.unit_price_paise,
        item.quantity,
        item.line_total_paise,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    id: orderId,
    order_code: orderCode,
    table_id: table.id,
    table_number: table.table_number,
    customer_name: customerName,
    customer_email: customerEmail,
    status: 'NEW',
    total_paise: totalPaise,
    created_at: now,
    updated_at: now,
    items: resolvedItems.map(i => ({ ...i, order_id: orderId })),
  };
}

/** List recent QR orders with their snapshotted line items. */
export function listQrOrders(limit = 150): QrOrderWithItems[] {
  const db = getDb();
  const orders = db
    .prepare('SELECT * FROM qr_orders ORDER BY created_at DESC LIMIT ?')
    .all(limit) as unknown as OrderRow[];
  if (orders.length === 0) return [];

  const orderIds = orders.map(o => String(o.id));
  const placeholders = orderIds.map(() => '?').join(',');
  const items = db
    .prepare(`SELECT * FROM qr_order_items WHERE order_id IN (${placeholders})`)
    .all(...orderIds) as unknown as OrderItemRow[];

  const itemsByOrder = new Map<string, QrOrderItem[]>();
  for (const row of items) {
    const orderId = String(row.order_id);
    const list = itemsByOrder.get(orderId) ?? [];
    list.push({
      id: String(row.id),
      order_id: orderId,
      menu_item_id: String(row.menu_item_id),
      item_name: String(row.item_name),
      unit_price_paise: Number(row.unit_price_paise),
      quantity: Number(row.quantity),
      line_total_paise: Number(row.line_total_paise),
    });
    itemsByOrder.set(orderId, list);
  }

  return orders.map(o => ({
    id: String(o.id),
    order_code: String(o.order_code),
    table_id: String(o.table_id),
    table_number: Number(o.table_number),
    customer_name: String(o.customer_name),
    customer_email: String(o.customer_email ?? ''),
    status: String(o.status) as OrderStatus,
    total_paise: Number(o.total_paise),
    created_at: String(o.created_at),
    updated_at: String(o.updated_at),
    items: itemsByOrder.get(String(o.id)) ?? [],
  }));
}

/** Update an order's status and return the full updated order. */
export function updateQrOrderStatus(id: string, status: OrderStatus): QrOrderWithItems {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE qr_orders SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, now, id);
  if (res.changes === 0) {
    throw new OrderValidationError('Order not found.', 404);
  }

  const orderRow = db.prepare('SELECT * FROM qr_orders WHERE id = ?').get(id) as unknown as OrderRow;
  const itemRows = db
    .prepare('SELECT * FROM qr_order_items WHERE order_id = ?')
    .all(id) as unknown as OrderItemRow[];

  return {
    id: String(orderRow.id),
    order_code: String(orderRow.order_code),
    table_id: String(orderRow.table_id),
    table_number: Number(orderRow.table_number),
    customer_name: String(orderRow.customer_name),
    customer_email: String(orderRow.customer_email ?? ''),
    status: String(orderRow.status) as OrderStatus,
    total_paise: Number(orderRow.total_paise),
    created_at: String(orderRow.created_at),
    updated_at: String(orderRow.updated_at),
    items: itemRows.map(row => ({
      id: String(row.id),
      order_id: String(row.order_id),
      menu_item_id: String(row.menu_item_id),
      item_name: String(row.item_name),
      unit_price_paise: Number(row.unit_price_paise),
      quantity: Number(row.quantity),
      line_total_paise: Number(row.line_total_paise),
    })),
  };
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

export { OPEN_STATUSES };
