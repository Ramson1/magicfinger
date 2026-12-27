// Supabase Edge Function: license-checkout
// Deploy:  supabase functions deploy license-checkout
// Secrets: FLUTTERWAVE_SECRET_KEY, optional FLUTTERWAVE_REDIRECT_URL
//
// Body:    { tenant_id: string, months: 1|3|6|12 }
// Returns: { tx_ref, amount, currency: 'NGN', link }
//
// The amount comes from public.magicfinger_license_plans (set by the developer). The desktop never
// sends the amount. A pending payment row is saved before the Flutterwave link is returned,
// so renew-license can verify the exact amount, currency, tenant and reference later.

import { CORS, json, adminClient, ALLOWED_MONTHS } from '../_shared/license.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const tenantId = String(body.tenant_id ?? '').trim();
    const months = Number(body.months ?? 0);
    if (!tenantId) return json({ error: 'tenant_id is required.' }, 400);
    if (!ALLOWED_MONTHS.includes(months)) return json({ error: 'months must be 1, 3, 6 or 12.' }, 400);

    const secret = Deno.env.get('FLUTTERWAVE_SECRET_KEY');
    if (!secret) return json({ error: 'Server is missing FLUTTERWAVE_SECRET_KEY.' }, 500);

    const admin = adminClient();

    const { data: tenant, error: tErr } = await admin.from('magicfinger_tenants').select('id, name, admin_email, status').eq('id', tenantId).maybeSingle();
    if (tErr) throw tErr;
    if (!tenant) return json({ error: 'Unknown tenant. Check the tenant id.' }, 404);
    if (tenant.status !== 'active') return json({ error: `Tenant is ${tenant.status}.` }, 403);

    const { data: plan, error: plErr } = await admin.from('magicfinger_license_plans').select('months, price_ngn, active').eq('months', months).maybeSingle();
    if (plErr) throw plErr;
    if (!plan || plan.active === false || !(Number(plan.price_ngn) > 0)) {
      return json({ error: 'This subscription price is not set. Ask the developer to set the price.' }, 400);
    }
    const amount = Number(plan.price_ngn);

    const txRef = `MF-${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();

    const { data: payment, error: insErr } = await admin
      .from('magicfinger_license_payments')
      .insert({
        tenant_id: tenantId,
        months,
        payment_ref: txRef,
        tx_ref: txRef,
        provider: 'flutterwave',
        amount,
        currency: 'NGN',
        status: 'pending',
        updated_at: nowIso,
      })
      .select('id')
      .single();
    if (insErr) throw insErr;

    const payload: Record<string, unknown> = {
      tx_ref: txRef,
      amount,
      currency: 'NGN',
      customer: {
        email: tenant.admin_email || 'billing@magicfinger.app',
        name: tenant.name || 'Magic Finger Restaurant',
      },
      customizations: {
        title: 'Magic Finger Restaurant',
        description: `License renewal · ${months} month${months === 1 ? '' : 's'}`,
      },
      meta: { tenant_id: tenantId, months, tx_ref: txRef },
    };
    const redirectUrl = Deno.env.get('FLUTTERWAVE_REDIRECT_URL');
    if (redirectUrl) payload.redirect_url = redirectUrl;

    const flwRes = await fetch('https://api.flutterwave.com/v3/payments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const flwBody = (await flwRes.json().catch(() => ({}))) as { status?: string; message?: string; data?: { link?: string } };
    if (!flwRes.ok || flwBody.status !== 'success' || !flwBody.data?.link) {
      await admin.from('magicfinger_license_payments').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', payment.id);
      return json({ error: flwBody.message || 'Flutterwave could not start the payment.' }, 502);
    }

    return json({ tx_ref: txRef, amount, currency: 'NGN', link: flwBody.data.link });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Could not start the payment.' }, 500);
  }
});
