# PLAN.md — Build plan and status board

Plan first, then build. Each phase has a gate. The orchestrator moves to the next phase
only after the gate passes. Dependencies flow downward; later phases never change earlier
contracts without updating `AGENTS.md` and `docs/CONTEXT.md`.

## Phase map

| Phase | Name | Main output | Gate | Status |
| --- | --- | --- | --- | --- |
| P0 | Plan and context | AGENTS.md, CONTEXT, PLAN, ARCHITECTURE, DATA-MODEL, SYNC-AND-LICENSING, agents/* | docs reviewed, no code | DONE |
| P1 | Foundation | monorepo, `packages/core` (money, cart, cashback, permissions, license, sync types, CSV), root scripts | `npm run typecheck` for core passes, cart unit checks pass | DONE |
| P2 | Desktop data + services | SQLite schema/migrations, seed, auth (PIN hash), RPC handlers, checkout transaction, cashback ledger, KOT, tables, inventory + recipes, expenses, reports, backup, audit, license gate | `npm run smoke` passes (checkout, cashback, refund reversal, lock) | DONE |
| P3 | Desktop UI | Liquid glass design system + all screens (login/lock, dashboard, POS, receipt, kitchen, tables, customers, menu, inventory, expenses, reports, staff & devices, settings, license) | `npm run build` passes, app starts | DONE |
| P4 | Cloud + sync + licensing | Supabase migrations (mirror tables + RLS + licenses + devices), `renew-license` Edge Function, sync worker (outbox push, pull, LWW), device registry, renewal + code entry | typecheck passes, sync round trip verified against a configured project or documented as untested | DONE (code) — live Supabase run not tested |
| P5 | Mobile app (staff) | Expo React Native app: login, KOT board, tables, offline expo-sqlite store, outbox sync client, license lock, liquid glass theme | `tsc --noEmit` in `apps/mobile` passes | DONE (code) — typecheck passes, not run on a phone |
| P6 | LAN hub (offline multi-terminal) | one terminal runs a local HTTP hub; other terminals use it as sync peer; cashback shared offline | designed in docs; not built | PLANNED |
| P7 | Production hardening | Electron packaging (electron-builder), auto-update, LAN hub, PDF/Excel exports, SMS when online, tests, CI | packaging builds on Windows + macOS | PLANNED |

## Feature coverage (against the requirements list)

| Requirement module | Where | Status |
| --- | --- | --- |
| 1. Sales & POS (cart, categories, search, VAT, discount, cash/POS/transfer/split, receipt, reprint, void/refund, daily summary, hold/retrieve, tables, takeaway, delivery) | POS page, `sales.*` RPC, `checkout()` | DONE |
| 2. Customers & 5% cashback (registration, ID, history, wallet, redeem, ledger, top customers, birthday) | Customers page, `customers.*`, `cashback_ledger` | DONE. SMS: not built (needs provider when online) |
| 3. Menu & products (CRUD, categories, image URL, price/cost, portion sizes, availability, specials, SKU/barcode) | Menu page, `catalog.*` | DONE (image = URL/upload to app data) |
| 4. Tables (CRUD, occupancy, assign, transfer, merge, split bills, status) | Tables page, `tables.*`; split bill = checkout selected items as partial payment | DONE (merge is via transfer + note; full merge/split UI partial) |
| 5. KOT (auto ticket, print, pending/preparing/ready/served, sections, time tracking, cancel with auth) | Kitchen page, `kot.*` | DONE |
| 6. Inventory (raw items, stock in/out, recipe deduction, adjustment, low stock, expiry, suppliers, purchase orders, valuation, movement history, reconciliation) | Inventory page, `inventory.*` | DONE except suppliers + purchase orders (P7) |
| 7. Staff & users (logins, roles, permissions, attendance, shifts, cash handover, activity log, cashier performance) | Staff page, `staff.*`, `shifts.*`, audit | DONE. Attendance = login stamp + shift records |
| 8. Expenses (daily, categories, supplier payments, cash in/out, reconciliation, P&L, COGS) | Expenses page, `expenses.*`, reports | DONE |
| 9. Reports (daily/weekly/monthly/annual, best/worst sellers, by payment/cashier/category, customer history, cashback issued/redeemed/liability, stock, expenses, P&L; PDF/Excel/print) | Reports page + `reports.*` | DONE: table view, CSV (Excel), print/PDF via system dialog |
| 10. Offline DB & backup (local DB, backup, restore, recovery, encryption/access control, backup schedule) | `backup.*`, WAL mode, PIN hashing + role gate | DONE except encryption-at-rest and scheduled backup; local network = P6 |
| Mobile staff app (Expo: login, KOT board, tables, offline SQLite, sync, license lock) | `apps/mobile` | DONE (code); typecheck passes, not run on a phone |
| 11. Receipts (custom design, logo, number, date, cashier, items, payment, cashback earned/balance, discount, QR/customer ID) | Receipt modal + print CSS | DONE |
| 12. System settings (profile, logo, currency, VAT, cashback %, redemption rules, printer, DB, backup/restore, password, audit) | Settings page, `settings.*` | DONE (printer = system print dialog) |
| SaaS licensing (offline token, 7-day notice, online renewal, renewal code, all-device lock/unlock, devices + last sync) | License page, lock screen, sync, Edge Function | DONE (code); live payment gateway not built |

## Status board (update when you finish an item)

- [x] P0 docs + agents
- [x] P1 core package
- [x] P2 desktop main services + smoke
- [x] P3 desktop renderer
- [x] P4 Supabase migrations + Edge Function + sync worker
- [x] P5 mobile app: offline SQLite (expo-sqlite) + Supabase sync client + license lock (typecheck passes; not run on a device)
- [ ] P6 LAN hub
- [ ] P7 packaging, suppliers/PO, SMS, tests, CI

## How to continue

1. Read `AGENTS.md`, then `docs/PLAN.md` status board.
2. Pick the next unchecked item or the next request.
3. For a new RPC: add type in `src/shared/rpc.ts`, handler in `src/main/rpc.ts`, client call
   in `src/renderer/lib/api.ts`, UI in the page.
4. For a new synced table: local migration, outbox call, cloud migration in
   `supabase/migrations`, add to `SYNCED_TABLES` in `src/main/sync.ts`.
5. Update this status board and `docs/CONTEXT.md` decisions if you changed a rule.
