import { useState } from 'react';
import { Gift, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { can, formatNaira, type CashbackEntryType } from '@magicfinger/core';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { fmtDate, fmtDateTime, initials } from '../lib/format';
import { Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Pill, SearchInput, Select, useAction, useLoad, useToast } from '../components/ui';
import type { CustomerDetail, CustomerRow } from '../../shared/types';

const LEDGER_TONE: Record<CashbackEntryType, '' | 'ok' | 'warn' | 'danger' | 'info'> = {
  earn: 'ok', redeem: 'warn', reversal: 'danger', adjust: 'info', expiry: '',
};

export default function Customers() {
  const { session } = useApp();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [cohort, setCohort] = useState('all');
  const { data, reload } = useLoad(() => api.rpc('customers.list', { query }), [query]);
  const [edit, setEdit] = useState<{ id?: string; name: string; phone: string; birthday: string } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [adjust, setAdjust] = useState<{ amount: string; reason: string }>({ amount: '', reason: '' });
  const [removeId, setRemoveId] = useState<string | null>(null);
  const { busy, run } = useAction();
  const allCustomers: CustomerRow[] = data ?? [];
  const thisMonth = String(new Date().getMonth() + 1).padStart(2, '0');
  const customers = allCustomers.filter((c) => {
    if (cohort === 'wallet') return c.cashback_balance > 0;
    if (cohort === 'birthday') return Boolean(c.birthday && c.birthday.slice(5, 7) === thisMonth);
    return true;
  });
  // Cashier can register a new customer. Edit and delete are for the administrator and managers only.
  const canCreate = can(session.role, 'customers.create');
  const canEdit = can(session.role, 'customers.edit');
  const canDelete = can(session.role, 'customers.delete');
  const canAdjust = can(session.role, 'cashback.adjust');

  const openDetail = async (id: string) => {
    setDetailId(id);
    setAdjust({ amount: '', reason: '' });
    try { setDetail(await api.rpc('customers.get', { id })); } catch (e) { toast(e instanceof Error ? e.message : 'Could not load customer.', 'error'); }
  };

  const refreshDetail = async () => {
    if (!detailId) return;
    try { setDetail(await api.rpc('customers.get', { id: detailId })); } catch { /* ignore */ }
    void reload();
  };

  const save = async () => {
    if (!edit) return;
    if (!edit.name.trim()) return toast('Enter the customer name.', 'error');
    if (edit.phone.trim().length < 7) return toast('Enter a valid phone number.', 'error');
    const res = await run(
      () => api.rpc('customers.save', { id: edit.id, name: edit.name.trim(), phone: edit.phone.trim(), birthday: edit.birthday || null }),
      edit.id ? 'Customer updated.' : 'Customer registered.',
    );
    if (res) { setEdit(null); void reload(); }
  };

  const saveAdjust = async () => {
    if (!detail) return;
    const amount = Number(adjust.amount);
    if (!Number.isFinite(amount) || amount === 0) return toast('Enter a non-zero amount.', 'error');
    if (!adjust.reason.trim()) return toast('Enter a reason for the adjustment.', 'error');
    const res = await run(() => api.rpc('customers.adjustCashback', { id: detail.customer.id, amount, reason: adjust.reason.trim() }), 'Cashback wallet adjusted.');
    if (res) { setAdjust({ amount: '', reason: '' }); await refreshDetail(); }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Customers & Cashback"
        subtitle={`${customers.length} registered customer${customers.length === 1 ? '' : 's'} · every eligible sale earns ${5}% cashback to the wallet`}
        actions={<>
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, phone or ID…" />
          <Select value={cohort} onChange={(e) => setCohort(e.target.value)} style={{ width: 190 }} aria-label="Filter customers">
            <option value="all">All customers</option>
            <option value="wallet">Has cashback wallet</option>
            <option value="birthday">Birthday this month</option>
          </Select>
          {canCreate && <Button variant="success" onClick={() => setEdit({ name: '', phone: '', birthday: '' })}><Plus size={15} /> New customer</Button>}
        </>}
      />

      {!canEdit && !canDelete && (
        <div className="banner info"><Wallet size={15} /> Customer records are read-only for your role. You can register a new customer at the till, but you cannot edit or delete customer information.</div>
      )}

      <div className="card" style={{ padding: 10 }}>
        {customers.length === 0 ? (
          <EmptyState title="No customers found" hint="Register a customer at the till or with the New customer button." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Customer</th><th>Phone</th><th>Birthday</th><th className="num">Cashback wallet</th><th className="num">Loyalty pts</th><th></th></tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => void openDetail(c.id)}>
                    <td>
                      <div className="row">
                        <div className="avatar sm" style={{ background: 'linear-gradient(135deg,#17a38a,#34d399)' }}>{initials(c.name)}</div>
                        <div><div className="strong">{c.name}</div><div className="muted small mono">{c.code}</div></div>
                      </div>
                    </td>
                    <td>{c.phone}</td>
                    <td className="muted">{c.birthday ? fmtDate(c.birthday) : '—'}</td>
                    <td className="num"><b style={{ color: 'var(--green-ink)' }}>{formatNaira(c.cashback_balance)}</b></td>
                    <td className="num muted">{c.loyalty_points}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        {canEdit && <Button size="sm" variant="edit" title="Edit" onClick={() => setEdit({ id: c.id, name: c.name, phone: c.phone, birthday: c.birthday ?? '' })}><Pencil size={14} /></Button>}
                        {canDelete && <Button size="sm" variant="danger" title="Delete" onClick={() => setRemoveId(c.id)}><Trash2 size={14} /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / edit */}
      <Modal
        open={Boolean(edit)}
        onClose={() => setEdit(null)}
        title={edit?.id ? 'Edit customer' : 'Register customer'}
        subtitle="The customer gets a unique ID and a 5% cashback wallet."
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant={edit?.id ? 'edit' : 'success'} loading={busy} onClick={() => void save()}>Save customer</Button></>}
      >
        {edit && (
          <div className="form-stack">
            <Field label="Full name"><Input autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Ada Obi" /></Field>
            <div className="form-row">
              <Field label="Phone number"><Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="0803 000 0000" /></Field>
              <Field label="Birthday (optional)"><Input type="date" value={edit.birthday} onChange={(e) => setEdit({ ...edit, birthday: e.target.value })} /></Field>
            </div>
          </div>
        )}
      </Modal>

      {/* Detail */}
      <Modal open={Boolean(detail)} onClose={() => { setDetail(null); setDetailId(null); }} title={detail?.customer.name ?? 'Customer'} subtitle={detail ? `${detail.customer.code} · ${detail.customer.phone}` : ''} wide>
        {detail && (
          <div className="stack">
            <div className="grid-3">
              <div className="glass-thin" style={{ padding: '12px 14px' }}>
                <div className="small muted row" style={{ gap: 5 }}><Wallet size={13} /> Cashback wallet</div>
                <div style={{ fontSize: 23, fontWeight: 780, color: 'var(--green-ink)' }}>{formatNaira(detail.customer.cashback_balance)}</div>
              </div>
              <div className="glass-thin" style={{ padding: '12px 14px' }}>
                <div className="small muted">Total spent</div>
                <div style={{ fontSize: 23, fontWeight: 780 }}>{formatNaira(detail.sales.filter((s) => s.status === 'completed').reduce((a, s) => a + s.total, 0))}</div>
              </div>
              <div className="glass-thin" style={{ padding: '12px 14px' }}>
                <div className="small muted">Visits</div>
                <div style={{ fontSize: 23, fontWeight: 780 }}>{detail.sales.filter((s) => s.status === 'completed').length}</div>
              </div>
            </div>

            {canAdjust && (
              <div className="glass-thin" style={{ padding: 14 }}>
                <div className="card-title" style={{ marginBottom: 8 }}><Gift size={15} /> Adjust wallet (admin / manager)</div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <Input type="number" placeholder="Amount (+ credit / - debit)" value={adjust.amount} onChange={(e) => setAdjust({ ...adjust, amount: e.target.value })} style={{ width: 190 }} />
                  <Input placeholder="Reason (required, goes to the ledger)" value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })} style={{ flex: 1, minWidth: 200 }} />
                  <Button variant="edit" loading={busy} onClick={() => void saveAdjust()}>Apply</Button>
                </div>
              </div>
            )}

            <div>
              <div className="card-title" style={{ marginBottom: 6 }}>Purchase history</div>
              {detail.sales.length === 0 ? <EmptyState title="No purchases yet" /> : (
                <div className="table-wrap" style={{ maxHeight: 190, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead><tr><th>Receipt</th><th>Date</th><th>Status</th><th className="num">Total</th><th className="num">Cashback</th></tr></thead>
                    <tbody>
                      {detail.sales.map((s) => (
                        <tr key={s.id}>
                          <td className="mono">{s.receipt_no}</td>
                          <td>{fmtDateTime(s.created_at)}</td>
                          <td><Pill tone={s.status === 'completed' ? 'ok' : 'danger'}>{s.status}</Pill></td>
                          <td className="num">{formatNaira(s.total)}</td>
                          <td className="num" style={{ color: 'var(--green-ink)' }}>+{formatNaira(s.cashback_earned)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <div className="card-title" style={{ marginBottom: 6 }}>Cashback ledger</div>
              {detail.ledger.length === 0 ? <EmptyState title="No cashback activity yet" /> : (
                <div className="table-wrap" style={{ maxHeight: 200, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead><tr><th>Date</th><th>Type</th><th className="num">Amount</th><th className="num">Balance</th><th>Reason</th></tr></thead>
                    <tbody>
                      {detail.ledger.map((l) => (
                        <tr key={l.id}>
                          <td className="muted">{fmtDateTime(l.created_at)}</td>
                          <td><Pill tone={LEDGER_TONE[l.type]}>{l.type}</Pill></td>
                          <td className="num" style={{ color: l.amount < 0 ? 'var(--danger-ink)' : 'var(--green-ink)', fontWeight: 700 }}>{l.amount > 0 ? '+' : ''}{formatNaira(l.amount)}</td>
                          <td className="num">{formatNaira(l.balance_after)}</td>
                          <td className="muted small">{l.reason ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removeId)}
        title="Delete customer"
        message="Delete this customer record? Past sales stay in reports, but the customer can no longer earn or redeem cashback."
        confirmLabel="Delete"
        danger
        busy={busy}
        onClose={() => setRemoveId(null)}
        onConfirm={async () => {
          const res = await run(() => api.rpc('customers.delete', { id: removeId! }), 'Customer deleted.');
          if (res !== undefined) { setRemoveId(null); void reload(); }
        }}
      />
    </div>
  );
}
