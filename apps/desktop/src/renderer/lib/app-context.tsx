import { createContext, useContext } from 'react';
import type { Role, Settings } from '@magicfinger/core';
import type { LicenseStatus } from '@magicfinger/core/license';
import type { SessionUser } from '../../shared/types';

export type PageKey =
  | 'dashboard' | 'pos' | 'kitchen' | 'bar' | 'tables' | 'customers' | 'menu'
  | 'inventory' | 'expenses' | 'reports' | 'shifts' | 'chat' | 'staff' | 'settings' | 'license' | 'developer'
  | 'sales';

export interface AppContextValue {
  session: SessionUser;
  settings: Settings;
  license: LicenseStatus;
  page: PageKey;
  navigate: (page: PageKey) => void;
  refreshSettings: () => Promise<void>;
  refreshLicense: () => Promise<void>;
  logout: () => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside the app shell.');
  return ctx;
}

export const ROLE_AVATAR: Record<Role, string> = {
  dev: 'linear-gradient(135deg,#334155,#64748b)',
  admin: 'linear-gradient(135deg,#7c3aed,#a855f7)',
  manager: 'linear-gradient(135deg,#0ea5e9,#22d3ee)',
  cashier: 'linear-gradient(135deg,#f4a732,#ffc15a)',
  waiter: 'linear-gradient(135deg,#17a38a,#34d399)',
  kitchen: 'linear-gradient(135deg,#f43f5e,#fb923c)',
};
