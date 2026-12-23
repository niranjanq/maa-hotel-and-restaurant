import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client';
import { Check, ChefHat, Clock, Plus, Sparkles, Utensils, X, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/restaurant';
import { ORDER_PIPELINE_STAGES, type OrderStatus, type QrOrderWithItems } from '@/lib/qr-types';

export interface TrackedOrderRef {
  orderId: string;
  orderCode: string;
  trackingToken: string;
  createdAt: number;
}

const STAGE_LABELS: Record<Exclude<OrderStatus, 'CANCELLED'>, { title: string; subtitle: string }> = {
  NEW: {
    title: 'Ordered',
    subtitle: 'Waiting for manager to receive...',
  },
  RECEIVED: {
    title: 'Received',
    subtitle: 'Manager received your order & is sending it to the kitchen',
  },
  PREPARING: {
    title: 'Preparing',
    subtitle: 'Your food is being cooked',
  },
  SERVED: {
    title: 'Served',
    subtitle: 'Served at your table — enjoy your meal!',
  },
  PAID: {
    title: 'Paid',
    subtitle: 'Thank you for dining at Maa Hotel & Restaurant!',
  },
};

function formatElapsed(sinceIso: string | null | undefined, nowMs: number): string {
  if (!sinceIso) return '0:00';
  const start = new Date(sinceIso).getTime();
  if (Number.isNaN(start)) return '0:00';
  const diffSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function SingleOrderTrackerCard({
  tracked,
  onOrderMore,
  onDismiss,
}: {
  tracked: TrackedOrderRef;
  onOrderMore: () => void;
  onDismiss: (orderId: string) => void;
}) {
  const [order, setOrder] = useState<QrOrderWithItems | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevStatusRef = useRef<OrderStatus | null>(null);

  useEffect(() => {
    if (order?.status !== 'PREPARING') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [order?.status]);

  useEffect(() => {
    let cancelled = false;
    let client: ReturnType<typeof createRealtimeClient> | null = null;
    let subscription: { unsubscribe: () => void } | null = null;
    let sse: EventSource | null = null;

    const applyUpdate = (nextOrder: QrOrderWithItems) => {
      if (cancelled) return;
      if (prevStatusRef.current && prevStatusRef.current !== nextOrder.status) {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([80, 40, 80]);
        }
      }
      prevStatusRef.current = nextOrder.status;
      setOrder(nextOrder);
    };

    const startSse = () => {
      if (cancelled || sse) return;
      sse = new EventSource(
        `/api/orders/stream?orderId=${encodeURIComponent(tracked.orderId)}&token=${encodeURIComponent(tracked.trackingToken)}`,
      );
      sse.addEventListener('order.updated', evt => {
        const updated = JSON.parse((evt as MessageEvent).data) as QrOrderWithItems;
        applyUpdate(updated);
      });
    };

    async function init() {
      try {
        const statusRes = await fetch(
          `/api/orders/${encodeURIComponent(tracked.orderId)}/status?token=${encodeURIComponent(tracked.trackingToken)}`,
        );
        if (!statusRes.ok) {
          if (statusRes.status === 404 || statusRes.status === 401) {
            onDismiss(tracked.orderId);
          }
          return;
        }
        const statusData = (await statusRes.json()) as { order: QrOrderWithItems };
        applyUpdate(statusData.order);

        const rtRes = await fetch(
          `/api/orders/${encodeURIComponent(tracked.orderId)}/realtime?token=${encodeURIComponent(tracked.trackingToken)}`,
        );
        if (!rtRes.ok) {
          startSse();
          return;
        }
        const rtPayload = (await rtRes.json()) as {
          url: string | null;
          sealedQuery: SealedLiveQuery<Record<string, unknown>> | null;
        };
        if (cancelled) return;
        if (!rtPayload.url || !rtPayload.sealedQuery) {
          startSse();
          return;
        }

        client = createRealtimeClient({ url: rtPayload.url });
        const sub = client.subscribe(rtPayload.sealedQuery);
        subscription = sub;

        sub.onStateChange(st => {
          if (cancelled) return;
          if (st.status === 'error' || st.status === 'closed') {
            startSse();
          }
        });

        sub.onChange(snap => {
          if (cancelled) return;
          const row = snap.data?.[0];
          if (!row) return;
          const nextStatus = String(row['status']) as OrderStatus;
          setOrder(prev => {
            if (!prev) return prev;
            const merged: QrOrderWithItems = {
              ...prev,
              status: nextStatus,
              received_at: row['received_at'] ? String(row['received_at']) : prev.received_at,
              preparing_at: row['preparing_at'] ? String(row['preparing_at']) : prev.preparing_at,
              served_at: row['served_at'] ? String(row['served_at']) : prev.served_at,
              paid_at: row['paid_at'] ? String(row['paid_at']) : prev.paid_at,
              updated_at: row['updated_at'] ? String(row['updated_at']) : prev.updated_at,
            };
            if (prevStatusRef.current && prevStatusRef.current !== nextStatus) {
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate([80, 40, 80]);
              }
            }
            prevStatusRef.current = nextStatus;
            return merged;
          });
        });
      } catch {
        startSse();
      }
    }

    void init();
    return () => {
      cancelled = true;
      subscription?.unsubscribe();
      client?.close();
      sse?.close();
    };
  }, [tracked.orderId, tracked.trackingToken, onDismiss]);

  if (!order) return null;

  const isCancelled = order.status === 'CANCELLED';
  const activeStatus = (isCancelled ? 'NEW' : order.status) as Exclude<OrderStatus, 'CANCELLED'>;
  const currentIdx = ORDER_PIPELINE_STAGES.indexOf(order.status);

  return (
    <article className={`live-tracker-card status-${order.status.toLowerCase()}`} aria-live="polite">
      <div className="live-tracker-top">
        <div>
          <span className="tracker-code">{order.order_code}</span>
          <strong> · {money(order.total_amount)}</strong>
        </div>
        {(order.status === 'PAID' || order.status === 'CANCELLED') && (
          <button
            type="button"
            className="tracker-dismiss-btn"
            aria-label={`Dismiss ${order.order_code}`}
            onClick={() => onDismiss(order.id)}
          >
            <X size={15} />
          </button>
        )}
      </div>

      {isCancelled ? (
        <div className="tracker-cancelled-banner" role="status">
          <XCircle size={18} />
          <div>
            <strong>
              Order Cancelled ·{' '}
              {new Date(order.cancelled_at ?? order.updated_at).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </strong>
            <p>
              {order.cancellation_reason?.trim() ||
                'Cancelled by the restaurant. Please speak with your server if you need assistance.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="tracker-stepper">
            {ORDER_PIPELINE_STAGES.map((stage, idx) => {
              const done = idx < currentIdx || order.status === 'PAID';
              const active = idx === currentIdx && order.status !== 'PAID';
              return (
                <div
                  key={stage}
                  className={`tracker-step ${done ? 'done' : ''} ${active ? 'active' : ''}`}
                >
                  <div className={`tracker-dot ${active && stage === 'NEW' ? 'pulse' : ''}`}>
                    {done ? <Check size={12} /> : idx + 1}
                  </div>
                  <span>{STAGE_LABELS[stage as Exclude<OrderStatus, 'CANCELLED'>].title}</span>
                </div>
              );
            })}
          </div>

          <div className="tracker-status-message">
            {order.status === 'NEW' && <Clock size={16} className="tracker-pulse-icon" />}
            {order.status === 'RECEIVED' && <Check size={16} />}
            {order.status === 'PREPARING' && <ChefHat size={16} />}
            {order.status === 'SERVED' && <Utensils size={16} />}
            {order.status === 'PAID' && <Sparkles size={16} />}
            <div>
              <strong>{STAGE_LABELS[activeStatus].title}</strong>
              <p>
                {STAGE_LABELS[activeStatus].subtitle}
                {order.status === 'PREPARING' && (
                  <span className="tracker-elapsed">
                    {' '}
                    · {formatElapsed(order.preparing_at ?? order.updated_at, nowMs)}
                  </span>
                )}
              </p>
            </div>
          </div>

          {order.status === 'SERVED' && (
            <button type="button" className="tracker-order-more-btn" onClick={onOrderMore}>
              <Plus size={14} /> Order More Items
            </button>
          )}
        </>
      )}
    </article>
  );
}

export function LiveOrderTracker({
  orders,
  onOrderMore,
  onDismiss,
}: {
  orders: TrackedOrderRef[];
  onOrderMore: () => void;
  onDismiss: (orderId: string) => void;
}) {
  if (orders.length === 0) return null;
  return (
    <section className="live-tracker-strip" aria-label="Live order status">
      {orders.map(o => (
        <SingleOrderTrackerCard
          key={o.orderId}
          tracked={o}
          onOrderMore={onOrderMore}
          onDismiss={onDismiss}
        />
      ))}
    </section>
  );
}
