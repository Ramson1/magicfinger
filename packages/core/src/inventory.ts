import type { Role } from './types.ts';

/** Where an item is stored or used: kitchen, grill, bar, outside service or store room. */
export const INVENTORY_AREAS = ['Kitchen', 'Grill', 'Bar', 'Outside / Service', 'Store'] as const;
export type InventoryArea = (typeof INVENTORY_AREAS)[number];

/** Common units shown as suggestions in the unit field. Any other unit is still allowed. */
export const INVENTORY_UNITS = [
  'kg', 'g', 'litre', 'ml', 'pcs', 'pack', 'bottle', 'crate', 'bag', 'carton', 'tin', 'sachet',
] as const;

/** Accept a known area name in any letter case; otherwise return the fallback area. */
export function normalizeArea(value: string | null | undefined, fallback = 'Kitchen'): string {
  const v = (value ?? '').trim();
  if (!v) return fallback;
  const hit = INVENTORY_AREAS.find((a) => a.toLowerCase() === v.toLowerCase());
  return hit ?? fallback;
}

/** Areas a role may take items from. Kitchen staff use kitchen areas; floor staff use outside/bar. */
export function areasForRole(role: Role | string): string[] {
  if (role === 'kitchen') return ['Kitchen', 'Grill', 'Bar'];
  if (role === 'waiter' || role === 'cashier') return ['Outside / Service', 'Bar'];
  return [...INVENTORY_AREAS];
}

/** Staff roles that are alerted when an item in their area is low. */
export function roleUsesArea(role: Role | string, area: string): boolean {
  if (role === 'admin' || role === 'manager' || role === 'dev') return true;
  return areasForRole(role).includes(normalizeArea(area));
}

export type StockStatus = 'out' | 'low' | 'ok';

/** Low-stock state for an item: out (zero), low (at or below level) or ok. */
export function stockStatus(qty: number, lowStock: number): StockStatus {
  if (qty <= 0) return 'out';
  if (qty <= lowStock) return 'low';
  return 'ok';
}

export function normalizeUnit(value: string | null | undefined, fallback = 'pcs'): string {
  return (value ?? '').trim() || fallback;
}
