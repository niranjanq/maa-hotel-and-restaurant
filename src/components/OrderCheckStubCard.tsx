import { Check, User } from 'lucide-react';
import { useState } from 'react';
import {
  canTransitionStatus,
  getNextPrimaryStatus,
  ORDER_PIPELINE_STAGES,
  type OrderStatus,
  type QrOrderWithItems,
} from '@/lib/qr-types';

const CANCEL_PRESETS = [
  'Kitchen closing for the night',
  'Item sold out',
  'Table duplicate',
] as const;

export interface OrderCheckStubCardProps {
  order: QrOrderWithItems;
  mode: 'manager' | 'customer';
  isPulsing?: boolean | undefined;
  confirmingTarget?: 'PAID' | 'CANCELLED' | null | undefined;
  onAdvanceStatus?: ((orderId: string, nextStatus: OrderStatus) => void) | undefined;
  onRequestConfirm?: ((orderId: string, target: 'PAID' | 'CANCELLED') => void) | undefined;
  onCancelOrder?: ((orderId: string, reason?: string) => void) | undefined;
}

function formatWholeInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

function formatElapsedMinutes(iso: string | null | undefined): string {
  if (!iso) return '0m';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '0m';
  const mins = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  return `${mins}m`;
}

function getStatusPillMeta(status: OrderStatus): { label: string; className: string } {
  switch (status) {
    case 'NEW':
      return { label: 'ORDERED', className: 'stub-pill-ordered' };
    case 'RECEIVED':
      return { label: 'RECEIVED', className: 'stub-pill-received' };
    case 'PREPARING':
      return { label: 'PREPARING', className: 'stub-pill-preparing' };
    case 'SERVED':
      return { label: 'SERVED', className: 'stub-pill-served' };
    case 'PAID':
      return { label: '✓ PAID', className: 'stub-pill-paid' };
    case 'CANCELLED':
      return { label: 'CANCELLED', className: 'stub-pill-cancelled' };
  }
}

function GoldFlourishSvg() {
  return (
    <svg width="64" height="16" viewBox="0 0 64 16" fill="none" aria-hidden="true" className="stub-flourish-svg">
      <path
        d="M32 8C27 8 24 2.5 18 2.5C13.5 2.5 11.5 6 14.5 8.5C17 10.5 21 8.5 20 6C19.2 4 16 4.2 14.5 6C12 9 7 11.5 2 8"
        stroke="#B3925C"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M32 8C37 8 40 2.5 46 2.5C50.5 2.5 52.5 6 49.5 8.5C47 10.5 43 8.5 44 6C44.8 4 48 4.2 49.5 6C52 9 57 11.5 62 8"
        stroke="#B3925C"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <circle cx="32" cy="8" r="1.6" fill="#B3925C" />
    </svg>
  );
}

function PaidCoastalStampSvg() {
  return (
    <svg
      width="106"
      height="54"
      viewBox="0 0 106 54"
      fill="none"
      className="stub-paid-stamp"
      aria-label="Paid at MAA Hotel"
    >
      <ellipse
        cx="53"
        cy="27"
        rx="49"
        ry="23"
        stroke="rgba(5, 107, 86, 0.55)"
        strokeWidth="1.6"
      />
      <ellipse
        cx="53"
        cy="27"
        rx="45"
        ry="19.5"
        stroke="rgba(5, 107, 86, 0.35)"
        strokeWidth="1"
      />
      <text
        x="53"
        y="17.5"
        textAnchor="middle"
        fill="rgba(5, 107, 86, 0.8)"
        fontSize="7.5"
        fontWeight="700"
        letterSpacing="1.8"
      >
        PAID
      </text>
      <text
        x="53"
        y="29.5"
        textAnchor="middle"
        fill="rgba(5, 107, 86, 0.88)"
        fontSize="8.5"
        fontWeight="800"
        letterSpacing="1.2"
      >
        • MAA HOTEL •
      </text>
      <text
        x="53"
        y="40"
        textAnchor="middle"
        fill="rgba(5, 107, 86, 0.72)"
        fontSize="6.5"
        fontWeight="700"
        letterSpacing="1.4"
      >
        THANK YOU
      </text>
    </svg>
  );
}

const STAGE_LABELS: Record<Exclude<OrderStatus, 'CANCELLED'>, string> = {
  NEW: 'Ordered',
  RECEIVED: 'Received',
  PREPARING: 'Preparing',
  SERVED: 'Served',
  PAID: 'Paid',
};

export function OrderCheckStubCard({
  order,
  mode,
  isPulsing = false,
  confirmingTarget = null,
  onAdvanceStatus,
  onRequestConfirm,
  onCancelOrder,
}: OrderCheckStubCardProps) {
  const paddedTable = String(order.table_number_snapshot).padStart(2, '0');
  const timeFormatted = new Date(order.created_at).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
  const paidTimeFormatted = order.paid_at
    ? new Date(order.paid_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : timeFormatted;
  const pill = getStatusPillMeta(order.status);
  const emailTrimmed = order.customer_email?.trim() || '';
  const hasEmail = emailTrimmed.length > 0 && emailTrimmed !== '—';
  const isCancelled = order.status === 'CANCELLED';
  const isPaid = order.status === 'PAID';
  const [cancelReason, setCancelReason] = useState('');
  const currentIdx = ORDER_PIPELINE_STAGES.indexOf(order.status);
  const progressPct = isPaid
    ? 100
    : currentIdx <= 0
      ? 0
      : (currentIdx / (ORDER_PIPELINE_STAGES.length - 1)) * 100;

  const nextStage = getNextPrimaryStatus(order.status);
  const nextLabels: Record<OrderStatus, string> = {
    NEW: 'Ordered',
    RECEIVED: 'Receive Order →',
    PREPARING: 'Start Preparing →',
    SERVED: 'Mark Served →',
    PAID: 'Mark Paid ✓',
    CANCELLED: 'Cancel',
  };

  const customerLiveMessage =
    order.status === 'NEW'
      ? 'Waiting for manager to receive your order...'
      : order.status === 'RECEIVED'
        ? 'Order received — sending to kitchen...'
        : order.status === 'PREPARING'
          ? 'Chef is preparing your dishes...'
          : order.status === 'SERVED'
            ? `Served at Table ${paddedTable} — enjoy your meal!`
            : '';

  return (
    <article
      className={`maa-check-stub-card ${isPulsing ? 'pulse-new' : ''}`}
      aria-label={`Order ${order.order_code} for Table ${paddedTable}`}
    >
      {/* Upper Stub: Header & Guest Meta */}
      <div className="stub-header-row">
        <div className="stub-table-cluster">
          <h3 className="stub-table-title">Table {paddedTable}</h3>
          <div className="stub-order-meta">
            <span className="stub-order-code">{order.order_code}</span>
            <span className="stub-order-time">{timeFormatted}</span>
          </div>
        </div>
        <span className={`stub-status-pill ${pill.className}`}>{pill.label}</span>
      </div>

      <div className="stub-guest-row">
        <User size={13} strokeWidth={1.9} />
        <span>
          Guest: {order.customer_name}
          {hasEmail ? ` (${emailTrimmed})` : ''}
        </span>
      </div>

      {/* Ornamental Gold Flourish Separator */}
      <div className="stub-flourish-row" aria-hidden="true">
        <span className="stub-flourish-line" />
        <GoldFlourishSvg />
        <span className="stub-flourish-line" />
      </div>

      {/* Itemized Check Rows */}
      <div className="stub-items-list">
        {order.items.map(item => (
          <div key={item.id} className="stub-item-row">
            <span className="stub-item-qty">{item.quantity}×</span>
            <span className="stub-item-name">{item.item_name_snapshot}</span>
            <span className="stub-item-leader" aria-hidden="true" />
            <span className="stub-item-price">{formatWholeInr(item.line_total)}</span>
          </div>
        ))}
      </div>

      <div className="stub-total-row">
        <span className="stub-total-label">Total</span>
        <span className="stub-total-leader" aria-hidden="true" />
        <span className="stub-total-price">{formatWholeInr(order.total_amount)}</span>
      </div>

      {/* Die-Cut Perforated Divider with Semicircular Side Notches */}
      <div className="maa-stub-divider" aria-hidden="true" />

      {/* Lower Stub: 5-Node Coastal Timeline */}
      {isCancelled ? (
        <div className="maa-recessed p-3.5 rounded-2xl border border-[#b84a39]/25 space-y-1.5" role="status">
          <div className="flex items-center justify-between gap-2">
            <span className="stub-pill-cancelled px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider">
              Order Cancelled
            </span>
            <span className="text-xs text-[#64756F] tabular-nums">
              {new Date(order.cancelled_at ?? order.updated_at).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#384A44] leading-relaxed">
            {order.cancellation_reason?.trim() ||
              'Cancelled by the restaurant. Please ask your server for assistance.'}
          </p>
        </div>
      ) : (
        <div className="stub-timeline" aria-label="Order progress">
          <div className="stub-timeline-rail" aria-hidden="true">
            <div className="stub-timeline-rail-fill" style={{ width: `${progressPct}%` }} />
          </div>
          {ORDER_PIPELINE_STAGES.map((stage, idx) => {
            const completed = isPaid || idx < currentIdx;
            const active = !isPaid && idx === currentIdx;
            const label = STAGE_LABELS[stage as Exclude<OrderStatus, 'CANCELLED'>];
            return (
              <div
                key={stage}
                className={`stub-node ${completed ? 'completed' : active ? 'active' : 'pending'}`}
              >
                <span className="stub-node-circle" aria-hidden="true">
                  {completed ? <Check size={12} strokeWidth={2.7} /> : active ? <span className="stub-node-dot" /> : null}
                </span>
                <span className="stub-node-label">{label}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Area (Zero Print Buttons) */}
      {mode === 'manager' && !isCancelled && (
        isPaid ? (
          <div className="stub-footer-row stub-footer-paid">
            <PaidCoastalStampSvg />
            <span className="stub-settled-meta">Settled · {paidTimeFormatted}</span>
          </div>
        ) : (
          <div className="stub-footer-row">
            {nextStage && (
              <button
                type="button"
                className="stub-primary-cta"
                onClick={() => {
                  const needsConfirm = nextStage === 'PAID';
                  if (needsConfirm && confirmingTarget !== 'PAID') {
                    onRequestConfirm?.(order.id, 'PAID');
                    return;
                  }
                  onAdvanceStatus?.(order.id, nextStage);
                }}
              >
                {nextStage === 'PAID' && confirmingTarget === 'PAID'
                  ? 'Confirm Paid?'
                  : nextLabels[nextStage]}
              </button>
            )}

            {canTransitionStatus(order.status, 'CANCELLED') ? (
              <button
                type="button"
                className="stub-cancel-pill"
                onClick={() => {
                  if (confirmingTarget !== 'CANCELLED') {
                    onRequestConfirm?.(order.id, 'CANCELLED');
                    return;
                  }
                  onCancelOrder?.(order.id, cancelReason.trim() || undefined);
                  setCancelReason('');
                }}
              >
                {confirmingTarget === 'CANCELLED' ? 'Confirm Cancel?' : 'Cancel'}
              </button>
            ) : order.status === 'PREPARING' ? (
              <span className="stub-elapsed-pill">
                Kitchen · {formatElapsedMinutes(order.preparing_at ?? order.updated_at)}
              </span>
            ) : order.status === 'SERVED' ? (
              <span className="stub-elapsed-pill">
                Dining · {formatElapsedMinutes(order.served_at ?? order.updated_at)}
              </span>
            ) : null}
          </div>
        )
      )}

      {mode === 'manager' && !isCancelled && confirmingTarget === 'CANCELLED' && (
        <div className="maa-recessed mt-3 p-3 rounded-2xl space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D6640]">
            Select or enter cancellation reason (shown to guest):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {CANCEL_PRESETS.map(preset => (
              <button
                key={preset}
                type="button"
                onClick={() => setCancelReason(preset)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                  cancelReason === preset
                    ? 'bg-[#056B56] text-white border-[#056B56]'
                    : 'bg-white/80 text-[#10231C] border-[#B3925C]/30 hover:bg-white'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            type="text"
            maxLength={240}
            value={cancelReason}
            onChange={e => setCancelReason(e.target.value)}
            placeholder="Optional custom note..."
            className="w-full rounded-xl border border-[#d9d0c0] bg-white px-3 py-1.5 text-xs text-[#10231C]"
          />
        </div>
      )}

      {mode === 'customer' && !isCancelled && (
        isPaid ? (
          <div className="stub-footer-row stub-footer-paid">
            <PaidCoastalStampSvg />
            <span className="stub-settled-meta">Settled · {paidTimeFormatted}</span>
          </div>
        ) : (
          <p className="stub-customer-live-msg">{customerLiveMessage}</p>
        )
      )}
    </article>
  );
}
