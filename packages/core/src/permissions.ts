import type { Role } from './types.ts';

export type Permission =
  | 'pos.sell'
  | 'pos.discount'
  | 'pos.void'
  | 'pos.refund'
  | 'pos.redeem'
  | 'customers.view'
  | 'customers.create'
  | 'customers.edit'
  | 'customers.delete'
  | 'menu.view'
  | 'menu.manage'
  | 'tables.manage'
  | 'kot.view'
  | 'kot.manage'
  | 'inventory.view'
  | 'inventory.use'
  | 'inventory.manage'
  | 'expenses.manage'
  | 'reports.view'
  | 'staff.manage'
  | 'devices.view'
  | 'settings.manage'
  | 'license.manage'
  | 'backup.manage'
  | 'sync.manage'
  | 'cashback.adjust'
  | 'shift.manage'
  | 'shifts.clock'
  | 'shifts.view'
  | 'shifts.assign'
  | 'chat.use';

const ALL: Permission[] = [
  'pos.sell', 'pos.discount', 'pos.void', 'pos.refund', 'pos.redeem',
  'customers.view', 'customers.create', 'customers.edit', 'customers.delete',
  'menu.view', 'menu.manage', 'tables.manage', 'kot.view', 'kot.manage',
  'inventory.view', 'inventory.use', 'inventory.manage', 'expenses.manage', 'reports.view',
  'staff.manage', 'devices.view', 'settings.manage', 'license.manage',
  'backup.manage', 'sync.manage', 'cashback.adjust', 'shift.manage', 'shifts.clock', 'shifts.view', 'shifts.assign', 'chat.use',
];

/**
 * The administrator and the manager are the same person. Both roles get the same rights:
 * staff, devices, license, settings, tables, menu, inventory, customers, reports and backup.
 * Sync is a developer tool, so only the developer role has sync.manage.
 */
const OWNER_PERMS: Permission[] = ALL.filter((p) => p !== 'sync.manage');

const MATRIX: Record<Role, Permission[]> = {
  dev: ALL,
  admin: OWNER_PERMS,
  manager: OWNER_PERMS,
  cashier: [
    'pos.sell', 'pos.redeem', 'customers.view', 'customers.create',
    'kot.view', 'shift.manage', 'shifts.clock', 'shifts.view', 'inventory.view', 'inventory.use', 'chat.use',
  ],
  // Every role sees its own shifts and attendance on the Staff Shifts screen.
  // Assigning and editing shifts still needs shifts.assign (admin, manager, developer).
  waiter: ['customers.view', 'kot.view', 'shifts.clock', 'shifts.view', 'inventory.view', 'inventory.use', 'chat.use'],
  kitchen: ['kot.view', 'kot.manage', 'shifts.clock', 'shifts.view', 'inventory.view', 'inventory.use', 'chat.use'],
};

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role]?.includes(permission) ?? false;
}

export function permissionsFor(role: Role): Permission[] {
  return MATRIX[role] ?? [];
}

/** Roles a user may be created with. Only admin creates staff. The developer role is never assignable. */
export const ASSIGNABLE_ROLES: Role[] = ['admin', 'manager', 'cashier', 'waiter', 'kitchen'];
