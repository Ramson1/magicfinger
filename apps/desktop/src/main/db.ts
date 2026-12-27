import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  DEFAULT_SETTINGS,
  genId,
  isSyncedSettingKey,
  nowIso,
  type Settings,
  type Role,
} from '@magicfinger/core';

/**
 * Local database = SQLite through Node's built-in `node:sqlite` (no native module to
 * compile, works identically in Node 25 and inside Electron). This small adapter keeps
 * small helpers the rest of the main process uses: `transaction()`.
 */
export interface SqlStatement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
}

export interface Db {
  prepare(sql: string): SqlStatement;
  exec(sql: string): void;
  close(): void;
  /** Run `fn` inside BEGIN IMMEDIATE / COMMIT (rollback on error). Returns a callable. */
  transaction<T>(fn: () => T): () => T;
}

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(pin, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  try {
    const [algo, salt, hash] = stored.split('$');
    if (algo !== 'scrypt' || !salt || !hash) return false;
    const candidate = scryptSync(pin, salt, 32);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

const MIGRATIONS: string[] = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, username TEXT NOT NULL UNIQUE,
    pin_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, phone TEXT NOT NULL DEFAULT '',
    last_login_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE categories (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#f4a732',
    sort INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE products (
    id TEXT PRIMARY KEY, category_id TEXT, name TEXT NOT NULL, sku TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, sizes_json TEXT NOT NULL DEFAULT '[]',
    image TEXT NOT NULL DEFAULT '', available INTEGER NOT NULL DEFAULT 1, is_special INTEGER NOT NULL DEFAULT 0,
    special_price REAL, stock_item_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE customers (
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
    birthday TEXT, cashback_balance REAL NOT NULL DEFAULT 0, loyalty_points REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE restaurant_tables (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, seats INTEGER NOT NULL DEFAULT 4,
    status TEXT NOT NULL DEFAULT 'available', updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE inventory_items (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'pcs', qty REAL NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0, low_stock REAL NOT NULL DEFAULT 0, expiry_date TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE recipes (
    id TEXT PRIMARY KEY, product_id TEXT NOT NULL, item_id TEXT NOT NULL, qty REAL NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE stock_movements (
    id TEXT PRIMARY KEY, item_id TEXT NOT NULL, type TEXT NOT NULL, qty REAL NOT NULL,
    reason TEXT NOT NULL DEFAULT '', ref TEXT, user_id TEXT, created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE sales (
    id TEXT PRIMARY KEY, receipt_no TEXT NOT NULL UNIQUE, customer_id TEXT, user_id TEXT NOT NULL,
    order_type TEXT NOT NULL DEFAULT 'dine_in', table_id TEXT, subtotal REAL NOT NULL, discount REAL NOT NULL DEFAULT 0,
    vat REAL NOT NULL DEFAULT 0, delivery_fee REAL NOT NULL DEFAULT 0, total REAL NOT NULL,
    cashback_earned REAL NOT NULL DEFAULT 0, cashback_redeemed REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'completed', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE sale_items (
    id TEXT PRIMARY KEY, sale_id TEXT NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL,
    size TEXT, qty REAL NOT NULL, unit_price REAL NOT NULL, cost REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE sale_payments (
    id TEXT PRIMARY KEY, sale_id TEXT NOT NULL, method TEXT NOT NULL, amount REAL NOT NULL,
    reference TEXT, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE cashback_ledger (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, sale_id TEXT, type TEXT NOT NULL, amount REAL NOT NULL,
    balance_after REAL NOT NULL, reason TEXT, user_id TEXT, created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE expenses (
    id TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', amount REAL NOT NULL,
    method TEXT NOT NULL DEFAULT 'cash', date TEXT NOT NULL, user_id TEXT, created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE licenses (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, plan TEXT NOT NULL, expires_at TEXT NOT NULL,
    token TEXT NOT NULL, max_devices INTEGER NOT NULL DEFAULT 5, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE devices (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, platform TEXT NOT NULL DEFAULT '',
    tenant_id TEXT NOT NULL DEFAULT '', last_seen_at TEXT, last_sync_at TEXT,
    updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE held_orders (
    id TEXT PRIMARY KEY, label TEXT NOT NULL, order_type TEXT NOT NULL, table_id TEXT, customer_id TEXT,
    cart_json TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', user_id TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE kot (
    id TEXT PRIMARY KEY, sale_id TEXT NOT NULL, table_id TEXT, table_name TEXT, section TEXT NOT NULL DEFAULT 'Main Kitchen',
    items_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL, ready_at TEXT, served_at TEXT
  );
  CREATE TABLE shifts (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, opened_at TEXT NOT NULL, opening_float REAL NOT NULL DEFAULT 0,
    closed_at TEXT, counted_cash REAL, expected_cash REAL, note TEXT, status TEXT NOT NULL DEFAULT 'open'
  );
  CREATE TABLE audit_logs (
    id TEXT PRIMARY KEY, user_id TEXT, user_name TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL,
    entity_id TEXT, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
  );
  CREATE TABLE outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, table_name TEXT NOT NULL, row_id TEXT NOT NULL,
    created_at TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, last_error TEXT
  );
  CREATE UNIQUE INDEX outbox_unique ON outbox(table_name, row_id);
  CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT);
  CREATE INDEX idx_sales_created ON sales(created_at);
  CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);
  CREATE INDEX idx_ledger_customer ON cashback_ledger(customer_id);
  CREATE INDEX idx_kot_status ON kot(status);
  CREATE INDEX idx_stock_item ON stock_movements(item_id);
  `,
  // 2: kot is synced to the cloud mirror so the staff mobile app receives kitchen tickets.
  `
  ALTER TABLE kot ADD COLUMN deleted_at TEXT;
  CREATE INDEX idx_kot_updated ON kot(updated_at);
  `,
  // 3: inventory tracking by area, and who used/took each item.
  `
  ALTER TABLE inventory_items ADD COLUMN area TEXT NOT NULL DEFAULT 'Kitchen';
  ALTER TABLE stock_movements ADD COLUMN area TEXT NOT NULL DEFAULT '';
  ALTER TABLE stock_movements ADD COLUMN used_by TEXT NOT NULL DEFAULT '';
  CREATE INDEX idx_stock_created ON stock_movements(created_at);
  `,
  // 4: team chat messages. Shared instantly between devices on the same Wi-Fi network.
  `
  CREATE TABLE chat_messages (
    id TEXT PRIMARY KEY, from_user_id TEXT, from_name TEXT NOT NULL, from_role TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL, device_id TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
  );
  CREATE INDEX idx_chat_created ON chat_messages(created_at);
  `,
  // 5: team chat messages also sync to the cloud. updated_at tracks the last change for sync.
  `
  ALTER TABLE chat_messages ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';
  UPDATE chat_messages SET updated_at = created_at WHERE updated_at = '';
  CREATE INDEX idx_chat_updated ON chat_messages(updated_at);
  `,
  // 6: staff shift schedule (assigned by admin / manager) and staff clock in / clock out records.
  `
  CREATE TABLE staff_shifts (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, shift_date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL,
    position TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'scheduled',
    assigned_by TEXT, assigned_by_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE INDEX idx_staff_shifts_user_date ON staff_shifts(user_id, shift_date);
  CREATE INDEX idx_staff_shifts_date ON staff_shifts(shift_date);
  CREATE TABLE clock_records (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, shift_id TEXT,
    clock_in_at TEXT NOT NULL, clock_out_at TEXT, clock_in_note TEXT NOT NULL DEFAULT '', clock_out_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE INDEX idx_clock_user_in ON clock_records(user_id, clock_in_at);
  CREATE INDEX idx_clock_shift ON clock_records(shift_id);
  `,
  // 7: every stock quantity must come from the movement ledger (opening stock + sale, use, delivery,
  // waste, adjust and refund movements). Add one opening movement per item so the ledger sums to qty.
  `
  INSERT OR IGNORE INTO stock_movements(id, item_id, type, qty, reason, ref, user_id, area, used_by, created_at, updated_at, deleted_at)
  SELECT 'open-' || i.id, i.id, 'in',
         ROUND(i.qty - COALESCE((SELECT SUM(m.qty) FROM stock_movements m WHERE m.item_id = i.id AND m.deleted_at IS NULL), 0), 2),
         'Opening stock', NULL, NULL, i.area, '', i.created_at, i.updated_at, NULL
  FROM inventory_items i
  WHERE ABS(i.qty - COALESCE((SELECT SUM(m.qty) FROM stock_movements m WHERE m.item_id = i.id AND m.deleted_at IS NULL), 0)) > 0.0001;
  INSERT OR IGNORE INTO outbox(table_name, row_id, created_at)
  SELECT 'stock_movements', 'open-' || i.id, i.updated_at FROM inventory_items i;
  `,
  // 8: settings sync like other tables. The row id is the setting key. Existing values are
  // queued so they reach the cloud and Wi-Fi peers after the update.
  `
  ALTER TABLE settings RENAME COLUMN key TO id;
  INSERT OR IGNORE INTO outbox(table_name, row_id, created_at)
  SELECT 'settings', id, updated_at FROM settings
  WHERE id NOT IN ('sync_url','sync_anon_key','sync_enabled','tenant_id','device_id','device_name','license_public_key','trial_seeded');
  `,
];

function migrate(db: Db): void {
  const current = Number((db.prepare('PRAGMA user_version').get() as { user_version?: number } | undefined)?.user_version ?? 0);
  for (let i = current; i < MIGRATIONS.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    })();
  }
}

export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
  const db: Db = {
    prepare: (sql) => raw.prepare(sql) as unknown as SqlStatement,
    exec: (sql) => raw.exec(sql),
    close: () => raw.close(),
    transaction: <T,>(fn: () => T) => () => {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        raw.exec('COMMIT');
        return result;
      } catch (e) {
        try { raw.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw e;
      }
    },
  };
  migrate(db);
  return db;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function getSettings(db: Db): Settings {
  const rows = db.prepare('SELECT id, value FROM settings').all() as Array<{ id: string; value: string }>;
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (!(row.id in DEFAULT_SETTINGS)) continue;
    try {
      const parsed = JSON.parse(row.value);
      const def = (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[row.id];
      out[row.id] =
        typeof def === 'number' ? Number(parsed) : typeof def === 'boolean' ? Boolean(parsed) : String(parsed ?? '');
    } catch {
      /* ignore malformed setting */
    }
  }
  return out as unknown as Settings;
}

export function saveSettings(db: Db, partial: Record<string, unknown>): Settings {
  const now = nowIso();
  const stmt = db.prepare(
    'INSERT INTO settings(id, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  );
  const synced: string[] = [];
  db.transaction(() => {
    for (const [key, value] of Object.entries(partial)) {
      if (!(key in DEFAULT_SETTINGS)) continue;
      stmt.run(key, JSON.stringify(value), now);
      if (isSyncedSettingKey(key)) synced.push(key);
    }
    for (const key of synced) outbox(db, 'settings', key);
  })();
  return getSettings(db);
}

/** Default values on a new device are dated 1970, so a saved cloud value always wins on first sync. */
const DEFAULT_SEED_STAMP = '1970-01-01T00:00:00.000Z';

function seedSettingIfMissing(db: Db, key: string, value: unknown, stamp?: string): void {
  const exists = db.prepare('SELECT 1 FROM settings WHERE id = ?').get(key);
  if (!exists) {
    db.prepare('INSERT INTO settings(id, value, updated_at) VALUES (?, ?, ?)').run(key, JSON.stringify(value), stamp ?? nowIso());
  }
}

// ---------------------------------------------------------------------------
// Outbox / audit helpers
// ---------------------------------------------------------------------------

export function outbox(db: Db, table: string, id: string): void {
  db.prepare(
    'INSERT INTO outbox(table_name, row_id, created_at) VALUES (?, ?, ?) ON CONFLICT(table_name, row_id) DO UPDATE SET created_at = excluded.created_at',
  ).run(table, id, nowIso());
}

export function audit(
  db: Db,
  user: { id: string | null; name: string; role?: Role },
  action: string,
  entity: string,
  entityId: string | null,
  detail = '',
): void {
  // Developer actions never show up in the audit log.
  if (user.role === 'dev') return;
  db.prepare(
    'INSERT INTO audit_logs(id, user_id, user_name, action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(genId(), user.id, user.name, action, entity, entityId, detail, nowIso());
}

export function getSyncState(db: Db, key: string): string | null {
  const row = db.prepare('SELECT value FROM sync_state WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSyncState(db: Db, key: string, value: string | null): void {
  if (value === null) db.prepare('DELETE FROM sync_state WHERE key = ?').run(key);
  else
    db.prepare(
      'INSERT INTO sync_state(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ).run(key, value);
}

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------

export interface SeedOptions {
  deviceName?: string;
  deviceKind?: Role;
  skipSampleData?: boolean;
}

/** Seed default settings, the first admin, and a sample restaurant menu. Idempotent. */
export function seedDb(db: Db, opts: SeedOptions = {}): void {
  const now = nowIso();
  seedSettingIfMissing(db, 'device_id', genId());
  seedSettingIfMissing(db, 'device_name', opts.deviceName || 'Admin Desktop');
  seedSettingIfMissing(db, 'tenant_id', '');
  seedSettingIfMissing(db, 'license_public_key', '');
  // store defaults for all settings keys (synced defaults use an old stamp so cloud values win)
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    seedSettingIfMissing(db, k, v, isSyncedSettingKey(k) ? DEFAULT_SEED_STAMP : undefined);
  }

  const userCount = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
  if (userCount > 0) return;

  db.transaction(() => {
    const insUser = db.prepare(
      'INSERT INTO users(id, name, role, username, pin_hash, active, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)',
    );
    insUser.run(genId(), 'Restaurant Admin', 'admin', 'admin', hashPin('1234'), '', now, now);
    insUser.run(genId(), 'Front Cashier', 'cashier', 'cashier', hashPin('1234'), '', now, now);
    insUser.run(genId(), 'Kitchen Lead', 'kitchen', 'kitchen', hashPin('1234'), '', now, now);

    const deviceId = getSettings(db).device_id;
    db.prepare('INSERT INTO devices(id, name, kind, platform, tenant_id, last_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      deviceId,
      opts.deviceName || 'Admin Desktop',
      opts.deviceKind ?? 'admin',
      'win32',
      '',
      now,
      now,
    );

    if (opts.skipSampleData) return;

    // Tables
    const insTable = db.prepare('INSERT INTO restaurant_tables(id, name, seats, status, updated_at) VALUES (?, ?, ?, ?, ?)');
    [4, 4, 2, 2, 6, 6, 8, 4].forEach((seats, i) => insTable.run(genId(), `Table ${i + 1}`, seats, 'available', now));

    // Inventory items
    const inv: Record<string, string> = {};
    const insInv = db.prepare(
      'INSERT INTO inventory_items(id, name, unit, qty, cost, low_stock, expiry_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const invSeed: Array<[string, string, string, number, number, number]> = [
      ['rice', 'Rice (long grain)', 'kg', 50, 1400, 10],
      ['oil', 'Vegetable Oil', 'litre', 20, 2600, 5],
      ['chicken', 'Chicken', 'kg', 25, 3800, 5],
      ['fish', 'Fresh Fish', 'kg', 12, 4500, 4],
      ['plantain', 'Ripe Plantain', 'kg', 15, 900, 4],
      ['flour', 'Flour', 'kg', 30, 1000, 6],
      ['water', 'Bottled Water 50cl', 'pcs', 120, 250, 24],
      ['soda', 'Soft Drink Can', 'pcs', 96, 350, 24],
    ];
    const insOpenMove = db.prepare(
      'INSERT OR IGNORE INTO stock_movements(id, item_id, type, qty, reason, ref, user_id, area, used_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)',
    );
    for (const [key, name, unit, qty, cost, low] of invSeed) {
      const id = genId();
      inv[key] = id;
      insInv.run(id, name, unit, qty, cost, low, null, now, now);
      insOpenMove.run(`open-${id}`, id, 'in', qty, 'Opening stock', 'Kitchen', '', now, now);
    }

    // Categories
    const cats: Record<string, string> = {};
    const insCat = db.prepare('INSERT INTO categories(id, name, color, sort, updated_at) VALUES (?, ?, ?, ?, ?)');
    const catSeed: Array<[string, string, string]> = [
      ['rice', 'Rice & Grains', '#f4a732'],
      ['soups', 'Soups & Swallow', '#e0523f'],
      ['grills', 'Grills & Proteins', '#b4432f'],
      ['sides', 'Sides & Snacks', '#ffc15a'],
      ['drinks', 'Beverages', '#1f9d8b'],
    ];
    catSeed.forEach(([key, name, color], i) => {
      const id = genId();
      cats[key] = id;
      insCat.run(id, name, color, i, now);
    });

    // Products
    const insProd = db.prepare(
      `INSERT INTO products(id, category_id, name, sku, price, cost, sizes_json, image, available, is_special, special_price, stock_item_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '', 1, ?, ?, ?, ?, ?)`,
    );
    const insRecipe = db.prepare('INSERT INTO recipes(id, product_id, item_id, qty, updated_at) VALUES (?, ?, ?, ?, ?)');
    const prod = (
      cat: string,
      name: string,
      sku: string,
      price: number,
      cost: number,
      extras: { sizes?: Array<{ name: string; price: number }>; special?: number; stockItem?: string } = {},
      recipe: Array<[string, number]> = [],
    ) => {
      const id = genId();
      insProd.run(
        id, cats[cat], name, sku, price, cost, JSON.stringify(extras.sizes ?? []),
        extras.special ? 1 : 0, extras.special ?? null, extras.stockItem ? inv[extras.stockItem] : null, now, now,
      );
      for (const [itemKey, qty] of recipe) insRecipe.run(genId(), id, inv[itemKey], qty, now);
    };
    prod('rice', 'Jollof Rice', 'MF-R01', 3500, 1100, { sizes: [{ name: 'Regular', price: 3500 }, { name: 'Large', price: 5000 }] }, [['rice', 0.25], ['oil', 0.05]]);
    prod('rice', 'Fried Rice', 'MF-R02', 3500, 1150, {}, [['rice', 0.25], ['oil', 0.05]]);
    prod('rice', 'Ofada Rice & Sauce', 'MF-R03', 4200, 1400, {}, [['rice', 0.3], ['oil', 0.06]]);
    prod('soups', 'Egusi Soup', 'MF-S01', 3000, 1200, {}, [['oil', 0.08]]);
    prod('soups', 'Pepper Soup (Catfish)', 'MF-S02', 4500, 1900, {}, [['fish', 0.3]]);
    prod('soups', 'Pounded Yam', 'MF-S03', 900, 300, {}, []);
    prod('grills', 'Grilled Chicken', 'MF-G01', 3500, 1500, { sizes: [{ name: 'Quarter', price: 3500 }, { name: 'Half', price: 6500 }] }, [['chicken', 0.3]]);
    prod('grills', 'Peppered Goat Meat', 'MF-G02', 5000, 2200, {}, [['chicken', 0.3]]);
    prod('grills', 'Grilled Fish', 'MF-G03', 5500, 2400, { special: 4800 }, [['fish', 0.4]]);
    prod('sides', 'Fried Plantain', 'MF-D01', 1000, 350, {}, [['plantain', 0.2], ['oil', 0.02]]);
    prod('sides', 'Moi Moi', 'MF-D02', 1200, 450, {}, []);
    prod('sides', 'Coleslaw', 'MF-D03', 1000, 400, {}, []);
    prod('drinks', 'Chapman', 'MF-B01', 2000, 600, { sizes: [{ name: 'Glass', price: 2000 }, { name: 'Jug', price: 5500 }] }, []);
    prod('drinks', 'Zobo', 'MF-B02', 1500, 400, {}, []);
    prod('drinks', 'Bottled Water (50cl)', 'MF-B03', 500, 250, { stockItem: 'water' }, []);
    prod('drinks', 'Soft Drink (Can)', 'MF-B03C', 700, 350, { stockItem: 'soda' }, []);

    // Sample customers
    const insCust = db.prepare(
      'INSERT INTO customers(id, code, name, phone, birthday, cashback_balance, loyalty_points, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)',
    );
    insCust.run(genId(), 'MFC-0001', 'Ada Obi', '08030000001', '1994-05-12', 0, now, now);
    insCust.run(genId(), 'MFC-0002', 'Tunde Bakare', '08030000002', null, 0, now, now);
  })();
}
