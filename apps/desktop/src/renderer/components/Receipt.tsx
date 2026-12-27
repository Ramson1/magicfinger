import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { formatNaira, ORDER_TYPE_LABELS, PAYMENT_LABELS, type Settings } from '@magicfinger/core';
import { Button, Modal } from './ui';
import logo from '../assets/logo.png';
import type { SaleDetail } from '../../shared/types';

export function ReceiptPaper({ detail, settings }: { detail: SaleDetail; settings: Settings }) {
  const { sale, items, payments, customer, tableName } = detail;
  const paid = payments.reduce((a, p) => a + p.amount, 0);
  const change = Math.max(0, Math.round((paid - sale.total) * 100) / 100);
  return (
    <div className="receipt-paper">
      <div className="center">
        <img src={logo} alt="" style={{ width: 76, height: 54, objectFit: 'contain', margin: '0 auto' }} />
        <h3>{settings.restaurant_name.toUpperCase()}</h3>
        <div>{settings.restaurant_address}</div>
        <div>{settings.restaurant_phone}</div>
      </div>
      <div className="dash" />
      <div className="rline"><span>Receipt</span><b>{sale.receipt_no}</b></div>
      <div className="rline"><span>Date</span><span>{new Date(sale.created_at).toLocaleString()}</span></div>
      <div className="rline"><span>Cashier</span><span>{sale.cashier_name}</span></div>
      <div className="rline"><span>Order</span><span>{ORDER_TYPE_LABELS[sale.order_type]}{tableName ? ` · ${tableName}` : ''}</span></div>
      {customer && <div className="rline"><span>Customer</span><span>{customer.name} ({customer.code})</span></div>}
      {sale.status !== 'completed' && <div className="center" style={{ marginTop: 6, fontWeight: 800 }}>*** {sale.status.toUpperCase()} ***</div>}
      <div className="dash" />
      {items.map((it) => (
        <div key={it.id} style={{ marginBottom: 4 }}>
          <div className="rline"><span>{it.name}{it.size ? ` (${it.size})` : ''}</span><span>{formatNaira(it.total)}</span></div>
          <div style={{ color: '#7a6a5e' }}>&nbsp;&nbsp;{it.qty} × {formatNaira(it.unit_price)}</div>
        </div>
      ))}
      <div className="dash" />
      <div className="rline"><span>Subtotal</span><span>{formatNaira(sale.subtotal)}</span></div>
      {sale.discount > 0 && <div className="rline"><span>Discount</span><span>-{formatNaira(sale.discount)}</span></div>}
      <div className="rline"><span>VAT {settings.prices_include_vat ? '(included)' : `(${settings.vat_rate}%)`}</span><span>{formatNaira(sale.vat)}</span></div>
      {sale.delivery_fee > 0 && <div className="rline"><span>Delivery</span><span>{formatNaira(sale.delivery_fee)}</span></div>}
      {sale.cashback_redeemed > 0 && <div className="rline"><span>Cashback redeemed</span><span>-{formatNaira(sale.cashback_redeemed)}</span></div>}
      <div className="rline total"><span>TOTAL</span><span>{formatNaira(sale.total)}</span></div>
      <div className="dash" />
      {payments.map((p) => (
        <div className="rline" key={p.id}><span>{PAYMENT_LABELS[p.method] ?? p.method}</span><span>{formatNaira(p.amount)}</span></div>
      ))}
      {change > 0 && <div className="rline"><span>Change</span><span>{formatNaira(change)}</span></div>}
      {payments.some((p) => p.method === 'transfer') && (settings.shop_bank_name || settings.shop_bank_account_number) && (
        <div style={{ marginTop: 4 }}>
          <div style={{ fontWeight: 700 }}>Paid by bank transfer to:</div>
          {settings.shop_bank_name && <div>{settings.shop_bank_name}</div>}
          {settings.shop_bank_account_name && <div>{settings.shop_bank_account_name}</div>}
          {settings.shop_bank_account_number && <div>{settings.shop_bank_account_number}</div>}
        </div>
      )}
      {customer && (
        <div className="cb">
          <div className="rline"><span>Cashback earned ({settings.cashback_rate}%)</span><b>+{formatNaira(sale.cashback_earned)}</b></div>
          {sale.cashback_redeemed > 0 && <div className="rline"><span>Cashback used</span><span>-{formatNaira(sale.cashback_redeemed)}</span></div>}
          <div className="rline"><span>Cashback balance</span><b>{formatNaira(customer.cashback_balance)}</b></div>
          <div className="center" style={{ marginTop: 4, fontSize: 10.5 }}>Customer ID: {customer.code} · {customer.phone}</div>
        </div>
      )}
      <div className="dash" />
      <div className="center">{sale.note ? `${sale.note.replace(/\[.*?\]/g, '').trim()}` : ''}</div>
      <div className="center" style={{ marginTop: 4 }}>{settings.receipt_footer}</div>
      <div className="center" style={{ marginTop: 8, fontSize: 10, color: '#8a7a6f' }}>Powered by Magic Finger Restaurant OS</div>
    </div>
  );
}

export function ReceiptModal({ detail, settings, open, onClose }: { detail: SaleDetail | null; settings: Settings; open: boolean; onClose: () => void }) {
  const [printing, setPrinting] = useState(false);
  if (!detail) return null;
  const doPrint = () => {
    setPrinting(true);
    setTimeout(() => {
      window.print();
      setPrinting(false);
    }, 120);
  };
  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Receipt"
        subtitle={`${detail.sale.receipt_no} · ${detail.sale.status}`}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>Close</Button>
            <Button variant="primary" onClick={doPrint}><Printer size={15} /> Print receipt</Button>
          </>
        }
      >
        <ReceiptPaper detail={detail} settings={settings} />
      </Modal>
      {printing && createPortal(<div className="print-area"><ReceiptPaper detail={detail} settings={settings} /></div>, document.body)}
    </>
  );
}
