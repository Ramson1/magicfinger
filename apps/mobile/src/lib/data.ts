/**
 * Data access for the staff app. SQLite is the source of truth; sync runs in the background.
 * On the first launch without a cloud connection, sample tickets and tables are inserted so
 * the screens can be reviewed offline.
 */
import { getState, getDb, enqueue, nowIso, purgeDemoRows, setState } from './local-db';
import { cloudEnabled } from './supabase';
import { syncNow } from './sync';

export type StaffRole = 'waiter' | 'kitchen' | 'manager' | 'admin' | 'cashier';
export type TicketStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';

export interface TicketItem {
  name: string;
  qty: number;
  size?: string;
  section: string;
}

export interface KitchenTicket {
  id: string;
  table_name: string | null;
  section: string;
  items: TicketItem[];
  status: TicketStatus;
  created_at: string;
}

export interface TableInfo {
  id: string;
  name: string;
  seats: number;
  status: 'available' | 'occupied' | 'reserved';
}

export interface StockItem {
  id: string;
  name: string;
  unit: string;
  qty: number;
  low_stock: number;
  area: string;
}

export interface StockMovement {
  id: string;
  item_id: string;
  item_name: string;
  type: string;
  qty: number;
  reason: string;
  area: string;
  used_by: string;
  created_at: string;
}

export interface InventoryView {
  items: StockItem[];
  movements: StockMovement[];
  lowStock: StockItem[];
  source: 'cloud' | 'demo';
}

/** Areas a mobile role can record usage for. */
export function staffAreas(role: string): string[] {
  if (role === 'kitchen') return ['Kitchen', 'Grill', 'Bar'];
  if (role === 'waiter' || role === 'cashier') return ['Outside / Service', 'Bar'];
  return ['Kitchen', 'Grill', 'Bar', 'Outside / Service', 'Store'];
}

function stockState(it: StockItem): 'out' | 'low' | 'ok' {
  if (it.qty <= 0) return 'out';
  if (it.qty <= it.low_stock) return 'low';
  return 'ok';
}

export function stockBadge(it: StockItem): 'out' | 'low' | 'ok' {
  return stockState(it);
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const DEMO_STOCK: StockItem[] = [
  { id: 'demo-stock-rice', name: 'Rice (long grain)', unit: 'kg', qty: 18, low_stock: 5, area: 'Kitchen' },
  { id: 'demo-stock-tomato', name: 'Fresh tomatoes', unit: 'kg', qty: 2, low_stock: 5, area: 'Kitchen' },
  { id: 'demo-stock-oil', name: 'Vegetable oil', unit: 'litre', qty: 9, low_stock: 3, area: 'Kitchen' },
  { id: 'demo-stock-chicken', name: 'Chicken (whole)', unit: 'kg', qty: 6, low_stock: 4, area: 'Grill' },
  { id: 'demo-stock-water', name: 'Bottled Water', unit: 'bottle', qty: 24, low_stock: 12, area: 'Bar' },
  { id: 'demo-stock-cups', name: 'Disposable cups', unit: 'pack', qty: 0, low_stock: 4, area: 'Outside / Service' },
  { id: 'demo-stock-napkin', name: 'Table napkins', unit: 'pack', qty: 3, low_stock: 6, area: 'Outside / Service' },
];

/** True when the app can receive real data (cloud or the desktop on Wi-Fi). Demo rows are only for a phone with no connection yet. */
async function isSynced(): Promise<boolean> {
  if (cloudEnabled) return true;
  return Boolean(await getState('lan_host'));
}

async function seedStockIfNeeded(): Promise<void> {
  if (await isSynced()) return;
  if (await getState('demo_stock_seeded')) return;
  const db = await getDb();
  const now = nowIso();
  for (const s of DEMO_STOCK) {
    await db.runAsync(
      'INSERT OR IGNORE INTO inventory_items(id, name, unit, qty, cost, low_stock, area, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)',
      s.id, s.name, s.unit, s.qty, s.low_stock, s.area, now, now,
    );
  }
  await setState('demo_stock_seeded', now);
}

const DEMO_TICKETS: KitchenTicket[] = [
  {
    id: 'demo-1', table_name: 'Table 3', section: 'Main Kitchen', status: 'pending', created_at: new Date(Date.now() - 6 * 60000).toISOString(),
    items: [{ name: 'Jollof Rice', qty: 2, size: 'Large', section: 'Main Kitchen' }, { name: 'Grilled Chicken', qty: 1, size: 'Half', section: 'Grill' }],
  },
  {
    id: 'demo-2', table_name: 'Table 6', section: 'Grill', status: 'preparing', created_at: new Date(Date.now() - 14 * 60000).toISOString(),
    items: [{ name: 'Grilled Fish', qty: 1, section: 'Grill' }, { name: 'Fried Plantain', qty: 2, section: 'Main Kitchen' }],
  },
];

const DEMO_TABLES: TableInfo[] = [
  { id: 't1', name: 'Table 1', seats: 4, status: 'available' },
  { id: 't2', name: 'Table 2', seats: 4, status: 'occupied' },
  { id: 't3', name: 'Table 3', seats: 2, status: 'occupied' },
  { id: 't4', name: 'Table 4', seats: 2, status: 'available' },
  { id: 't5', name: 'Table 5', seats: 6, status: 'reserved' },
  { id: 't6', name: 'Table 6', seats: 6, status: 'occupied' },
];

function parseItems(json: string): TicketItem[] {
  try { return JSON.parse(json) as TicketItem[]; } catch { return []; }
}

/** Remove sample rows as soon as the phone has a real connection (cloud or desktop on Wi-Fi). */
async function purgeDemoIfSynced(): Promise<void> {
  if (!(await isSynced())) return;
  const db = await getDb();
  await purgeDemoRows(db);
}

/** Seed sample rows once into SQLite when no cloud is configured (offline review mode). */
async function seedDemoIfNeeded(): Promise<void> {
  if (await isSynced()) {
    await purgeDemoIfSynced();
    return;
  }
  if (await getState('demo_seeded')) return;
  const db = await getDb();
  const now = nowIso();
  for (const t of DEMO_TICKETS) {
    await db.runAsync(
      'INSERT OR IGNORE INTO kot(id, sale_id, table_id, table_name, section, items_json, status, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)',
      t.id, `demo-sale-${t.id}`, t.table_name, t.section, JSON.stringify(t.items), t.status, t.created_at, now,
    );
  }
  for (const t of DEMO_TABLES) {
    await db.runAsync(
      'INSERT OR IGNORE INTO restaurant_tables(id, name, seats, status, updated_at) VALUES (?, ?, ?, ?, ?)',
      t.id, t.name, t.seats, t.status, now,
    );
  }
  await setState('demo_seeded', now);
}

export async function loadTickets(): Promise<{ tickets: KitchenTicket[]; source: 'cloud' | 'demo' }> {
  await seedDemoIfNeeded();
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string; table_name: string | null; section: string; items_json: string; status: string; created_at: string | null;
  }>("SELECT id, table_name, section, items_json, status, created_at FROM kot WHERE status != 'cancelled' AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 100");
  return {
    source: (await isSynced()) ? 'cloud' : 'demo',
    tickets: rows.map((r) => ({
      id: r.id,
      table_name: r.table_name,
      section: r.section,
      items: parseItems(r.items_json),
      status: (r.status || 'pending') as TicketStatus,
      created_at: r.created_at ?? new Date().toISOString(),
    })),
  };
}

/** Update a ticket locally first, then queue it for the next sync. Works offline. */
export async function setTicketStatus(id: string, status: TicketStatus): Promise<void> {
  if (id.startsWith('demo-')) return;
  const db = await getDb();
  const now = nowIso();
  await db.runAsync(
    `UPDATE kot SET status = ?, updated_at = ?,
       ready_at = CASE WHEN ? = 'ready' THEN COALESCE(ready_at, ?) ELSE ready_at END,
       served_at = CASE WHEN ? = 'served' THEN ? ELSE served_at END
     WHERE id = ?`,
    status, now, status, now, status, now, id,
  );
  await enqueue('kot', id);
  if (cloudEnabled) void syncNow();
}

export async function loadTables(): Promise<{ tables: TableInfo[]; source: 'cloud' | 'demo' }> {
  await seedDemoIfNeeded();
  await purgeDemoIfSynced();
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; name: string; seats: number; status: string }>(
    'SELECT id, name, seats, status FROM restaurant_tables WHERE deleted_at IS NULL ORDER BY name',
  );
  return {
    source: (await isSynced()) ? 'cloud' : 'demo',
    tables: rows.map((r) => ({
      id: r.id, name: r.name, seats: Number(r.seats ?? 4), status: (r.status || 'available') as TableInfo['status'],
    })),
  };
}

/** Stock items, low-stock alerts and recent usage history from local SQLite. */
export async function loadInventory(): Promise<InventoryView> {
  await seedStockIfNeeded();
  const db = await getDb();
  const items = (await db.getAllAsync<StockItem>(
    'SELECT id, name, unit, qty, low_stock, area FROM inventory_items WHERE deleted_at IS NULL ORDER BY area, name',
  )).map((i) => ({ ...i, qty: round2(Number(i.qty)), low_stock: Number(i.low_stock), area: i.area || 'Kitchen' }));
  const movements = (await db.getAllAsync<{
    id: string; item_id: string; item_name: string; type: string; qty: number; reason: string; area: string; used_by: string; created_at: string;
  }>(
    `SELECT m.id, m.item_id, COALESCE(i.name, 'Deleted item') AS item_name, m.type, m.qty, m.reason, m.area, m.used_by, m.created_at
     FROM stock_movements m LEFT JOIN inventory_items i ON i.id = m.item_id
     WHERE m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 80`,
  )).map((m) => ({ ...m, qty: Number(m.qty), reason: m.reason || '', area: m.area || '', used_by: m.used_by || '' }));
  return {
    items,
    movements,
    lowStock: items.filter((i) => stockState(i) !== 'ok'),
    source: (await isSynced()) ? 'cloud' : 'demo',
  };
}

/** Record an item used by staff. Saves the staff name, area and quantity, then queues sync. */
export async function recordStockUsage(input: {
  itemId: string; qty: number; area: string; reason: string; staffId: string; staffName: string;
}): Promise<{ item: StockItem; low: boolean }> {
  if (!input.itemId) throw new Error('Choose the item that was used.');
  if (!Number.isFinite(input.qty) || input.qty <= 0) throw new Error('Enter a quantity greater than zero.');
  const db = await getDb();
  const row = await db.getFirstAsync<StockItem>(
    'SELECT id, name, unit, qty, low_stock, area FROM inventory_items WHERE id = ? AND deleted_at IS NULL', input.itemId,
  );
  if (!row) throw new Error('This stock item was not found. Refresh the list.');
  const current = round2(Number(row.qty));
  const qty = round2(input.qty);
  if (qty > current + 0.0001) throw new Error(`Only ${current} ${row.unit} of ${row.name} is in stock.`);
  const now = nowIso();
  const nextQty = round2(current - qty);
  const area = input.area || row.area || 'Kitchen';
  const reason = input.reason.trim() || `Used in ${area}`;
  const staffName = input.staffName.trim() || 'Staff';
  const movementId = newId('sm');
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE inventory_items SET qty = ?, updated_at = ? WHERE id = ?', nextQty, now, row.id);
    await db.runAsync(
      'INSERT INTO stock_movements(id, item_id, type, qty, reason, ref, user_id, area, used_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)',
      movementId, row.id, 'out', -qty, reason, input.staffId, area, staffName, now, now,
    );
    await enqueue('inventory_items', row.id);
    await enqueue('stock_movements', movementId);
  });
  if (cloudEnabled) void syncNow();
  const item: StockItem = { ...row, qty: nextQty, low_stock: Number(row.low_stock), area: row.area || 'Kitchen' };
  return { item, low: stockState(item) !== 'ok' };
}

export interface StaffProfile {
  id: string;
  name: string;
  role: string;
  username: string;
}

export interface StaffShift {
  id: string;
  user_id: string;
  shift_date: string;
  start_time: string;
  end_time: string;
  position: string;
  note: string;
  status: string;
}

export interface ClockRecord {
  id: string;
  user_id: string;
  shift_id: string | null;
  clock_in_at: string;
  clock_out_at: string | null;
  clock_in_note: string;
  clock_out_note: string;
}

export interface MyAttendanceView {
  today: string;
  todayShifts: StaffShift[];
  upcoming: StaffShift[];
  current: ClockRecord | null;
  todayRecords: ClockRecord[];
}

export interface AttendanceHistoryRow extends ClockRecord {
  /** Worked minutes, or null while still clocked in. */
  minutes: number | null;
}

/** Every clock in / clock out record saved for this staff member, newest first. */
export async function loadAttendanceHistory(userId: string): Promise<AttendanceHistoryRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ClockRecord>(
    'SELECT * FROM clock_records WHERE user_id = ? AND deleted_at IS NULL ORDER BY clock_in_at DESC LIMIT 500',
    userId,
  );
  return rows.map((r) => {
    const inMs = Date.parse(r.clock_in_at);
    const outMs = r.clock_out_at ? Date.parse(r.clock_out_at) : NaN;
    const minutes = Number.isFinite(inMs) && Number.isFinite(outMs) ? Math.max(0, Math.round((outMs - inMs) / 60000)) : null;
    return { ...r, minutes };
  });
}

/** Active non-dev staff saved on this phone from the desktop (Wi-Fi) or cloud. */
export async function loadProfiles(): Promise<StaffProfile[]> {
  const db = await getDb();
  return db.getAllAsync<StaffProfile>(
    "SELECT id, name, role, username FROM users WHERE deleted_at IS NULL AND active = 1 AND role != 'dev' ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'manager' THEN 1 WHEN 'cashier' THEN 2 WHEN 'waiter' THEN 3 ELSE 4 END, name",
  );
}

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Own assigned shifts (received from the desktop) and today's clock records. */
export async function loadMyAttendance(userId: string): Promise<MyAttendanceView> {
  const db = await getDb();
  const now = new Date();
  const today = localDateKey(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
  const todayShifts = await db.getAllAsync<StaffShift>(
    "SELECT * FROM staff_shifts WHERE user_id = ? AND shift_date = ? AND status = 'scheduled' AND deleted_at IS NULL ORDER BY start_time",
    userId, today,
  );
  const upcoming = await db.getAllAsync<StaffShift>(
    "SELECT * FROM staff_shifts WHERE user_id = ? AND shift_date >= ? AND status = 'scheduled' AND deleted_at IS NULL ORDER BY shift_date, start_time LIMIT 200",
    userId, today,
  );
  const current = (await db.getFirstAsync<ClockRecord>(
    'SELECT * FROM clock_records WHERE user_id = ? AND clock_out_at IS NULL AND deleted_at IS NULL ORDER BY clock_in_at DESC LIMIT 1',
    userId,
  )) ?? null;
  const todayRecords = await db.getAllAsync<ClockRecord>(
    'SELECT * FROM clock_records WHERE user_id = ? AND deleted_at IS NULL AND clock_in_at BETWEEN ? AND ? ORDER BY clock_in_at DESC',
    userId, start, end,
  );
  if (current && !todayRecords.some((r) => r.id === current.id)) todayRecords.unshift(current);
  return { today, todayShifts, upcoming, current, todayRecords };
}

/** Cached license expiry (ISO string) from the last cloud sync, or null when none is cached. */
export async function getLicenseExpiry(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ expires_at: string | null }>(
    'SELECT expires_at FROM licenses WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1',
  );
  return row?.expires_at ?? null;
}
