import type {
  CashbackEntryType,
  OrderType,
  PaymentMethod,
  Role,
  SaleStatus,
  KotStatus,
  Settings,
  DiscountType,
  CartLineInput,
  DeviceRow,
  OutboxRow,
  SyncStatus,
  ShiftPreset,
} from '@magicfinger/core';

export type { Settings, CartLineInput, DeviceRow, OutboxRow, SyncStatus, KotStatus, Role, ShiftPreset };

export interface SessionUser {
  id: string;
  name: string;
  role: Role;
  username: string;
}

export interface LoginProfile {
  id: string;
  name: string;
  role: Role;
}

export interface StaffRow {
  id: string;
  name: string;
  role: Role;
  username: string;
  active: number;
  phone: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CategoryRow {
  id: string;
  name: string;
  color: string;
  sort: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface ProductSize {
  name: string;
  price: number;
}

export interface ProductRow {
  id: string;
  category_id: string | null;
  name: string;
  sku: string;
  price: number;
  cost: number;
  sizes_json: string;
  image: string;
  available: number;
  is_special: number;
  special_price: number | null;
  stock_item_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ProductInput {
  id?: string;
  name: string;
  categoryId: string | null;
  sku: string;
  price: number;
  cost: number;
  sizes: ProductSize[];
  image: string;
  available: boolean;
  isSpecial: boolean;
  specialPrice: number | null;
  stockItemId: string | null;
  recipe?: Array<{ itemId: string; qty: number }>;
}

export interface CustomerRow {
  id: string;
  code: string;
  name: string;
  phone: string;
  birthday: string | null;
  cashback_balance: number;
  loyalty_points: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CustomerInput {
  id?: string;
  name: string;
  phone: string;
  birthday?: string | null;
}

export interface TableRow {
  id: string;
  name: string;
  seats: number;
  status: 'available' | 'occupied' | 'reserved';
  updated_at: string;
  deleted_at: string | null;
}

export interface InventoryItemRow {
  id: string;
  name: string;
  unit: string;
  qty: number;
  cost: number;
  low_stock: number;
  expiry_date: string | null;
  /** Area where the item is stored or used: Kitchen, Grill, Bar, Outside / Service, Store. */
  area: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Result of inventory.list: items, recent movements and the products that take stock on sale. */
export interface InventoryListResult {
  items: InventoryItemRow[];
  movements: StockMovementRow[];
  /** Products linked to a stock item by a direct link or a recipe. */
  links: Array<{ itemId: string; productId: string; productName: string }>;
}

/** Stock left for a linked product, in sale units (pieces or whole portions). */
export interface ProductStock {
  productId: string;
  left: number;
  /** The stock item that limits the sale. */
  itemName: string;
  unit: string;
}

export interface InventoryItemInput {
  id?: string;
  name: string;
  unit: string;
  qty: number;
  cost: number;
  lowStock: number;
  expiryDate: string | null;
  area?: string;
}

export interface RecipeRow {
  id: string;
  product_id: string;
  item_id: string;
  qty: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface StockMovementRow {
  id: string;
  item_id: string;
  type: string;
  qty: number;
  reason: string;
  ref: string | null;
  user_id: string | null;
  /** Area for this movement (Kitchen, Grill, Bar, Outside / Service, Store). */
  area: string;
  /** Name of the staff member who used or took the item. */
  used_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SaleRow {
  id: string;
  receipt_no: string;
  customer_id: string | null;
  user_id: string;
  order_type: OrderType;
  table_id: string | null;
  subtotal: number;
  discount: number;
  vat: number;
  delivery_fee: number;
  total: number;
  cashback_earned: number;
  cashback_redeemed: number;
  status: SaleStatus;
  note: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SaleWithMeta extends SaleRow {
  cashier_name: string;
  customer_name: string | null;
}

export interface SaleItemRow {
  id: string;
  sale_id: string;
  product_id: string;
  name: string;
  size: string | null;
  qty: number;
  unit_price: number;
  cost: number;
  total: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface SalePaymentRow {
  id: string;
  sale_id: string;
  method: PaymentMethod;
  amount: number;
  reference: string | null;
  updated_at: string;
  deleted_at: string | null;
}

export interface CashbackLedgerRow {
  id: string;
  customer_id: string;
  sale_id: string | null;
  type: CashbackEntryType;
  amount: number;
  balance_after: number;
  reason: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ExpenseRow {
  id: string;
  category: string;
  description: string;
  amount: number;
  method: string;
  date: string;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ExpenseInput {
  id?: string;
  category: string;
  description: string;
  amount: number;
  method: string;
  date: string;
}

export interface KotItem {
  name: string;
  qty: number;
  size?: string;
  section: string;
}

export interface KotRow {
  id: string;
  sale_id: string;
  table_id: string | null;
  table_name: string | null;
  section: string;
  items_json: string;
  status: KotStatus;
  created_at: string;
  updated_at: string;
  ready_at: string | null;
  served_at: string | null;
  /** Name of the staff member who took the sale (added by kot.list for the staff filter). */
  cashier_name?: string | null;
}

export interface HeldOrderRow {
  id: string;
  label: string;
  order_type: OrderType;
  table_id: string | null;
  customer_id: string | null;
  cart_json: string;
  note: string;
  user_id: string;
  created_at: string;
}

export interface HeldOrderInput {
  id?: string;
  label: string;
  orderType: OrderType;
  tableId: string | null;
  customerId: string | null;
  cartJson: string;
  note: string;
}

export interface ShiftRow {
  id: string;
  user_id: string;
  opened_at: string;
  opening_float: number;
  closed_at: string | null;
  counted_cash: number | null;
  expected_cash: number | null;
  note: string | null;
  status: 'open' | 'closed';
}

export type StaffShiftStatus = 'scheduled' | 'cancelled';

/** A work shift assigned to a staff member by an admin or manager. */
export interface StaffShiftRow {
  id: string;
  user_id: string;
  /** Local date key YYYY-MM-DD. */
  shift_date: string;
  /** Local start time HH:MM (24h). */
  start_time: string;
  /** Local end time HH:MM (24h). */
  end_time: string;
  /** Work station for this shift, for example Front counter, Kitchen, Floor. */
  position: string;
  note: string;
  status: StaffShiftStatus;
  assigned_by: string | null;
  assigned_by_name: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface StaffShiftWithMeta extends StaffShiftRow {
  staff_name: string;
  staff_role: Role;
}

/** One clock-in to clock-out period for a staff member. clock_out_at is null while the staff member is on duty. */
export interface ClockRecordRow {
  id: string;
  user_id: string;
  shift_id: string | null;
  clock_in_at: string;
  clock_out_at: string | null;
  clock_in_note: string;
  clock_out_note: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ClockRecordWithMeta extends ClockRecordRow {
  staff_name: string;
  staff_role: Role;
  shift_date: string | null;
  start_time: string | null;
  end_time: string | null;
  position: string;
}

/** The signed-in staff member's own shift and clock data, shown on their dashboard. */
export interface MyAttendance {
  today: string;
  todayShifts: StaffShiftRow[];
  /** All scheduled shifts from today onward. */
  upcoming: StaffShiftRow[];
  current: ClockRecordRow | null;
  todayRecords: ClockRecordRow[];
  /** True when this device is on the same Wi-Fi network as the admin dashboard. Clock in and out needs this. */
  onAdminNetwork: boolean;
  /** Name of the admin dashboard found on this network, or null. */
  adminDeviceName: string | null;
}

/** Same-network status for clock in and out. */
export interface AdminNetworkStatus {
  online: boolean;
  deviceName: string | null;
}

/** Result of assigning a shift to one or many dates at once. */
export interface ShiftAssignResult {
  created: number;
  shifts: StaffShiftRow[];
  /** Dates that were not assigned, with the reason. */
  skipped: Array<{ date: string; reason: string }>;
}

/** Admin / manager / developer view of staff attendance for today and upcoming shifts. */
export interface BusinessAttendance {
  today: string;
  todayShifts: StaffShiftWithMeta[];
  onDuty: ClockRecordWithMeta[];
  todayRecords: ClockRecordWithMeta[];
  nextShifts: StaffShiftWithMeta[];
}

export interface ShiftBoard {
  shifts: StaffShiftWithMeta[];
  records: ClockRecordWithMeta[];
  onDuty: ClockRecordWithMeta[];
  today: string;
  /** Ready-made shift times (Morning, Afternoon, Evening…). */
  presets: ShiftPreset[];
  /** Admin dashboard found on the same Wi-Fi network. */
  adminNetwork: AdminNetworkStatus;
}

export interface AuditRow {
  id: string;
  user_id: string | null;
  user_name: string;
  action: string;
  entity: string;
  entity_id: string | null;
  detail: string;
  created_at: string;
}

export interface SalesSummary {
  total: number;
  orders: number;
  cashbackIssued: number;
  avgTicket: number;
}

export interface DashboardTables {
  available: number;
  occupied: number;
  reserved: number;
}

/** Admin / manager / developer: full business overview. */
export interface BusinessDashboard {
  kind: 'business';
  today: SalesSummary;
  week: Array<{ date: string; total: number }>;
  counts: { staff: number; devices: number; customers: number; lowStock: number; products: number };
  recentSales: SaleWithMeta[];
  lowStockItems: InventoryItemRow[];
  topCustomers: TopCustomer[];
  /** Own clock status and assigned shifts. */
  myAttendance: MyAttendance;
  /** Staff assigned today, on duty now and today's clock in / clock out records. */
  attendance: BusinessAttendance;
}

/** Cashier: only this cashier's own sales, own shift and floor information. */
export interface CashierDashboard {
  kind: 'cashier';
  today: SalesSummary & { cashSales: number; nonCashSales: number };
  week: Array<{ date: string; total: number }>;
  recentSales: SaleWithMeta[];
  shift: ShiftRow | null;
  heldCount: number;
  readyKot: number;
  tables: DashboardTables;
  /** Low-stock items in the areas this role uses (bar / outside). */
  lowStockAlerts: InventoryItemRow[];
  /** Own clock status and assigned shifts. */
  myAttendance: MyAttendance;
}

/** Waiter / kitchen: floor and kitchen state only. No money information. */
export interface StaffDashboard {
  kind: 'staff';
  tables: DashboardTables;
  kot: { pending: number; preparing: number; ready: number };
  /** Low-stock items in the areas this role uses (kitchen areas for kitchen staff). */
  lowStockAlerts: InventoryItemRow[];
  /** Own clock status and assigned shifts. */
  myAttendance: MyAttendance;
}

export type DashboardSummary = BusinessDashboard | CashierDashboard | StaffDashboard;

export interface TopCustomer extends CustomerRow {
  totalSpent: number;
  visits: number;
}

export interface PaymentInput {
  method: PaymentMethod;
  amount: number;
  reference?: string;
}

export interface CheckoutPayload {
  lines: CartLineInput[];
  orderType: OrderType;
  tableId?: string | null;
  customerId?: string | null;
  discountType?: DiscountType;
  discountValue?: number;
  /** PIN of a manager/admin, required when a cashier discount exceeds the cashier limit. */
  discountPin?: string;
  redeem?: number;
  deliveryFee?: number;
  payments: PaymentInput[];
  note?: string;
  heldOrderId?: string | null;
  sendToKitchen?: boolean;
}

export interface CheckoutResult {
  sale: SaleRow;
  items: SaleItemRow[];
  payments: SalePaymentRow[];
  customer: CustomerRow | null;
  kot: KotRow | null;
  /** One ticket per department: Kitchen (Main Kitchen + Grill) and Bar. */
  kots: KotRow[];
  change: number;
  cashbackEarned: number;
  cashbackRedeemed: number;
  discountAuthorizedBy: string | null;
}

export interface SaleDetail {
  sale: SaleWithMeta;
  items: SaleItemRow[];
  payments: SalePaymentRow[];
  customer: CustomerRow | null;
  tableName: string | null;
}

export interface CustomerDetail {
  customer: CustomerRow;
  sales: SaleWithMeta[];
  ledger: CashbackLedgerRow[];
}

export type ReportKind =
  | 'transactions'
  | 'order_items'
  | 'sales_summary'
  | 'best_sellers'
  | 'least_sellers'
  | 'by_payment'
  | 'by_cashier'
  | 'by_category'
  | 'cashback_issued'
  | 'cashback_ledger'
  | 'cashback_liability'
  | 'inventory'
  | 'expenses'
  | 'profit_loss'
  | 'top_customers';

export interface ReportResult {
  title: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  summary: Array<{ label: string; value: string }>;
  /** Optional totals row. One value per column. null = no total for that column. */
  totals?: Array<string | number | null>;
}

export interface StaffInput {
  id?: string;
  name: string;
  username: string;
  role: Role;
  phone: string;
  pin?: string;
  active: boolean;
}

export interface BackupInfo {
  name: string;
  path: string;
  size: number;
  mtime: string;
}

export interface LicensePlan {
  months: number;
  price_ngn: number;
  active?: boolean;
}

export interface PaymentStart {
  tx_ref: string;
  amount: number;
  currency: string;
  link: string;
}

export interface PaymentVerifyResult {
  paid: boolean;
  pending?: boolean;
  status?: import('@magicfinger/core/license').LicenseStatus;
  /** The signed subscription code. It is saved on this device when the payment is verified. */
  code?: string;
  message: string;
}

/** One restaurant subscription in the cloud (developer view). */
export interface SubscriptionRow {
  id: string;
  name: string;
  admin_email: string;
  status: string;
  max_devices: number;
  plan: string | null;
  expires_at: string | null;
  has_license: boolean;
  created_at?: string;
}

/** Developer add / edit subscription input. */
export interface SubscriptionInput {
  id?: string;
  name: string;
  admin_email?: string;
  /** Add or create this many months (30 days per month). */
  months?: number;
  /** Edit: exact expiry date (ISO). */
  expires_at?: string;
  max_devices?: number;
  status?: string;
}

export interface Bootstrap {
  settings: Settings;
  license: import('@magicfinger/core/license').LicenseStatus;
  app: { version: string; platform: string; userData: string; dbPath: string };
}

export interface ShiftCloseResult {
  shift: ShiftRow;
  cashSales: number;
  nonCashSales: number;
  cashExpenses: number;
  expectedCash: number;
  difference: number;
}

export interface ChatMessageRow {
  id: string;
  from_user_id: string | null;
  from_name: string;
  from_role: string;
  body: string;
  device_id: string;
  created_at: string;
  /** Last change time. Used by cloud sync. */
  updated_at: string;
}

/** Another desktop device found on the same Wi-Fi network. */
export interface ChatPeer {
  deviceId: string;
  deviceName: string;
  userName: string;
  role: string;
}

export interface ChatListResult {
  messages: ChatMessageRow[];
  peers: ChatPeer[];
}

/** LAN address shown on the desktop so staff phones on the same Wi-Fi can connect. */
export interface LanMobileInfo {
  port: number;
  addresses: string[];
}
