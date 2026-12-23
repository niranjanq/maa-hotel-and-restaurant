import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client';
import { Check, ChefHat, Clock, Plus, Receipt, Sparkles, Utensils, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { money } from '@/lib/restaurant';
import {
  getOrderStatusLabel,
  ORDER_PIPELINE_STAGES,
  type ActiveTableProfile,
  type OrderStatus,
} from '@/lib/qr-types';
import {
  clearStoredTableProfile,
  readStoredTableProfile,
  subscribeStoredTableProfile,
  type StoredTableProfileRef,
} from '@/lib/table-profile-storage';

export function useActiveTableProfile(onSettled?: (qrSlug?: string) => void) {
  const [storedRef, setStoredRef] = useState<StoredTableProfileRef | null>(() => readStoredTableProfile());
  const [profile, setProfile] = useState<ActiveTableProfile | null>(null);
  const [justSettled, setJustSettled] = useState(false);
  const prevStatusesRef = useRef<Map<string, OrderStatus>>(new Map());
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;

  useEffect(() => {
    const sync = () => setStoredRef(readStoredTableProfile());
    sync();
    return subscribeStoredTableProfile(sync);
  }, []);

  const handleSettled = useCallback((qrSlug?: string) => {
    clearStoredTableProfile();
    setStoredRef(null);
    setProfile(null);
    setJustSettled(true);
    prevStatusesRef.current.clear();
    onSettledRef.current?.(qrSlug);
  }, []);

  const refreshProfile = useCallback(
    async (token: string, qrSlug?: string): Promise<boolean> => {
      try {
        const res = await fetch(`/api/table-profile?session_token=${encodeURIComponent(token)}`);
        if (!res.ok) return false;
        const data = (await res.json()) as {
          activeProfile: ActiveTableProfile | null;
          settled: boolean;
        };
        if (data.settled) {
          handleSettled(qrSlug);
          return false;
        }
        if (!data.activeProfile) {
          clearStoredTableProfile();
          setStoredRef(null);
          setProfile(null);
          return false;
        }

        // Haptic vibrate if any order advanced forward
        let upgraded = false;
        const nextMap = new Map<string, OrderStatus>();
        for (const o of data.activeProfile.orders) {
          nextMap.set(o.id, o.status);
          const prev = prevStatusesRef.current.get(o.id);
          if (prev && prev !== o.status) upgraded = true;
        }
        if (upgraded && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([80, 40, 80]);
        }
        prevStatusesRef.current = nextMap;
        setProfile(data.activeProfile);
        setJustSettled(false);
        return true;
      } catch {
        return false;
      }
    },
    [handleSettled],
  );

  useEffect(() => {
    if (!storedRef?.sessionToken) {
      setProfile(null);
      return;
    }

    const token = storedRef.sessionToken;
    const qrSlug = storedRef.qrSlug;
    let cancelled = false;
    let client: ReturnType<typeof createRealtimeClient> | null = null;
    let subSession: { unsubscribe: () => void } | null = null;
    let subOrders: { unsubscribe: () => void } | null = null;
    let sse: EventSource | null = null;

    const startSse = () => {
      if (cancelled || sse) return;
      sse = new EventSource(`/api/orders/stream?sessionToken=${encodeURIComponent(token)}`);
      sse.addEventListener('order.created', () => {
        if (!cancelled) void refreshProfile(token, qrSlug);
      });
      sse.addEventListener('order.updated', () => {
        if (!cancelled) void refreshProfile(token, qrSlug);
      });
      sse.addEventListener('session.closed', () => {
        if (!cancelled) handleSettled(qrSlug);
      });
    };

    // Always connect SSE as an instant zero-polling companion channel
    startSse();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshProfile(token, qrSlug);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    async function init() {
      const active = await refreshProfile(token, qrSlug);
      if (!active || cancelled) return;

      try {
        const rtRes = await fetch(`/api/session/realtime?session_token=${encodeURIComponent(token)}`);
        if (!rtRes.ok) {
          startSse();
          return;
        }
        const rtPayload = (await rtRes.json()) as {
          url: string | null;
          sessionQuery: SealedLiveQuery<Record<string, unknown>> | null;
          ordersQuery: SealedLiveQuery<Record<string, unknown>> | null;
          settled?: boolean;
        };
        if (cancelled) return;
        if (rtPayload.settled) {
          handleSettled(qrSlug);
          return;
        }
        if (!rtPayload.url || !rtPayload.sessionQuery || !rtPayload.ordersQuery) {
          startSse();
          return;
        }

        client = createRealtimeClient({ url: rtPayload.url });
        const sSub = client.subscribe(rtPayload.sessionQuery);
        const oSub = client.subscribe(rtPayload.ordersQuery);
        subSession = sSub;
        subOrders = oSub;

        sSub.onStateChange(st => {
          if (cancelled) return;
          if (st.status === 'error' || st.status === 'closed') startSse();
        });

        let firstSessionSnap = true;
        sSub.onChange(snap => {
          if (cancelled) return;
          const row = snap.data?.[0];
          if (row && String(row['status']) === 'PAID_CLOSED') {
            handleSettled(qrSlug);
            return;
          }
          if (firstSessionSnap) {
            firstSessionSnap = false;
            return;
          }
          void refreshProfile(token, qrSlug);
        });

        let firstOrdersSnap = true;
        oSub.onChange(() => {
          if (cancelled) return;
          if (firstOrdersSnap) {
            firstOrdersSnap = false;
            return;
          }
          void refreshProfile(token, qrSlug);
        });
      } catch {
        startSse();
      }
    }

    void init();
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      subSession?.unsubscribe();
      subOrders?.unsubscribe();
      client?.close();
      sse?.close();
    };
  }, [storedRef?.sessionToken, storedRef?.qrSlug, refreshProfile, handleSettled]);

  const refresh = useCallback(() => {
    if (storedRef?.sessionToken) {
      void refreshProfile(storedRef.sessionToken, storedRef.qrSlug);
    }
  }, [storedRef?.sessionToken, storedRef?.qrSlug, refreshProfile]);

  return {
    profile,
    justSettled,
    refresh,
    dismissSettled: () => setJustSettled(false),
  };
}

export function ActiveTableProfilePanel({
  profile,
  justSettled,
  onDismissSettled,
  onAddMoreDishes,
}: {
  profile: ActiveTableProfile | null;
  justSettled: boolean;
  onDismissSettled: () => void;
  onAddMoreDishes: () => void;
}) {
  if (justSettled && !profile) {
    return (
      <section className="table-profile-settled-banner" role="status" aria-live="polite">
        <div className="settled-banner-copy">
          <Sparkles size={18} />
          <div>
            <strong>Full Bill Paid — Thank you for dining with us!</strong>
            <p>Your table tab is now closed. We hope to see you again soon.</p>
          </div>
        </div>
      </section>
    );
  }

  if (!profile) return null;

  return (
    <section className="active-table-profile-card" id="active-table-profile" aria-label="Active table profile">
      <div className="table-profile-header">
        <div>
          <span className="table-profile-live-badge">
            <span className="live-dot" /> Active Tab
          </span>
          <h2>
            Table {profile.table_number} · {profile.guest_name}
          </h2>
        </div>
        <button type="button" className="tracker-order-more-btn" onClick={onAddMoreDishes}>
          <Plus size={14} /> Add More Dishes
        </button>
      </div>

      <div className="table-profile-orders">
        {profile.orders.map(order => {
          const isCancelled = order.status === 'CANCELLED';
          const currentIdx = ORDER_PIPELINE_STAGES.indexOf(order.status);
          return (
            <div key={order.id} className={`table-profile-order-row status-${order.status.toLowerCase()}`}>
              <div className="table-profile-order-top">
                <div>
                  <span className="tracker-code">{order.order_code}</span>
                  <strong> · {money(order.total_amount)}</strong>
                </div>
                <span className={`order-status-pill ${order.status.toLowerCase()}`}>
                  {order.status === 'NEW' && <Clock size={12} />}
                  {order.status === 'RECEIVED' && <Check size={12} />}
                  {order.status === 'PREPARING' && <ChefHat size={12} />}
                  {order.status === 'SERVED' && <Utensils size={12} />}
                  {order.status === 'PAID' && <Sparkles size={12} />}
                  {order.status === 'CANCELLED' && <XCircle size={12} />}
                  {getOrderStatusLabel(order.status)}
                </span>
              </div>

              <div className="table-profile-items-list">
                {order.items.map(it => (
                  <span key={it.id}>
                    {it.item_name_snapshot} ×{it.quantity}
                  </span>
                ))}
              </div>

              {!isCancelled && (
                <div className="table-profile-mini-steps">
                  {ORDER_PIPELINE_STAGES.map((stage, idx) => {
                    const done = idx < currentIdx || order.status === 'PAID';
                    const active = idx === currentIdx && order.status !== 'PAID';
                    return (
                      <span
                        key={stage}
                        className={`mini-step ${done ? 'done' : ''} ${active ? 'active' : ''}`}
                      >
                        {done ? '✓ ' : ''}
                        {getOrderStatusLabel(stage)}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="table-profile-bill-bar">
        <div>
          <small>Total Bill</small>
          <strong>{money(profile.total_bill_paise)}</strong>
        </div>
        <div>
          <small>Paid</small>
          <strong>{money(profile.paid_paise)}</strong>
        </div>
        <div className="bill-due">
          <small>Balance Due</small>
          <strong>{money(profile.remaining_due_paise)}</strong>
        </div>
      </div>
    </section>
  );
}

export function NavbarActiveTabPill({
  profile,
  onClick,
}: {
  profile: ActiveTableProfile | null;
  onClick: () => void;
}) {
  if (!profile) return null;
  return (
    <button
      type="button"
      className="navbar-active-tab-pill"
      onClick={onClick}
      aria-label={`Table ${profile.table_number} Active Tab, Balance Due ${money(profile.remaining_due_paise)}`}
    >
      <Receipt size={14} />
      <span>
        Table {profile.table_number} · Active Tab · <strong>{money(profile.remaining_due_paise)}</strong>
      </span>
    </button>
  );
}
