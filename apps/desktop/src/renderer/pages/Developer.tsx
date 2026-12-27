import { useEffect, useState } from 'react';
import { Banknote, Cloud, RefreshCw, Save, SquareTerminal, ShieldCheck } from 'lucide-react';
import { formatNaira, PLAN_MONTHS } from '@magicfinger/core';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { fmtDateTime, timeAgo } from '../lib/format';
import { Button, Card, EmptyState, Field, Input, PageHeader, Pill, Textarea, useAction, useLoad, useToast } from '../components/ui';
import type { SyncStatus } from '../../shared/types';

export default function Developer() {
  const toast = useToast();
  const { busy, run } = useAction();
  const syncRes = useLoad<SyncStatus>(() => api.rpc('sync.status'), []);
  const sync = syncRes.data;

  const [sql, setSql] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [pricePlans, setPricePlans] = useState<Array<{ months: number; price_ngn: string }>>(
    PLAN_MONTHS.map((m) => ({ months: m, price_ngn: '' })),
  );
  const [priceNote, setPriceNote] = useState<string | null>(null);
  const [priceBusy, setPriceBusy] = useState(false);

  const testSync = async () => {
    const res = await run(() => api.rpc('sync.test'));
    if (res) toast(res.message, res.ok ? 'ok' : 'error');
  };

  const syncNow = async () => {
    const res = await run(() => api.rpc('sync.now'));
    if (res) {
      if (res.state === 'ok') toast('Sync finished.', 'ok');
      else toast(res.last_error || `Sync state: ${res.state}`, res.state === 'offline' ? 'info' : 'error');
      void syncRes.reload();
    }
  };

  const loadPlans = async () => {
    try {
      const list = await api.rpc('license.plans');
      const byMonths = new Map<number, number>();
      for (const p of list) byMonths.set(Number(p.months), Number(p.price_ngn));
      setPricePlans(PLAN_MONTHS.map((m) => ({ months: m, price_ngn: byMonths.has(m) ? String(byMonths.get(m)) : '' })));
      setPriceNote(null);
    } catch (e) {
      setPriceNote(e instanceof Error ? e.message : 'Could not load prices from the cloud.');
    }
  };

  useEffect(() => { void loadPlans(); }, []);

  const savePlans = async () => {
    const clean = pricePlans.map((p) => ({ months: p.months, price_ngn: Number(p.price_ngn) }));
    if (clean.some((p) => !Number.isFinite(p.price_ngn) || p.price_ngn <= 0)) return toast('Enter a price greater than zero for every plan.', 'error');
    setPriceBusy(true);
    try {
      const saved = await api.rpc('license.savePlans', { plans: clean });
      const byMonths = new Map<number, number>();
      for (const p of saved) byMonths.set(Number(p.months), Number(p.price_ngn));
      setPricePlans(PLAN_MONTHS.map((m) => ({ months: m, price_ngn: byMonths.has(m) ? String(byMonths.get(m)) : '' })));
      setPriceNote(null);
      toast('Subscription prices saved. New payments use these amounts.', 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save prices.', 'error');
    } finally {
      setPriceBusy(false);
    }
  };

  const runSql = async () => {
    if (!sql.trim()) return toast('Enter a SQL statement.', 'error');
    try {
      const res = await api.rpc('dev.sql', { sql });
      setResult(JSON.stringify(res, null, 2));
      toast('Statement ran.', 'ok');
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'Statement failed.');
      toast(e instanceof Error ? e.message : 'Statement failed.', 'error');
    }
  };

  return (
    <div className="stack">
      <PageHeader title="Developer" subtitle="Owner-only tools. Developer actions do not show up in the audit log." />

      <div className="banner info">
        <ShieldCheck size={15} /> Signed in as the developer account. You can override every page, every role and every lock.
      </div>

      <div className="grid-2">
        <Card>
          <div className="card-head"><div><div className="card-title"><Cloud size={17} /> Online sync (Supabase)</div><div className="card-sub">The cloud connection is set in the app .env file, not in this page.</div></div></div>
          <div className="stack" style={{ gap: 10 }}>
            <div className="muted small">
              In <span className="mono">apps/desktop/.env</span> set <span className="mono">MF_SUPABASE_URL</span>, <span className="mono">MF_SUPABASE_ANON_KEY</span> and <span className="mono">MF_TENANT_ID</span>, then restart the desktop app.
              In <span className="mono">apps/mobile/.env</span> set <span className="mono">EXPO_PUBLIC_SUPABASE_URL</span>, <span className="mono">EXPO_PUBLIC_SUPABASE_ANON_KEY</span> and <span className="mono">EXPO_PUBLIC_TENANT_ID</span> with the same project and tenant, then restart the mobile app.
            </div>
            <div className="row wrap">
              <Button onClick={() => void testSync()}><RefreshCw size={15} /> Test connection</Button>
              <Button variant="ghost" onClick={() => void syncNow()}><Cloud size={15} /> Sync now</Button>
            </div>
          </div>
        </Card>

        <Card>
          <div className="card-head"><div><div className="card-title">Sync status</div><div className="card-sub">Current device and queue</div></div></div>
          {sync ? (
            <div className="stack" style={{ gap: 8 }}>
              <div className="summary-line"><span>State</span><Pill tone={sync.state === 'ok' ? 'ok' : sync.state === 'error' ? 'danger' : sync.state === 'disabled' ? '' : 'warn'}>{sync.state}</Pill></div>
              <div className="summary-line"><span>Configured</span><span>{sync.configured ? 'Yes' : 'No'}</span></div>
              <div className="summary-line"><span>Online</span><span>{sync.online ? 'Yes' : 'No'}</span></div>
              <div className="summary-line"><span>Queued changes</span><span>{sync.pending}</span></div>
              <div className="summary-line"><span>Last push</span><span>{sync.last_push_at ? `${timeAgo(sync.last_push_at)} (${fmtDateTime(sync.last_push_at)})` : 'never'}</span></div>
              <div className="summary-line"><span>Last pull</span><span>{sync.last_pull_at ? timeAgo(sync.last_pull_at) : 'never'}</span></div>
              <div className="summary-line"><span>Device ID</span><span className="mono small">{sync.device_id.slice(0, 8)}</span></div>
              <div className="summary-line"><span>Tenant</span><span className="mono small">{sync.tenant_id || '—'}</span></div>
              {sync.last_error && <div className="banner warn">{sync.last_error}</div>}
              <div className="muted small">Setup steps are in docs/SYNC-AND-LICENSING.md.</div>
            </div>
          ) : <EmptyState title="Loading sync status…" />}
        </Card>
      </div>

      <Card>
        <div className="card-head">
          <div>
            <div className="card-title"><Banknote size={17} /> License &amp; subscription pricing</div>
            <div className="card-sub">Amounts in Naira (₦) for each renewal period. Every Flutterwave payment is checked against these prices before the license is extended.</div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => void loadPlans()}><RefreshCw size={14} /> Reload from cloud</Button>
        </div>
        {priceNote && <div className="banner info" style={{ marginBottom: 10 }}>Cloud price list not reachable: {priceNote}</div>}
        <div className="form-stack">
          <div className="grid-2">
            {pricePlans.map((p, i) => (
              <Field key={p.months} label={`${p.months} ${p.months === 1 ? 'month' : 'months'} price (₦)`} hint={p.price_ngn && Number(p.price_ngn) > 0 ? `Shown to admin as ${formatNaira(Number(p.price_ngn))}` : 'Enter the price in Naira'}>
                <Input type="number" min={0} step="100" value={p.price_ngn} onChange={(e) => setPricePlans((list) => list.map((x, idx) => idx === i ? { ...x, price_ngn: e.target.value } : x))} placeholder="e.g. 15000" />
              </Field>
            ))}
          </div>
          <div className="row wrap">
            <Button variant="edit" loading={priceBusy} onClick={() => void savePlans()}><Save size={15} /> Save prices</Button>
          </div>
          <div className="muted small">Prices live in the cloud (table license_plans). To change them from here, set the same secret in both places: <span className="mono">MF_DEV_KEY</span> in the app .env file and <span className="mono">LICENSE_DEV_KEY</span> in Supabase secrets. The payment service reads the price from the cloud, never from the desktop.</div>
        </div>
      </Card>

      <Card>
        <div className="card-head">
          <div><div className="card-title"><SquareTerminal size={17} /> Override data (SQL console)</div><div className="card-sub">Read or change any table directly. Use with care. These actions are hidden from the audit log.</div></div>
        </div>
        <div className="form-stack">
          <Textarea value={sql} onChange={(e) => setSql(e.target.value)} placeholder="SELECT id, name, role FROM users;   or   UPDATE settings SET value = '&quot;My Restaurant&quot;' WHERE key = 'restaurant_name';" style={{ minHeight: 120, fontFamily: 'Consolas, monospace', fontSize: 12.5 }} spellCheck={false} />
          <div className="row">
            <Button variant="primary" loading={busy} onClick={() => void runSql()}><SquareTerminal size={15} /> Run statement</Button>
            <Button variant="ghost" onClick={() => { setSql(''); setResult(null); }}>Clear</Button>
          </div>
          {result && (
            <pre className="glass-thin" style={{ margin: 0, padding: '12px 14px', maxHeight: 280, overflow: 'auto', fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{result}</pre>
          )}
        </div>
      </Card>
    </div>
  );
}
