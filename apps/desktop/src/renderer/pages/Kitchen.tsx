import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChefHat, Clock, Flame, Printer, X } from 'lucide-react';
import { can, type KotStatus } from '@magicfinger/core';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { ageMinutes, fmtTime } from '../lib/format';
import { Button, EmptyState, Input, PageHeader, Pill, PinDialog, SearchInput, Select, useLoad, useToast } from '../components/ui';
import type { KotItem, KotRow } from '../../shared/types';

const COLUMNS: Array<{ status: KotStatus; label: string; tone: '' | 'ok' | 'warn' | 'info' }> = [
  { status: 'pending', label: 'Pending', tone: 'warn' },
  { status: 'preparing', label: 'Preparing', tone: 'info' },
  { status: 'ready', label: 'Ready to serve', tone: 'ok' },
  { status: 'served', label: 'Served', tone: '' },
];

function itemsOf(kot: KotRow): KotItem[] {
  try { return JSON.parse(kot.items_json) as KotItem[]; } catch { return []; }
}

/** Local calendar day (YYYY-MM-DD) of a ticket time. */
function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function Kitchen({ department = 'kitchen' }: { department?: 'kitchen' | 'bar' }) {
  const { session } = useApp();
  const toast = useToast();
  const isBarPage = department === 'bar';
  const { data, reload } = useLoad(() => api.rpc('kot.list'), []);
  const [, setTick] = useState(0);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [printTicket, setPrintTicket] = useState<KotRow | null>(null);
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [staff, setStaff] = useState('all');
  const [status, setStatus] = useState<'all' | KotStatus>('all');
  const canManage = can(session.role, 'kot.manage');
  const allList = data ?? [];
  // One sale makes one ticket per department. Bar tickets have section 'Bar'.
  const list = allList.filter((k) => {
    const bar = k.section.split('+').map((x) => x.trim()).includes('Bar');
    return isBarPage ? bar : !bar;
  });

  useEffect(() => {
    // New tickets from the cashier and status changes from other devices arrive at once.
    const off = api.onEvent((name) => {
      if (name === 'kot:changed' || name === 'data:changed') { void reload(); setTick((x) => x + 1); }
    });
    const t = setInterval(() => { void reload(); setTick((x) => x + 1); }, 20_000);
    return () => { off(); clearInterval(t); };
  }, [reload]);

  const staffOptions = useMemo(
    () => [...new Set(list.map((k) => k.cashier_name ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [list],
  );

  // Search and filter: text, date range, staff member and status.
  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((k) => {
      if (status !== 'all' && k.status !== status) return false;
      if (staff !== 'all' && (k.cashier_name ?? '') !== staff) return false;
      if (from || to) {
        const day = localDay(k.created_at);
        if (from && day < from) return false;
        if (to && day > to) return false;
      }
      if (q) {
        const hay = [
          k.table_name ?? '', k.section, k.cashier_name ?? '', k.id.slice(0, 8),
          ...itemsOf(k).map((it) => it.name),
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [list, query, from, to, staff, status]);

  const hasFilter = Boolean(query.trim() || from || to || staff !== 'all' || status !== 'all');
  const clearFilters = () => { setQuery(''); setFrom(''); setTo(''); setStaff('all'); setStatus('all'); };

  const setStatusOf = async (id: string, next: KotStatus) => {
    try { await api.rpc('kot.setStatus', { id, status: next }); void reload(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Could not update ticket.', 'error'); }
  };

  const doPrint = (kot: KotRow) => {
    setPrintTicket(kot);
    setTimeout(() => { window.print(); setPrintTicket(null); }, 150);
  };

  return (
    <div className="stack">
      <PageHeader
        title={isBarPage ? 'Bar Orders' : 'Kitchen Orders'}
        subtitle={`${list.filter((k) => k.status === 'pending' || k.status === 'preparing').length} ticket(s) in the ${isBarPage ? 'bar' : 'kitchen'} now. ${isBarPage ? 'Drinks from each sale appear here with the table that needs them.' : 'Food from each sale appears here with the table that needs it.'}`}
        actions={<Button variant="ghost" onClick={() => void reload()}>Refresh</Button>}
      />
      {!canManage && <div className="banner info">You can view tickets. Kitchen staff, managers and the admin can change ticket status.</div>}

      {/* Search + filters */}
      <div className="card" style={{ padding: '12px 14px' }}>
        <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <SearchInput value={query} onChange={setQuery} placeholder="Search table, item, ticket or staff…" />
          </div>
          <div className="field" style={{ width: 150 }}>
            <label>Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value as 'all' | KotStatus)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              {COLUMNS.map((c) => <option key={c.status} value={c.status}>{c.label}</option>)}
            </Select>
          </div>
          <div className="field" style={{ width: 160 }}>
            <label>Staff (cashier)</label>
            <Select value={staff} onChange={(e) => setStaff(e.target.value)} aria-label="Filter by staff">
              <option value="all">All staff</option>
              {staffOptions.map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </div>
          <div className="field" style={{ width: 145 }}>
            <label>From date</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          </div>
          <div className="field" style={{ width: 145 }}>
            <label>To date</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          </div>
          {hasFilter && <Button size="sm" variant="ghost" onClick={clearFilters}>Clear filters</Button>}
          <span className="pill info">{filteredList.length} of {list.length}</span>
        </div>
      </div>

      <div className="kot-grid">
        {COLUMNS.map((col) => {
          const tickets = filteredList.filter((k) => k.status === col.status);
          const shown = col.status === 'served' ? tickets.slice(-8).reverse() : tickets;
          return (
            <div key={col.status} className="kot-col glass">
              <div className="kot-col-head">
                <span className="row" style={{ gap: 6 }}>{col.status === 'pending' && <Clock size={14} />}{col.status === 'preparing' && <Flame size={14} />}{col.status === 'ready' && <ChefHat size={14} />}{col.label}</span>
                <Pill tone={col.tone}>{tickets.length}</Pill>
              </div>
              <div className="kot-col-body">
                {shown.length === 0 && <div className="empty" style={{ padding: '18px 6px' }}>{hasFilter ? 'No matching tickets' : 'No tickets'}</div>}
                {shown.map((kot) => {
                  const age = ageMinutes(kot.created_at);
                  const items = itemsOf(kot);
                  return (
                    <div key={kot.id} className={`kot-ticket ${kot.status === 'ready' ? 'ready' : ''}`}>
                      <div className="k-head">
                        <div>
                          <div className="k-table">{kot.table_name ?? 'Takeaway / Delivery'}</div>
                          <div className="k-time">{fmtTime(kot.created_at)} · {age} min ago</div>
                        </div>
                        <Pill tone={age >= 15 && col.status !== 'served' ? 'danger' : ''}>{kot.section}</Pill>
                      </div>
                      <ul>
                        {items.map((it, i) => (
                          <li key={i}><b>{it.qty}×</b> {it.name}{it.size ? ` (${it.size})` : ''}</li>
                        ))}
                      </ul>
                      <div className="k-meta">{kot.table_name ? 'Dine-in' : 'Off-premise'} · #{kot.id.slice(0, 5).toUpperCase()}{kot.cashier_name ? ` · ${kot.cashier_name}` : ''}</div>
                      <div className="row" style={{ gap: 5 }}>
                        {col.status === 'pending' && canManage && <Button size="sm" variant="primary" onClick={() => void setStatusOf(kot.id, 'preparing')}><Flame size={13} /> Start</Button>}
                        {col.status === 'preparing' && canManage && <Button size="sm" variant="mint" onClick={() => void setStatusOf(kot.id, 'ready')}><Check size={13} /> Ready</Button>}
                        {col.status === 'ready' && canManage && <Button size="sm" variant="primary" onClick={() => void setStatusOf(kot.id, 'served')}><Check size={13} /> Served</Button>}
                        <Button size="sm" variant="ghost" title="Print kitchen ticket" onClick={() => doPrint(kot)}><Printer size={13} /></Button>
                        {(col.status === 'pending' || col.status === 'preparing') && canManage && (
                          <Button size="sm" variant="danger" title="Cancel with manager PIN" onClick={() => setCancelId(kot.id)}><X size={13} /></Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {list.length === 0 && (
        <div className="card"><EmptyState title={isBarPage ? 'No bar tickets yet' : 'No kitchen tickets yet'} hint={`Tickets appear here automatically when a sale with ${isBarPage ? 'drinks' : 'food items'} is completed.`} /></div>
      )}
      {list.length > 0 && filteredList.length === 0 && (
        <div className="card"><EmptyState title="No tickets match your search" hint="Change the search text or clear the filters." /></div>
      )}

      <PinDialog
        open={Boolean(cancelId)}
        title={isBarPage ? 'Cancel bar ticket' : 'Cancel kitchen ticket'}
        onClose={() => setCancelId(null)}
        onSubmit={async (pin) => {
          try {
            await api.rpc('kot.cancel', { id: cancelId!, pin });
            setCancelId(null);
            toast('Ticket cancelled.', 'ok');
            void reload();
          } catch (e) { toast(e instanceof Error ? e.message : 'Cancel failed.', 'error'); }
        }}
      />

      {printTicket && createPortal(
        <div className="print-area">
          <div className="receipt-paper" style={{ maxWidth: 320, margin: '0 auto' }}>
            <h3>{isBarPage ? 'BAR ORDER' : 'KITCHEN ORDER'}</h3>
            <div className="center">{printTicket.table_name ?? 'Takeaway / Delivery'} · {printTicket.section}</div>
            <div className="center">{fmtTime(printTicket.created_at)} · #{printTicket.id.slice(0, 5).toUpperCase()}</div>
            <div className="dash" />
            {itemsOf(printTicket).map((it, i) => (
              <div key={i} className="rline" style={{ fontSize: 15, fontWeight: 700 }}><span>{it.qty}× {it.name}</span><span>{it.size ?? ''}</span></div>
            ))}
            <div className="dash" />
            <div className="center">Magic Finger Restaurant</div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
