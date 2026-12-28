import { useState } from 'react';
import { Armchair, ArrowRightLeft, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { can } from '@magicfinger/core';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Pill, SearchInput, Select, useAction, useLoad, useToast } from '../components/ui';
import type { HeldOrderRow, TableRow } from '../../shared/types';

const STATUS_LABEL: Record<TableRow['status'], string> = { available: 'Available', occupied: 'Occupied', reserved: 'Reserved' };

export default function Tables() {
  const { session } = useApp();
  const canManage = can(session.role, 'tables.manage');
  const canSell = can(session.role, 'pos.sell');
  const toast = useToast();
  const { data, reload } = useLoad(() => api.rpc('tables.list'), []);
  // Held orders need the sales right. Other roles see the table status only.
  const heldRes = useLoad<HeldOrderRow[]>(() => (canSell ? api.rpc('held.list') : Promise.resolve([])), [canSell]);
  const [edit, setEdit] = useState<{ id?: string; name: string; seats: number; status: TableRow['status'] } | null>(null);
  const [transferFrom, setTransferFrom] = useState<TableRow | null>(null);
  const [transferTo, setTransferTo] = useState('');
  const [removeId, setRemoveId] = useState<string | null>(null);
  const { busy, run } = useAction();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const allTables = data ?? [];
  const tables = allTables.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    const q = query.trim().toLowerCase();
    return !q || t.name.toLowerCase().includes(q);
  });
  const held: HeldOrderRow[] = heldRes.data ?? [];

  const heldFor = (tableId: string) => held.filter((h) => h.table_id === tableId);

  const save = async () => {
    if (!edit) return;
    if (!edit.name.trim()) return toast('Enter a table name.', 'error');
    const res = await run(() => api.rpc('tables.save', { id: edit.id, name: edit.name.trim(), seats: edit.seats, status: edit.status }), 'Table saved.');
    if (res) { setEdit(null); void reload(); }
  };

  const changeStatus = async (t: TableRow, status: TableRow['status']) => {
    const res = await run(() => api.rpc('tables.setStatus', { id: t.id, status }));
    if (res) void reload();
  };

  const doTransfer = async () => {
    if (!transferFrom || !transferTo) return;
    try {
      await run(() => api.rpc('tables.transfer', { fromId: transferFrom.id, toId: transferTo }), 'Order moved to the new table.');
      setTransferFrom(null); setTransferTo('');
      void reload(); void heldRes.reload();
    } catch { /* toast from run */ }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Tables"
        subtitle={`${tables.filter((t) => t.status === 'available').length} available · ${tables.filter((t) => t.status === 'occupied').length} occupied · ${tables.filter((t) => t.status === 'reserved').length} reserved`}
        actions={canManage ? <Button variant="success" onClick={() => setEdit({ name: `Table ${allTables.length + 1}`, seats: 4, status: 'available' })}><Plus size={15} /> Add table</Button> : undefined}
      />

      {!canManage && (
        <div className="banner info"><Armchair size={15} /> The tables are read-only for your role. Only the administrator or a manager can add, edit, move or free tables.</div>
      )}

      <div className="card row wrap" style={{ gap: 8, alignItems: 'center' }}>
        <SearchInput value={query} onChange={setQuery} placeholder="Search tables by name…" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: 170 }} aria-label="Filter tables by status">
          <option value="all">All tables</option>
          <option value="available">Available</option>
          <option value="occupied">Occupied</option>
          <option value="reserved">Reserved</option>
        </Select>
        <span className="pill info">{tables.length} of {allTables.length}</span>
      </div>

      {tables.length === 0 ? (
        <div className="card"><EmptyState title="No tables found" hint="Create a table or change the search and filter." /></div>
      ) : (
        <div className="table-grid">
          {tables.map((t) => {
            const holds = heldFor(t.id);
            return (
              <div key={t.id} className={`table-card ${t.status}`}>
                <div className="row between">
                  <div className="t-name">{t.name}</div>
                  <Pill tone={t.status === 'available' ? 'ok' : t.status === 'occupied' ? 'warn' : 'info'}>{STATUS_LABEL[t.status]}</Pill>
                </div>
                <div className="t-seats row" style={{ gap: 5 }}><Users size={13} /> {t.seats} seats</div>
                {holds.length > 0 && <div className="small muted">{holds.length} held order{holds.length > 1 ? 's' : ''}: {holds[0].label}</div>}
                {canManage && (
                  <div className="t-state row wrap" style={{ gap: 5 }}>
                    {t.status === 'occupied' && <Button size="sm" onClick={() => { setTransferFrom(t); setTransferTo(''); }}><ArrowRightLeft size={13} /> Transfer</Button>}
                    {t.status === 'occupied' && <Button size="sm" variant="ghost" onClick={() => void changeStatus(t, 'available')}>Free</Button>}
                    {t.status === 'available' && <Button size="sm" variant="ghost" onClick={() => void changeStatus(t, 'reserved')}>Reserve</Button>}
                    {t.status === 'reserved' && <Button size="sm" variant="ghost" onClick={() => void changeStatus(t, 'available')}>Unreserve</Button>}
                    <Button size="sm" variant="edit" title="Edit table" onClick={() => setEdit({ id: t.id, name: t.name, seats: t.seats, status: t.status })}><Pencil size={13} /></Button>
                    <Button size="sm" variant="danger" title="Delete table" onClick={() => setRemoveId(t.id)}><Trash2 size={13} /></Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="card row" style={{ gap: 10 }}>
        <Armchair size={18} style={{ color: 'var(--accent)' }} />
        <div className="small muted">
          Dine-in orders are started from the Point of Sale. A table becomes <b>occupied</b> when you hold an order on it, and returns to <b>available</b> when the sale is paid.
        </div>
      </div>

      <Modal
        open={Boolean(edit)}
        onClose={() => setEdit(null)}
        title={edit?.id ? 'Edit table' : 'Add table'}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant={edit?.id ? 'edit' : 'success'} loading={busy} onClick={() => void save()}>Save table</Button></>}
      >
        {edit && (
          <div className="form-stack">
            <Field label="Table name"><Input autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Table 9 or VIP 1" /></Field>
            <div className="form-row">
              <Field label="Seats"><Input type="number" min={1} max={50} value={edit.seats} onChange={(e) => setEdit({ ...edit, seats: Number(e.target.value) || 1 })} /></Field>
              <Field label="Status">
                <Select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as TableRow['status'] })}>
                  <option value="available">Available</option>
                  <option value="occupied">Occupied</option>
                  <option value="reserved">Reserved</option>
                </Select>
              </Field>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(transferFrom)}
        onClose={() => setTransferFrom(null)}
        title="Transfer order to another table"
        subtitle={transferFrom ? `From ${transferFrom.name} (held orders and occupancy will move)` : ''}
        footer={<><Button variant="ghost" onClick={() => setTransferFrom(null)}>Cancel</Button><Button variant="primary" disabled={!transferTo} loading={busy} onClick={() => void doTransfer()}>Transfer</Button></>}
      >
        <Field label="Destination table">
          <Select value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
            <option value="">Choose a table…</option>
            {tables.filter((t) => t.id !== transferFrom?.id && t.status !== 'occupied').map((t) => (
              <option key={t.id} value={t.id}>{t.name} · {t.seats} seats · {STATUS_LABEL[t.status]}</option>
            ))}
          </Select>
        </Field>
      </Modal>

      <ConfirmDialog
        open={Boolean(removeId)}
        title="Delete table"
        message="Delete this table? Tables with active held orders cannot be deleted."
        confirmLabel="Delete"
        danger
        busy={busy}
        onClose={() => setRemoveId(null)}
        onConfirm={async () => {
          const res = await run(() => api.rpc('tables.delete', { id: removeId! }), 'Table deleted.');
          if (res !== undefined) { setRemoveId(null); void reload(); }
        }}
      />
      {!session ? null : null}
    </div>
  );
}
