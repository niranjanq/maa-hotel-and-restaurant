import { createFileRoute, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Lock,
  LogOut,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCw,
  Trash2,
  Volume2,
  Waves,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { downloadPrintableQrCardPng, downloadQrSvg, generateQrSvg } from '@/lib/qr-card';
import type { OrderStatus, QrOrderWithItems, RestaurantTable } from '@/lib/qr-types';

export const Route = createFileRoute('/manager')({
  head: () => ({
    meta: [
      { title: 'Manager Dashboard | Maa Hotel & Restaurant' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ManagerPage,
});

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatTicketText(order: QrOrderWithItems): string {
  const emailDisplay = order.customer_email.trim() || '—';
  const lines = [
    `table-${order.table_number}, ${order.customer_name}, ${emailDisplay}--> Items:`,
    ...order.items.map(
      item => `${item.item_name} (x${item.quantity})---${formatInr(item.line_total_paise)}`,
    ),
    `Total----${formatInr(order.total_paise)}`,
  ];
  return lines.join('\n');
}

function ManagerPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [pin, setPin] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<'orders' | 'tables'>('orders');
  const [orders, setOrders] = useState<QrOrderWithItems[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [sseStatus, setSseStatus] = useState<'connecting' | 'live' | 'disconnected'>('connecting');
  const [pulsingOrderIds, setPulsingOrderIds] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState('');

  // Create / Edit table state
  const [createOpen, setCreateOpen] = useState(false);
  const [newNumber, setNewNumber] = useState('11');
  const [newLabel, setNewLabel] = useState('');
  const [newCapacity, setNewCapacity] = useState('4');
  const [tableBusy, setTableBusy] = useState(false);
  const [tableFormError, setTableFormError] = useState('');

  const [editingTable, setEditingTable] = useState<RestaurantTable | null>(null);
  const [editNumber, setEditNumber] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editActive, setEditActive] = useState(true);

  // QR preview / download modal state
  const [qrModal, setQrModal] = useState<{ title: string; table: RestaurantTable } | null>(null);
  const [qrSvg, setQrSvg] = useState('');
  const [copiedSlug, setCopiedSlug] = useState(false);

  // Print all sheet state
  const [printOpen, setPrintOpen] = useState(false);
  const [printSvgs, setPrintSvgs] = useState<Record<string, string>>({});

  // Web Audio API chime
  const audioCtxRef = useRef<AudioContext | null>(null);

  const unlockAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
  }, []);

  const playChime = useCallback(() => {
    try {
      unlockAudio();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = [880, 1174.66];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        gain.gain.setValueAtTime(0.001, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.34);
      });
    } catch {
      // Ignore audio errors when autoplay is blocked
    }
  }, [unlockAudio]);

  const loadData = useCallback(async () => {
    const [ordersRes, tablesRes] = await Promise.all([
      fetch('/api/orders'),
      fetch('/api/tables?archived=true'),
    ]);
    if (ordersRes.status === 401 || tablesRes.status === 401) {
      setAuthenticated(false);
      return;
    }
    if (ordersRes.ok) {
      const oData = (await ordersRes.json()) as { orders: QrOrderWithItems[] };
      setOrders(oData.orders);
    }
    if (tablesRes.ok) {
      const tData = (await tablesRes.json()) as { tables: RestaurantTable[] };
      setTables(tData.tables);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/manager/auth')
      .then(r => r.json() as Promise<{ authenticated: boolean }>)
      .then(d => {
        if (!active) return;
        setAuthenticated(d.authenticated);
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    void loadData();

    setSseStatus('connecting');
    const es = new EventSource('/api/orders/stream');

    es.addEventListener('connected', () => {
      setSseStatus('live');
    });

    es.addEventListener('order.created', evt => {
      const incoming = JSON.parse((evt as MessageEvent).data) as QrOrderWithItems;
      setOrders(prev => [incoming, ...prev.filter(o => o.id !== incoming.id)]);
      setPulsingOrderIds(prev => ({ ...prev, [incoming.id]: true }));
      setTimeout(() => {
        setPulsingOrderIds(prev => {
          const next = { ...prev };
          delete next[incoming.id];
          return next;
        });
      }, 6000);
      playChime();
      void loadData();
    });

    es.addEventListener('order.updated', evt => {
      const updated = JSON.parse((evt as MessageEvent).data) as QrOrderWithItems;
      setOrders(prev => prev.map(o => (o.id === updated.id ? updated : o)));
      void loadData();
    });

    es.onerror = () => {
      setSseStatus('disconnected');
    };

    return () => {
      es.close();
    };
  }, [authenticated, loadData, playChime]);

  useEffect(() => {
    if (!qrModal || typeof window === 'undefined') return;
    const url = `${window.location.origin}/t/${qrModal.table.qr_slug}`;
    void generateQrSvg(url).then(setQrSvg);
  }, [qrModal]);

  const activeTables = useMemo(() => tables.filter(t => !t.deleted_at), [tables]);
  const visibleTables = useMemo(
    () => (showArchived ? tables : activeTables),
    [showArchived, tables, activeTables],
  );

  const suggestedNextTableNumber = useMemo(() => {
    const used = new Set(activeTables.map(t => t.table_number));
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }, [activeTables]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/manager/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json().catch(() => null)) as { authenticated?: boolean; error?: string } | null;
      if (!res.ok || !data?.authenticated) {
        setAuthError(data?.error ?? 'Invalid PIN.');
        return;
      }
      setPin('');
      setAuthenticated(true);
    } catch {
      setAuthError('Unable to reach server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/manager/auth', { method: 'DELETE' });
    setAuthenticated(false);
    setOrders([]);
    setTables([]);
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    unlockAudio();
    setActionError('');
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      setActionError(payload?.error ?? 'Could not update order status.');
    }
  };

  const openCreateModal = () => {
    unlockAudio();
    setNewNumber(String(suggestedNextTableNumber));
    setNewLabel('');
    setNewCapacity('4');
    setTableFormError('');
    setCreateOpen(true);
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setTableBusy(true);
    setTableFormError('');
    try {
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table_number: Number(newNumber),
          label: newLabel.trim(),
          capacity: newCapacity.trim() ? Number(newCapacity) : null,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { table?: RestaurantTable; error?: string } | null;
      if (!res.ok || !payload?.table) {
        setTableFormError(payload?.error ?? 'Could not create table.');
        return;
      }
      setTables(prev => [...prev, payload.table!]);
      setCreateOpen(false);
      setQrModal({ title: 'Table Ready!', table: payload.table });
    } catch {
      setTableFormError('Network error creating table.');
    } finally {
      setTableBusy(false);
    }
  };

  const openEditModal = (t: RestaurantTable) => {
    setEditingTable(t);
    setEditNumber(String(t.table_number));
    setEditLabel(t.label);
    setEditCapacity(t.capacity !== null ? String(t.capacity) : '');
    setEditActive(t.is_active);
    setTableFormError('');
  };

  const handleUpdateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;
    setTableBusy(true);
    setTableFormError('');
    try {
      const res = await fetch(`/api/tables/${editingTable.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table_number: Number(editNumber),
          label: editLabel.trim(),
          capacity: editCapacity.trim() ? Number(editCapacity) : null,
          is_active: editActive,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { table?: RestaurantTable; error?: string } | null;
      if (!res.ok || !payload?.table) {
        setTableFormError(payload?.error ?? 'Could not update table.');
        return;
      }
      setTables(prev => prev.map(item => (item.id === payload.table!.id ? payload.table! : item)));
      setEditingTable(null);
    } catch {
      setTableFormError('Network error updating table.');
    } finally {
      setTableBusy(false);
    }
  };

  const handleToggleActive = async (t: RestaurantTable) => {
    setActionError('');
    const res = await fetch(`/api/tables/${t.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !t.is_active }),
    });
    const payload = (await res.json().catch(() => null)) as { table?: RestaurantTable; error?: string } | null;
    if (!res.ok || !payload?.table) {
      setActionError(payload?.error ?? 'Could not toggle table.');
      return;
    }
    setTables(prev => prev.map(item => (item.id === payload.table!.id ? payload.table! : item)));
  };

  const handleRotateQr = async (t: RestaurantTable) => {
    setActionError('');
    const res = await fetch(`/api/tables/${t.id}/rotate-qr`, { method: 'POST' });
    const payload = (await res.json().catch(() => null)) as { table?: RestaurantTable; error?: string } | null;
    if (!res.ok || !payload?.table) {
      setActionError(payload?.error ?? 'Could not rotate QR.');
      return;
    }
    setTables(prev => prev.map(item => (item.id === payload.table!.id ? payload.table! : item)));
    setQrModal({ title: 'Updated QR Ready!', table: payload.table });
  };

  const handleDeleteTable = async (t: RestaurantTable) => {
    setActionError('');
    const res = await fetch(`/api/tables/${t.id}`, { method: 'DELETE' });
    const payload = (await res.json().catch(() => null)) as { deleted?: boolean; error?: string } | null;
    if (!res.ok) {
      setActionError(payload?.error ?? 'Could not delete table.');
      return;
    }
    await loadData();
  };

  const openPrintAllSheet = async () => {
    if (typeof window === 'undefined') return;
    const entries = await Promise.all(
      activeTables.map(async t => {
        const url = `${window.location.origin}/t/${t.qr_slug}`;
        const svg = await generateQrSvg(url);
        return [t.id, svg] as const;
      }),
    );
    setPrintSvgs(Object.fromEntries(entries));
    setPrintOpen(true);
  };

  if (checkingAuth) {
    return (
      <main className="service-message">
        <Waves size={40} />
        <h1>Loading Manager Dashboard…</h1>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <div className="owner-page">
        <header className="owner-header">
          <Link to="/" className="wordmark">
            <Waves />
            <span>
              <strong>MAA</strong>
              <small>MANAGER DASHBOARD</small>
            </span>
          </Link>
          <Link to="/" className="text-button">
            Back to restaurant
          </Link>
        </header>
        <main className="owner-login">
          <Lock size={38} />
          <span className="eyebrow">FLOOR &amp; KITCHEN CONTROL</span>
          <h1>Enter Manager PIN</h1>
          <p>Sign in with your manager PIN to view live table orders and manage Table QR codes.</p>
          <form className="manager-pin-form" onSubmit={handleLogin}>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              required
              placeholder="Enter PIN"
              value={pin}
              onChange={e => setPin(e.target.value)}
            />
            <Button type="submit" disabled={authBusy}>
              {authBusy ? 'Unlocking…' : 'Unlock Dashboard'}
            </Button>
          </form>
          {authError && (
            <p className="form-error" role="alert">
              {authError}
            </p>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="owner-page" onClick={unlockAudio}>
      <header className="owner-header no-print">
        <Link to="/" className="wordmark">
          <Waves />
          <span>
            <strong>MAA</strong>
            <small>MANAGER DASHBOARD</small>
          </span>
        </Link>

        <div className="manager-nav-tabs" role="tablist" aria-label="Manager sections">
          <button
            role="tab"
            aria-selected={tab === 'orders'}
            className={tab === 'orders' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('orders')}
          >
            Live Orders ({orders.filter(o => o.status === 'NEW' || o.status === 'PREPARING').length})
          </button>
          <button
            role="tab"
            aria-selected={tab === 'tables'}
            className={tab === 'tables' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('tables')}
          >
            Tables &amp; QR Codes ({activeTables.length})
          </button>
        </div>

        <div className="manager-header-actions">
          <span className={`sse-badge ${sseStatus}`} title="Real-time order stream status">
            <span className="status-dot" />
            {sseStatus === 'live' ? 'Live SSE' : sseStatus === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
          </span>
          <Button variant="outline" size="sm" onClick={playChime} title="Test order chime">
            <Volume2 size={15} />
            Test chime
          </Button>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            <LogOut size={15} />
            Lock
          </Button>
        </div>
      </header>

      <main className="workspace no-print">
        {actionError && (
          <p className="form-error manager-alert" role="alert">
            {actionError}
          </p>
        )}

        {tab === 'orders' ? (
          <section className="workspace-panel">
            <div className="panel-title">
              <div>
                <h2>Live Kitchen Orders</h2>
                <p className="menu-footnote">Streaming in real time via Server-Sent Events.</p>
              </div>
              <Button variant="outline" onClick={() => void loadData()}>
                <RefreshCw size={15} />
                Sync
              </Button>
            </div>

            {orders.length === 0 ? (
              <p className="panel-empty">
                No QR table orders yet. Scan any table QR code to place a live test order.
              </p>
            ) : (
              <div className="manager-orders-grid">
                {orders.map(order => (
                  <article
                    key={order.id}
                    className={`kitchen-order manager-ticket ${order.status.toLowerCase()} ${
                      pulsingOrderIds[order.id] ? 'pulse-new' : ''
                    }`}
                  >
                    <div className="panel-title">
                      <div>
                        <strong>{order.order_code}</strong>
                        <small className="ticket-time">
                          {' '}
                          · {new Date(order.created_at).toLocaleTimeString()}
                        </small>
                      </div>
                      <span className={`order-status-pill ${order.status.toLowerCase()}`}>
                        {order.status}
                      </span>
                    </div>

                    <pre className="manager-ticket-text">{formatTicketText(order)}</pre>

                    <div className="ticket-actions">
                      {(['NEW', 'PREPARING', 'SERVED', 'PAID', 'CANCELLED'] as const).map(s => (
                        <button
                          key={s}
                          type="button"
                          disabled={order.status === s}
                          className={order.status === s ? 'ticket-status-btn current' : 'ticket-status-btn'}
                          onClick={() => void handleOrderStatus(order.id, s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="workspace-panel">
            <div className="panel-title manager-tables-toolbar">
              <div>
                <h2>Tables &amp; QR Codes</h2>
                <p className="menu-footnote">
                  Each table uses a non-sequential QR slug to block remote order spam.
                </p>
              </div>
              <div className="manager-table-buttons">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={e => setShowArchived(e.target.checked)}
                  />
                  Show archived
                </label>
                <Button variant="outline" onClick={() => void openPrintAllSheet()}>
                  <Printer size={15} />
                  Print All Table QRs
                </Button>
                <Button onClick={openCreateModal}>
                  <Plus size={15} />
                  Add Table
                </Button>
              </div>
            </div>

            <div className="manager-tables-grid">
              {visibleTables.map(t => {
                const archived = Boolean(t.deleted_at);
                const openCount = t.open_orders_count ?? 0;
                return (
                  <article
                    key={t.id}
                    className={`manager-table-card ${!t.is_active ? 'inactive' : ''} ${archived ? 'archived' : ''}`}
                  >
                    <div className="panel-title">
                      <div>
                        <h3>
                          Table {t.table_number}
                          {t.label ? <small> · {t.label}</small> : null}
                        </h3>
                        <p className="menu-footnote">
                          Slug: <code>/t/{t.qr_slug}</code>
                          {t.capacity ? ` · ${t.capacity} seats` : ''}
                        </p>
                      </div>
                      <span className={`occupancy-pill ${openCount > 0 ? 'occupied' : 'free'}`}>
                        {archived
                          ? 'Archived'
                          : openCount > 0
                            ? `Occupied (${openCount} open)`
                            : t.is_active
                              ? 'Active · Open'
                              : 'Paused'}
                      </span>
                    </div>

                    {!archived && (
                      <div className="manager-table-actions">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setQrModal({ title: `Table ${t.table_number} QR`, table: t })}
                        >
                          <QrCode size={14} />
                          Preview / Download QR
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEditModal(t)}>
                          <Edit3 size={14} />
                          Edit
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => void handleToggleActive(t)}>
                          {t.is_active ? 'Disable' : 'Enable'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => void handleRotateQr(t)}>
                          <RotateCw size={14} />
                          Rotate QR
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => void handleDeleteTable(t)}>
                          <Trash2 size={14} />
                          Delete
                        </Button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Create Table Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="order-dialog">
          <DialogTitle className="cart-title">Add New Table</DialogTitle>
          <DialogDescription>
            A unique, unpredictable QR code will be generated immediately for this table.
          </DialogDescription>
          <form className="dish-form" onSubmit={handleCreateTable}>
            <label>
              Table Number *
              <input
                type="number"
                min={1}
                max={999}
                required
                value={newNumber}
                onChange={e => setNewNumber(e.target.value)}
              />
            </label>
            <label>
              Custom Label / Zone (optional)
              <input
                maxLength={60}
                placeholder="e.g. Patio, Window Booth"
                value={newLabel}
                onChange={e => setNewLabel(e.target.value)}
              />
            </label>
            <label>
              Seat Capacity (optional)
              <input
                type="number"
                min={1}
                max={50}
                placeholder="e.g. 4"
                value={newCapacity}
                onChange={e => setNewCapacity(e.target.value)}
              />
            </label>
            {tableFormError && (
              <p className="form-error" role="alert">
                {tableFormError}
              </p>
            )}
            <div className="form-actions">
              <Button type="submit" disabled={tableBusy}>
                {tableBusy ? 'Creating…' : 'Create Table & Generate QR'}
              </Button>
              <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Table Modal */}
      <Dialog open={Boolean(editingTable)} onOpenChange={open => !open && setEditingTable(null)}>
        <DialogContent className="order-dialog">
          <DialogTitle className="cart-title">Edit Table {editingTable?.table_number}</DialogTitle>
          <DialogDescription>Update table details or temporarily pause ordering.</DialogDescription>
          <form className="dish-form" onSubmit={handleUpdateTable}>
            <label>
              Table Number *
              <input
                type="number"
                min={1}
                max={999}
                required
                value={editNumber}
                onChange={e => setEditNumber(e.target.value)}
              />
            </label>
            <label>
              Custom Label / Zone
              <input
                maxLength={60}
                value={editLabel}
                onChange={e => setEditLabel(e.target.value)}
              />
            </label>
            <label>
              Seat Capacity
              <input
                type="number"
                min={1}
                max={50}
                value={editCapacity}
                onChange={e => setEditCapacity(e.target.value)}
              />
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={editActive}
                onChange={e => setEditActive(e.target.checked)}
              />
              Table is active for QR ordering
            </label>
            {tableFormError && (
              <p className="form-error" role="alert">
                {tableFormError}
              </p>
            )}
            <div className="form-actions">
              <Button type="submit" disabled={tableBusy}>
                {tableBusy ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button variant="outline" type="button" onClick={() => setEditingTable(null)}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Table Ready! / QR Preview & Download Modal */}
      <Dialog open={Boolean(qrModal)} onOpenChange={open => !open && setQrModal(null)}>
        <DialogContent className="order-dialog qr-preview-dialog">
          <DialogTitle className="cart-title">{qrModal?.title}</DialogTitle>
          <DialogDescription>
            Table {qrModal?.table.table_number}
            {qrModal?.table.label ? ` (${qrModal.table.label})` : ''} ·{' '}
            {typeof window !== 'undefined' && qrModal
              ? `${window.location.origin}/t/${qrModal.table.qr_slug}`
              : ''}
          </DialogDescription>

          {qrModal && (
            <div className="qr-modal-body">
              <div
                className="qr-svg-frame"
                aria-label={`QR code for Table ${qrModal.table.table_number}`}
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
              <div className="qr-download-actions">
                <Button
                  onClick={() => {
                    const url = `${window.location.origin}/t/${qrModal.table.qr_slug}`;
                    void downloadPrintableQrCardPng({
                      url,
                      tableNumber: qrModal.table.table_number,
                      label: qrModal.table.label,
                    });
                  }}
                >
                  <Download size={15} />
                  Download Printable QR Card (PNG)
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    const url = `${window.location.origin}/t/${qrModal.table.qr_slug}`;
                    void downloadQrSvg(url, `maa-table-${qrModal.table.table_number}-qr.svg`);
                  }}
                >
                  <Download size={15} />
                  Download Raw QR (SVG)
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    const url = `${window.location.origin}/t/${qrModal.table.qr_slug}`;
                    void navigator.clipboard.writeText(url);
                    setCopiedSlug(true);
                    setTimeout(() => setCopiedSlug(false), 2000);
                  }}
                >
                  {copiedSlug ? <Check size={15} /> : <Copy size={15} />}
                  {copiedSlug ? 'Copied!' : 'Copy Table Link'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Print All Table QRs Sheet */}
      {printOpen && (
        <div className="print-sheet-overlay">
          <div className="print-sheet-toolbar no-print">
            <strong>Print Sheet — {activeTables.length} Active Tables</strong>
            <div className="manager-table-buttons">
              <Button onClick={() => window.print()}>
                <Printer size={15} />
                Print Now
              </Button>
              <Button variant="outline" onClick={() => setPrintOpen(false)}>
                Close
              </Button>
            </div>
          </div>
          <div className="print-sheet-grid">
            {activeTables.map(t => (
              <div key={t.id} className="print-qr-card">
                <div className="print-card-brand">MAA HOTEL &amp; RESTAURANT</div>
                <div className="print-card-table">TABLE {t.table_number}</div>
                {t.label && <div className="print-card-label">{t.label}</div>}
                <div
                  className="print-card-svg"
                  dangerouslySetInnerHTML={{ __html: printSvgs[t.id] ?? '' }}
                />
                <div className="print-card-cta">Scan to Order</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
