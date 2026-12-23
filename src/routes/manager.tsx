import { createFileRoute, Link } from '@tanstack/react-router';
import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client';
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  ImagePlus,
  Lock,
  LogOut,
  Menu,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCw,
  Trash2,
  Upload,
  Waves,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OrderCheckStubCard } from '@/components/OrderCheckStubCard';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { uploadCompressedWebP } from '@/lib/image-compress';
import {
  downloadPrintableQrCardPng,
  downloadQrSvg,
  generateQrSvg,
  renderLuxuryQrCardDataUrl,
} from '@/lib/qr-card';
import {
  canTransitionStatus,
  getNextPrimaryStatus,
  getOrderStatusLabel,
  getTableOccupancy,
  MAX_GALLERY_IMAGES,
  ORDER_PIPELINE_STAGES,
  type ActiveTableProfile,
  type GalleryImage,
  type NeonMenuItem,
  type OrderStatus,
  type PaidSessionHistoryItem,
  type QrOrderWithItems,
  type RestaurantTable,
  type TeamMember,
  type TeamMemberGroup,
} from '@/lib/qr-types';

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
    `table-${order.table_number_snapshot}, ${order.customer_name}, ${emailDisplay}--> Items:`,
    ...order.items.map(
      item => `${item.item_name_snapshot} (x${item.quantity})---${formatInr(item.line_total)}`,
    ),
    `Total----${formatInr(order.total_amount)}`,
  ];
  return lines.join('\n');
}

function ManagerPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [authStep, setAuthStep] = useState<'credentials' | 'pin'>('credentials');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<'orders' | 'history' | 'tables' | 'menu' | 'gallery' | 'team'>('orders');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [orders, setOrders] = useState<QrOrderWithItems[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveTableProfile[]>([]);
  const [paidHistory, setPaidHistory] = useState<PaidSessionHistoryItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [menuItems, setMenuItems] = useState<NeonMenuItem[]>([]);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamForm, setTeamForm] = useState<{
    id: string | null;
    name: string;
    role_title: string;
    group_type: TeamMemberGroup;
    bio_or_specialty: string;
    sort_order: string;
    is_visible: boolean;
  }>({
    id: null,
    name: '',
    role_title: '',
    group_type: 'CHEF',
    bio_or_specialty: '',
    sort_order: '0',
    is_visible: true,
  });
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamUploadingId, setTeamUploadingId] = useState<string | null>(null);

  const [showArchived, setShowArchived] = useState(false);
  const [selectedTableFilter, setSelectedTableFilter] = useState<number | null>(null);
  const [groupByTable, setGroupByTable] = useState(true);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'live' | 'disconnected'>('connecting');
  const [pulsingOrderIds, setPulsingOrderIds] = useState<Record<string, boolean>>({});
  const [confirmingAction, setConfirmingAction] = useState<{
    orderId: string;
    target: 'PAID' | 'CANCELLED';
  } | null>(null);
  const [confirmSettleTableId, setConfirmSettleTableId] = useState<string | null>(null);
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
  const [qrCardUrl, setQrCardUrl] = useState('');
  const [copiedSlug, setCopiedSlug] = useState(false);

  // Print all sheet state
  const [printOpen, setPrintOpen] = useState(false);
  const [printSvgs, setPrintSvgs] = useState<Record<string, string>>({});

  // Menu item form state
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenuId, setEditingMenuId] = useState<string | undefined>(undefined);
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState<string>('Indian Main Course Non-Veg');
  const [dishPortion, setDishPortion] = useState('Full');
  const [dishPriceRs, setDishPriceRs] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishVeg, setDishVeg] = useState(false);
  const [dishAvailable, setDishAvailable] = useState(true);
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishStorageKey, setDishStorageKey] = useState('');
  const [dishUploading, setDishUploading] = useState(false);
  const [dishBusy, setDishBusy] = useState(false);
  const [dishError, setDishError] = useState('');

  // Gallery upload state
  const [galleryCaption, setGalleryCaption] = useState('');
  const [galleryCategory, setGalleryCategory] = useState<'AMBIENCE' | 'DISHES'>('AMBIENCE');
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryProgress, setGalleryProgress] = useState('');

  // Notification chime (Freesound audio + Web Audio API fallback)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chimeAudioRef = useRef<HTMLAudioElement | null>(null);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const initialOrdersLoadedRef = useRef(false);

  const unlockAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!chimeAudioRef.current) {
      const audio = new Audio('/sounds/order-chime.mp3');
      audio.preload = 'auto';
      chimeAudioRef.current = audio;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
  }, []);

  const playChime = useCallback(() => {
    const playFallbackOscillator = () => {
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
        // Ignore audio errors
      }
    };

    try {
      unlockAudio();
      const audio = chimeAudioRef.current;
      if (audio) {
        audio.currentTime = 0;
        void audio.play().catch(() => {
          playFallbackOscillator();
        });
        return;
      }
      playFallbackOscillator();
    } catch {
      playFallbackOscillator();
    }
  }, [unlockAudio]);

  const loadData = useCallback(async () => {
    const [ordersRes, tablesRes, menuRes, galleryRes, sessionsRes, teamRes] = await Promise.all([
      fetch('/api/orders'),
      fetch('/api/tables?archived=true'),
      fetch('/api/menu?all=true'),
      fetch('/api/gallery?all=true'),
      fetch('/api/table-sessions'),
      fetch('/api/team?all=true'),
    ]);

    if (ordersRes.status === 401 || tablesRes.status === 401) {
      setAuthenticated(false);
      return;
    }

    if (ordersRes.ok) {
      const oData = (await ordersRes.json()) as { orders: QrOrderWithItems[] };
      const incoming = oData.orders;
      if (initialOrdersLoadedRef.current) {
        const brandNew = incoming.filter(
          o => o.status === 'NEW' && !knownOrderIdsRef.current.has(o.id),
        );
        if (brandNew.length > 0) {
          playChime();
          setPulsingOrderIds(prev => {
            const next = { ...prev };
            for (const b of brandNew) next[b.id] = true;
            return next;
          });
          setTimeout(() => {
            setPulsingOrderIds(prev => {
              const next = { ...prev };
              for (const b of brandNew) delete next[b.id];
              return next;
            });
          }, 6000);
        }
      }
      knownOrderIdsRef.current = new Set(incoming.map(o => o.id));
      initialOrdersLoadedRef.current = true;
      setOrders(incoming);
    }

    if (tablesRes.ok) {
      const tData = (await tablesRes.json()) as { tables: RestaurantTable[] };
      setTables(tData.tables);
    }
    if (menuRes.ok) {
      const mData = (await menuRes.json()) as { items: NeonMenuItem[] };
      setMenuItems(mData.items);
    }
    if (galleryRes.ok) {
      const gData = (await galleryRes.json()) as { images: GalleryImage[] };
      setGallery(gData.images);
    }
    if (sessionsRes.ok) {
      const sData = (await sessionsRes.json()) as {
        activeSessions: ActiveTableProfile[];
        paidHistory: PaidSessionHistoryItem[];
      };
      setActiveSessions(sData.activeSessions ?? []);
      setPaidHistory(sData.paidHistory ?? []);
    }
    if (teamRes.ok) {
      const tmData = (await teamRes.json()) as { members: TeamMember[] };
      setTeamMembers(tmData.members ?? []);
    }
  }, [playChime]);

  useEffect(() => {
    let active = true;
    fetch('/api/manager/auth')
      .then(r => r.json() as Promise<{ authenticated: boolean; pendingPin?: boolean }>)
      .then(d => {
        if (!active) return;
        setAuthenticated(d.authenticated);
        if (!d.authenticated && d.pendingPin) {
          setAuthStep('pin');
        }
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

  // Neon Realtime WebSocket live subscription (ZERO setInterval polling)
  useEffect(() => {
    if (!authenticated) return;
    void loadData();

    let cancelled = false;
    let client: ReturnType<typeof createRealtimeClient> | null = null;
    let subscription: { unsubscribe: () => void } | null = null;
    let sse: EventSource | null = null;

    function startSseFallback() {
      if (cancelled || sse) return;
      sse = new EventSource('/api/orders/stream');
      sse.addEventListener('connected', () => {
        if (!cancelled) setRealtimeStatus('live');
      });
      sse.addEventListener('order.created', () => {
        if (!cancelled) void loadData();
      });
      sse.addEventListener('order.updated', () => {
        if (!cancelled) void loadData();
      });
      sse.addEventListener('session.closed', () => {
        if (!cancelled) void loadData();
      });
      sse.onerror = () => {
        if (!cancelled) setRealtimeStatus(prev => (prev === 'live' ? 'live' : 'disconnected'));
      };
    }

    // Always start SSE as an instant zero-polling companion channel
    startSseFallback();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    async function connectNeonRealtime() {
      setRealtimeStatus('connecting');
      try {
        const res = await fetch('/api/manager/realtime');
        if (!res.ok) {
          startSseFallback();
          return;
        }
        const { url, sealedQuery } = (await res.json()) as {
          url: string | null;
          sealedQuery: SealedLiveQuery<Record<string, unknown>> | null;
        };
        if (cancelled) return;
        if (!url || !sealedQuery) {
          startSseFallback();
          return;
        }

        client = createRealtimeClient({ url });
        const sub = client.subscribe(sealedQuery);
        subscription = sub;

        sub.onStateChange(state => {
          if (cancelled) return;
          if (state.status === 'live') setRealtimeStatus('live');
          else if (
            (state.status === 'connecting' || state.status === 'stale') &&
            sse?.readyState !== EventSource.OPEN
          ) {
            setRealtimeStatus('connecting');
          } else if (state.status === 'error' || state.status === 'closed') {
            startSseFallback();
          }
        });

        let firstSnapshot = true;
        sub.onChange(() => {
          if (cancelled) return;
          if (firstSnapshot) {
            firstSnapshot = false;
            return;
          }
          void loadData();
        });
      } catch {
        startSseFallback();
      }
    }

    void connectNeonRealtime();

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      subscription?.unsubscribe();
      client?.close();
      sse?.close();
    };
  }, [authenticated, loadData]);

  useEffect(() => {
    if (!qrModal || typeof window === 'undefined') return;
    setQrCardUrl('');
    const url = `${window.location.origin}/t/${qrModal.table.qr_slug}`;
    void generateQrSvg(url).then(setQrSvg);
    void renderLuxuryQrCardDataUrl({
      url,
      tableNumber: qrModal.table.table_number,
      label: qrModal.table.label,
    }).then(setQrCardUrl);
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

  const openOrdersByTable = useMemo(() => {
    const map = new Map<number, QrOrderWithItems[]>();
    for (const o of orders) {
      if (o.status === 'NEW' || o.status === 'RECEIVED' || o.status === 'PREPARING' || o.status === 'SERVED') {
        const arr = map.get(o.table_number_snapshot) ?? [];
        arr.push(o);
        map.set(o.table_number_snapshot, arr);
      }
    }
    return map;
  }, [orders]);

  const floorSummary = useMemo(() => {
    let occupiedCount = 0;
    let freeCount = 0;
    let totalOpenBills = 0;
    for (const t of activeTables) {
      const occ = getTableOccupancy(openOrdersByTable.get(t.table_number) ?? []);
      if (occ.occupancy === 'OCCUPIED') {
        occupiedCount++;
        totalOpenBills += occ.unpaidTotalPaise;
      } else {
        freeCount++;
      }
    }
    return { occupiedCount, freeCount, totalOpenBills };
  }, [activeTables, openOrdersByTable]);

  const filteredOrders = useMemo(
    () =>
      selectedTableFilter === null
        ? orders
        : orders.filter(o => o.table_number_snapshot === selectedTableFilter),
    [orders, selectedTableFilter],
  );

  const tableMasterTabs = useMemo(() => {
    const groups = new Map<
      number,
      { tableId: string; tableNumber: number; orders: QrOrderWithItems[]; grandTotal: number }
    >();
    for (const o of filteredOrders) {
      if (o.status === 'PAID' || o.status === 'CANCELLED') continue;
      const g = groups.get(o.table_number_snapshot) ?? {
        tableId: o.table_id,
        tableNumber: o.table_number_snapshot,
        orders: [],
        grandTotal: 0,
      };
      g.orders.push(o);
      g.grandTotal += o.total_amount;
      groups.set(o.table_number_snapshot, g);
    }
    return Array.from(groups.values()).sort((a, b) => a.tableNumber - b.tableNumber);
  }, [filteredOrders]);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/manager/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: 'credentials', username, password }),
      });
      const data = (await res.json().catch(() => null)) as {
        authenticated?: boolean;
        step?: string;
        error?: string;
      } | null;
      if (!res.ok || data?.step !== 'pin_required') {
        setAuthError(data?.error ?? 'Invalid username or password.');
        return;
      }
      setPassword('');
      setPin('');
      setAuthStep('pin');
    } catch {
      setAuthError('Unable to reach server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/manager/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: 'pin', pin }),
      });
      const data = (await res.json().catch(() => null)) as {
        authenticated?: boolean;
        resetToCredentials?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.authenticated) {
        if (data?.resetToCredentials) {
          setAuthStep('credentials');
          setPin('');
        }
        setAuthError(data?.error ?? 'Invalid manager PIN.');
        return;
      }
      setUsername('');
      setPin('');
      setAuthStep('credentials');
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
    setAuthStep('credentials');
    setOrders([]);
    setTables([]);
  };

  const handleOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    cancellationReason?: string,
  ) => {
    unlockAudio();
    setActionError('');
    setConfirmingAction(null);
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        ...(cancellationReason ? { cancellation_reason: cancellationReason } : {}),
      }),
    });
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      setActionError(payload?.error ?? 'Could not update order status.');
    } else {
      void loadData();
    }
  };

  const handleSettleTable = async (tableId: string) => {
    unlockAudio();
    setActionError('');
    const res = await fetch('/api/orders/settle-table', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table_id: tableId }),
    });
    if (!res.ok) {
      setActionError('Could not settle table orders.');
      return;
    }
    const result = (await res.json().catch(() => null)) as {
      settled?: number;
      pending_kitchen_count?: number;
    } | null;
    if (result && (result.pending_kitchen_count ?? 0) > 0) {
      setActionError(
        `Settled ${result.settled ?? 0} served order(s). ${result.pending_kitchen_count} order(s) are still NEW, RECEIVED, or PREPARING and must be served before marking Paid.`,
      );
    }
    await loadData();
  };

  /* ---- Table CRUD handlers ---- */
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
        const dataUrl = await renderLuxuryQrCardDataUrl({
          url,
          tableNumber: t.table_number,
          label: t.label,
        });
        return [t.id, dataUrl] as const;
      }),
    );
    setPrintSvgs(Object.fromEntries(entries));
    setPrintOpen(true);
  };

  /* ---- Menu & Photo WebP Compression Upload ---- */
  const openNewDishModal = () => {
    setEditingMenuId(undefined);
    setDishName('');
    setDishCategory('odia');
    setDishPortion('Regular');
    setDishPriceRs('');
    setDishDesc('');
    setDishVeg(false);
    setDishAvailable(true);
    setDishImageUrl('');
    setDishStorageKey('');
    setDishError('');
    setMenuModalOpen(true);
  };

  const openEditDishModal = (item: NeonMenuItem) => {
    setEditingMenuId(item.id);
    setDishName(item.name);
    setDishCategory(item.category);
    setDishPortion(item.portion || 'Regular');
    setDishPriceRs(String(item.price / 100));
    setDishDesc(item.description);
    setDishVeg(item.is_veg);
    setDishAvailable(item.is_available);
    setDishImageUrl(item.image_url);
    setDishStorageKey(item.storage_key);
    setDishError('');
    setMenuModalOpen(true);
  };

  const handleDishPhotoUpload = async (file: File) => {
    setDishUploading(true);
    setDishError('');
    try {
      const uploaded = await uploadCompressedWebP(file, 'menu');
      setDishImageUrl(uploaded.image_url);
      setDishStorageKey(uploaded.storage_key);
    } catch (err) {
      setDishError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setDishUploading(false);
    }
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setDishBusy(true);
    setDishError('');
    try {
      const res = await fetch('/api/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingMenuId,
          name: dishName,
          category: dishCategory,
          portion: dishPortion,
          price: Math.max(0, Math.round(Number(dishPriceRs || '0') * 100)),
          description: dishDesc,
          is_veg: dishVeg,
          is_available: dishAvailable,
          image_url: dishImageUrl,
          storage_key: dishStorageKey,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setDishError(payload?.error ?? 'Could not save menu item.');
        return;
      }
      setMenuModalOpen(false);
      await loadData();
    } finally {
      setDishBusy(false);
    }
  };

  const handleDeleteDish = async (id: string) => {
    setActionError('');
    const res = await fetch(`/api/menu?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      setActionError('Could not delete menu item.');
      return;
    }
    await loadData();
  };

  /* ---- Gallery WebP Compression Batch Upload (Max 15) ---- */
  const handleGalleryBatch = async (files: File[]) => {
    const remainingSlots = MAX_GALLERY_IMAGES - gallery.length;
    if (remainingSlots <= 0) {
      setActionError(`Gallery is at the ${MAX_GALLERY_IMAGES}-photo maximum. Delete an existing photo first.`);
      return;
    }
    setGalleryUploading(true);
    setActionError('');
    setGalleryProgress(`0/${Math.min(files.length, remainingSlots)}`);
    try {
      const { processAndUploadGalleryFiles } = await import('@/lib/gallery-media');
      const result = await processAndUploadGalleryFiles(files, {
        remainingSlots,
        category: galleryCategory,
        isHeroFirst: gallery.length === 0,
        caption: galleryCaption,
        onProgress: (done, total) => setGalleryProgress(`${done}/${total}`),
      });
      if (result.skippedCount > 0) {
        setActionError(`Uploaded ${result.uploaded.length} photo(s); ${result.skippedCount} skipped due to the 15-photo cap.`);
      }
      setGalleryCaption('');
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gallery upload failed.');
    } finally {
      setGalleryUploading(false);
      setGalleryProgress('');
    }
  };

  const handleToggleGalleryVisible = async (img: GalleryImage) => {
    await fetch('/api/gallery', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: img.id, is_visible: !img.is_visible }),
    });
    await loadData();
  };

  const handleDeleteGallery = async (id: string) => {
    await fetch(`/api/gallery?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadData();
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
          <span className="eyebrow">
            {authStep === 'credentials' ? 'STEP 1 OF 2 · FLOOR & KITCHEN CONTROL' : 'STEP 2 OF 2 · 2-FACTOR PIN'}
          </span>
          <h1>{authStep === 'credentials' ? 'Manager Sign In' : 'Enter Security PIN'}</h1>
          <p>
            {authStep === 'credentials'
              ? 'Enter your manager username and password to continue.'
              : 'Credentials verified. Now enter your manager PIN to unlock the dashboard.'}
          </p>
          {authStep === 'credentials' ? (
            <form className="manager-pin-form" onSubmit={handleCredentialsSubmit}>
              <input
                type="text"
                autoComplete="username"
                autoFocus
                required
                placeholder="Username"
                value={username}
                onChange={e => setUsername(e.target.value)}
              />
              <input
                type="password"
                autoComplete="current-password"
                required
                placeholder="Password"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
              <Button type="submit" disabled={authBusy}>
                {authBusy ? 'Verifying…' : 'Continue to PIN'}
              </Button>
            </form>
          ) : (
            <form className="manager-pin-form" onSubmit={handlePinSubmit}>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                required
                placeholder="Enter Manager PIN"
                value={pin}
                onChange={e => setPin(e.target.value)}
              />
              <Button type="submit" disabled={authBusy}>
                {authBusy ? 'Unlocking…' : 'Unlock Dashboard'}
              </Button>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setAuthStep('credentials');
                  setPin('');
                  setAuthError('');
                }}
              >
                Use different account
              </button>
            </form>
          )}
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
        <button
          type="button"
          className="manager-mobile-menu-btn"
          aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(o => !o)}
        >
          {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
        </button>

        <button
          type="button"
          className="wordmark manager-brand-home-btn"
          aria-label="Return to Live Orders"
          onClick={() => {
            setTab('orders');
            setSelectedTableFilter(null);
            setMobileNavOpen(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <Waves />
          <span>
            <strong>MAA</strong>
            <small>MANAGER DASHBOARD</small>
          </span>
        </button>

        <div className="manager-nav-tabs" role="tablist" aria-label="Manager sections">
          <button
            role="tab"
            aria-selected={tab === 'orders'}
            className={tab === 'orders' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('orders')}
          >
            Live Orders ({orders.filter(o => o.status === 'NEW' || o.status === 'RECEIVED' || o.status === 'PREPARING').length})
          </button>
          <button
            role="tab"
            aria-selected={tab === 'history'}
            className={tab === 'history' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('history')}
          >
            Paid History ({paidHistory.length})
          </button>
          <button
            role="tab"
            aria-selected={tab === 'tables'}
            className={tab === 'tables' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('tables')}
          >
            Tables &amp; QR ({activeTables.length})
          </button>
          <button
            role="tab"
            aria-selected={tab === 'menu'}
            className={tab === 'menu' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('menu')}
          >
            Menu &amp; Photos ({menuItems.length})
          </button>
          <button
            role="tab"
            aria-selected={tab === 'gallery'}
            className={tab === 'gallery' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('gallery')}
          >
            Gallery ({gallery.length})
          </button>
          <button
            role="tab"
            aria-selected={tab === 'team'}
            className={tab === 'team' ? 'manager-tab active' : 'manager-tab'}
            onClick={() => setTab('team')}
          >
            Team ({teamMembers.length})
          </button>
        </div>

        <div className="manager-header-actions">
          <Button variant="outline" size="sm" onClick={handleLogout} className="manager-lock-btn">
            <LogOut size={15} />
            <span>Lock</span>
          </Button>
        </div>
      </header>

      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div
              key="mgr-drawer-backdrop"
              className="manager-mobile-drawer-backdrop no-print"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              key="mgr-drawer-panel"
              className="manager-mobile-drawer no-print"
              aria-label="Mobile manager navigation"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            >
              <div className="manager-drawer-header">
                <div className="manager-drawer-brand">
                  <Waves size={22} />
                  <span>
                    <strong>MAA</strong>
                    <small>Manager Dashboard</small>
                  </span>
                </div>
                <button
                  type="button"
                  className="manager-drawer-close"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileNavOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="manager-drawer-items">
                {(
                  [
                    {
                      id: 'orders',
                      label: 'Live Orders',
                      count: orders.filter(
                        o => o.status === 'NEW' || o.status === 'RECEIVED' || o.status === 'PREPARING',
                      ).length,
                    },
                    { id: 'history', label: 'Paid History', count: paidHistory.length },
                    { id: 'tables', label: 'Tables & QR', count: activeTables.length },
                    { id: 'menu', label: 'Menu & Photos', count: menuItems.length },
                    { id: 'gallery', label: 'Gallery', count: gallery.length },
                    { id: 'team', label: 'Team', count: teamMembers.length },
                  ] as const
                ).map((item, idx) => (
                  <motion.button
                    key={item.id}
                    type="button"
                    className={tab === item.id ? 'manager-mobile-nav-item active' : 'manager-mobile-nav-item'}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.04 + idx * 0.03, duration: 0.18 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setTab(item.id);
                      setMobileNavOpen(false);
                    }}
                  >
                    <span>{item.label}</span>
                    <b>{item.count}</b>
                  </motion.button>
                ))}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="workspace no-print">
        {actionError && (
          <p className="form-error manager-alert" role="alert">
            {actionError}
          </p>
        )}

        {tab === 'orders' && (
          <div className="manager-orders-stack">
            {/* Dynamic Live Floor Radar */}
            <section className="workspace-panel">
              <div className="panel-title">
                <div>
                  <div className="floor-radar-heading-row">
                    <h2>Live Floor Radar</h2>
                    <span className="floor-summary-pill">
                      {floorSummary.occupiedCount} Occupied · {floorSummary.freeCount} Free ·{' '}
                      {formatInr(floorSummary.totalOpenBills)} Open
                    </span>
                  </div>
                  <p className="menu-footnote">
                    Click any table to filter tickets. Zero-polling Neon Realtime updates.
                  </p>
                </div>
                <div className="manager-table-buttons">
                  {selectedTableFilter !== null && (
                    <Button variant="outline" size="sm" onClick={() => setSelectedTableFilter(null)}>
                      Show All Tables
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setGroupByTable(g => !g)}>
                    {groupByTable ? 'Show Flat Feed' : 'Group by Table Master Tab'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void loadData()}>
                    <RefreshCw size={14} />
                    Sync
                  </Button>
                </div>
              </div>

              <div className="floor-radar-grid">
                {activeTables.map(t => {
                  const openList = openOrdersByTable.get(t.table_number) ?? [];
                  const occ = getTableOccupancy(openList);
                  const isSelected = selectedTableFilter === t.table_number;
                  const radarClass =
                    occ.occupancy === 'FREE'
                      ? 'free'
                      : occ.subStage === 'NEW'
                        ? 'radar-new'
                        : occ.subStage === 'KITCHEN'
                          ? 'radar-kitchen'
                          : 'radar-bill-due';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`floor-radar-cell ${radarClass} ${isSelected ? 'selected' : ''}`}
                      onClick={() =>
                        setSelectedTableFilter(curr =>
                          curr === t.table_number ? null : t.table_number,
                        )
                      }
                    >
                      <div className="radar-cell-top">
                        <strong>T{t.table_number}</strong>
                        <span className="radar-occ-tag">
                          {occ.occupancy === 'OCCUPIED' ? 'Occupied' : 'Free'}
                        </span>
                      </div>
                      {occ.occupancy === 'OCCUPIED' ? (
                        <span>
                          {occ.activeTicketCount > 1
                            ? `${occ.activeTicketCount} bills · ${formatInr(occ.unpaidTotalPaise)}`
                            : `${occ.stageLabel} · ${formatInr(occ.unpaidTotalPaise)}`}
                        </span>
                      ) : (
                        <span>Available</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Active Table Profiles */}
            {activeSessions.length > 0 && (
              <section className="workspace-panel">
                <div className="panel-title">
                  <div>
                    <h2>Active Table Profiles ({activeSessions.length})</h2>
                    <p className="menu-footnote">
                      Ephemeral dining tabs — live until the full bill is paid, then auto-archived.
                    </p>
                  </div>
                </div>
                <div className="manager-orders-grid">
                  {activeSessions.map(sess => {
                    const occ = getTableOccupancy(sess.orders);
                    const allServed = occ.subStage === 'BILL_DUE';
                    const isConfirming = confirmSettleTableId === `profile:${sess.table_id}`;
                    const mins = Math.max(
                      0,
                      Math.floor((Date.now() - new Date(sess.opened_at).getTime()) / 60000),
                    );
                    return (
                      <article key={sess.id} className="kitchen-order manager-ticket active-profile-ticket">
                        <div className="panel-title">
                          <div>
                            <h3>
                              Table {sess.table_number} · {sess.guest_name}
                            </h3>
                            <small className="ticket-time">
                              {sess.source} · Open {mins}m · {sess.orders.length} order(s)
                            </small>
                          </div>
                          <strong>Due {formatInr(sess.remaining_due_paise)}</strong>
                        </div>
                        <div className="profile-orders-mini-list">
                          {sess.orders.map(o => (
                            <div key={o.id} className="profile-order-mini-row">
                              <span>
                                <strong>{o.order_code}</strong> · {formatInr(o.total_amount)}
                              </span>
                              <span className={`order-status-pill ${o.status.toLowerCase()}`}>
                                {getOrderStatusLabel(o.status)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="ticket-actions">
                          <Button
                            size="sm"
                            disabled={!allServed}
                            onClick={() => {
                              if (!isConfirming) {
                                setConfirmSettleTableId(`profile:${sess.table_id}`);
                                return;
                              }
                              setConfirmSettleTableId(null);
                              void handleSettleTable(sess.table_id);
                            }}
                          >
                            <Check size={14} />
                            {allServed
                              ? isConfirming
                                ? 'Confirm Paid & Close?'
                                : `Mark Full Bill Paid & Close Profile (${formatInr(sess.remaining_due_paise)})`
                              : `${occ.stageLabel} · Serve All First`}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Table Master Tabs (Multi-guest grouping) */}
            {groupByTable && tableMasterTabs.length > 0 && (
              <section className="workspace-panel">
                <div className="panel-title">
                  <div>
                    <h2>Table Master Tabs</h2>
                    <p className="menu-footnote">
                      Combined open orders for multi-guest tables.
                    </p>
                  </div>
                </div>
                <div className="manager-orders-grid">
                  {tableMasterTabs.map(tabGroup => (
                    <article key={tabGroup.tableNumber} className="kitchen-order manager-ticket">
                      <div className="panel-title">
                        <div>
                          <h3>Table {tabGroup.tableNumber} Master Tab</h3>
                          <small>{tabGroup.orders.length} active guest order(s)</small>
                        </div>
                        <strong>{formatInr(tabGroup.grandTotal)}</strong>
                      </div>
                      <div className="master-tab-orders">
                        {tabGroup.orders.map(o => (
                          <OrderCheckStubCard
                            key={o.id}
                            order={o}
                            mode="manager"
                            isPulsing={Boolean(pulsingOrderIds[o.id])}
                            confirmingTarget={
                              confirmingAction?.orderId === o.id ? confirmingAction.target : null
                            }
                            onRequestConfirm={(orderId, target) =>
                              setConfirmingAction({ orderId, target })
                            }
                            onAdvanceStatus={(orderId, nextStage) =>
                              void handleOrderStatus(orderId, nextStage)
                            }
                            onCancelOrder={(orderId, reason) =>
                              void handleOrderStatus(orderId, 'CANCELLED', reason)
                            }
                          />
                        ))}
                      </div>
                      <div className="ticket-actions">
                        {(() => {
                          const occ = getTableOccupancy(tabGroup.orders);
                          const allServed = occ.subStage === 'BILL_DUE';
                          const isConfirming = confirmSettleTableId === tabGroup.tableId;
                          return (
                            <Button
                              size="sm"
                              disabled={!allServed}
                              onClick={() => {
                                if (!isConfirming) {
                                  setConfirmSettleTableId(tabGroup.tableId);
                                  return;
                                }
                                setConfirmSettleTableId(null);
                                void handleSettleTable(tabGroup.tableId);
                              }}
                            >
                              <Check size={14} />
                              {allServed
                                ? isConfirming
                                  ? 'Confirm Paid & Free?'
                                  : `Mark All Paid & Free Table (${formatInr(tabGroup.grandTotal)})`
                                : `${occ.stageLabel} · Serve All First`}
                            </Button>
                          );
                        })()}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Live Individual Tickets */}
            <section className="workspace-panel">
              <div className="panel-title">
                <div>
                  <h2>
                    All Order Tickets
                    {selectedTableFilter !== null ? ` · Table ${selectedTableFilter}` : ''}
                  </h2>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <p className="panel-empty">
                  No QR table orders yet. Scan any table QR code to place a live test order.
                </p>
              ) : (
                <div className="manager-orders-grid">
                  {filteredOrders.map(order => (
                    <OrderCheckStubCard
                      key={order.id}
                      order={order}
                      mode="manager"
                      isPulsing={Boolean(pulsingOrderIds[order.id])}
                      confirmingTarget={
                        confirmingAction?.orderId === order.id ? confirmingAction.target : null
                      }
                      onRequestConfirm={(orderId, target) =>
                        setConfirmingAction({ orderId, target })
                      }
                      onAdvanceStatus={(orderId, nextStage) =>
                        void handleOrderStatus(orderId, nextStage)
                      }
                      onCancelOrder={(orderId, reason) =>
                        void handleOrderStatus(orderId, 'CANCELLED', reason)
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'tables' && (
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
                const occ = getTableOccupancy(openOrdersByTable.get(t.table_number) ?? []);
                const openCount = occ.activeTicketCount || (t.open_orders_count ?? 0);
                return (
                  <article
                    key={t.id}
                    className={`manager-table-card ${!t.is_active ? 'inactive' : ''} ${
                      archived ? 'archived' : ''
                    }`}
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
                      <span
                        className={`occupancy-pill ${
                          archived
                            ? 'archived'
                            : openCount > 0
                              ? `occupied ${occ.subStage?.toLowerCase() ?? 'bill_due'}`
                              : 'free'
                        }`}
                      >
                        {archived
                          ? 'Archived'
                          : openCount > 0
                            ? `Occupied · ${occ.stageLabel} (${openCount})`
                            : t.is_active
                              ? 'Free'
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

        {tab === 'menu' && (
          <section className="workspace-panel">
            <div className="panel-title">
              <div>
                <h2>Menu &amp; Dish Photos</h2>
                <p className="menu-footnote">
                  Uploaded photos are compressed in-browser to WebP (max 800px @ 0.75) and stored in Neon Object Storage.
                </p>
              </div>
              <Button onClick={openNewDishModal}>
                <Plus size={15} />
                Add Dish
              </Button>
            </div>

            <div className="manager-tables-grid">
              {menuItems.map(item => (
                <article key={item.id} className="manager-table-card">
                  <div className="menu-admin-row">
                    {item.image_url && (
                      <img src={item.image_url} alt={item.name} className="menu-admin-thumb" />
                    )}
                    <div>
                      <h3>{item.name}</h3>
                      <p className="menu-footnote">
                        {formatInr(item.price)} · {item.category} ·{' '}
                        {item.is_veg ? 'Veg' : 'Non-Veg'} ·{' '}
                        {item.is_available ? 'Available' : 'Hidden'}
                      </p>
                    </div>
                  </div>
                  <div className="manager-table-actions">
                    <Button variant="outline" size="sm" onClick={() => openEditDishModal(item)}>
                      <Edit3 size={14} />
                      Edit / Photo
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDeleteDish(item.id)}
                    >
                      <Trash2 size={14} />
                      Delete
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === 'gallery' && (
          <section
            className="workspace-panel space-y-4"
            onPaste={e => {
              const items = Array.from(e.clipboardData?.items ?? []);
              const pasted = items
                .filter(it => it.type.startsWith('image/'))
                .map(it => it.getAsFile())
                .filter((f): f is File => Boolean(f));
              if (pasted.length > 0) {
                e.preventDefault();
                void handleGalleryBatch(pasted);
              }
            }}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const dropped = Array.from(e.dataTransfer?.files ?? []).filter(f =>
                f.type.startsWith('image/'),
              );
              if (dropped.length > 0) void handleGalleryBatch(dropped);
            }}
          >
            <div className="panel-title manager-tables-toolbar">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2>Restaurant Gallery</h2>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      gallery.length >= MAX_GALLERY_IMAGES
                        ? 'bg-[#faebd0] text-[#8A5006]'
                        : 'maa-recessed-mint text-[#056B56]'
                    }`}
                  >
                    {gallery.length} / {MAX_GALLERY_IMAGES} Photos
                  </span>
                </div>
                <p className="menu-footnote">
                  Paste (Ctrl+V), drag &amp; drop, or select up to 15 photos. Auto-resized (1400px hero /
                  1080px tiles) &amp; compressed to WebP (&le;350 KB) with 24px blur placeholders.
                </p>
              </div>
              <div className="manager-table-buttons">
                <input
                  className="gallery-caption-input"
                  placeholder="Optional caption..."
                  value={galleryCaption}
                  onChange={e => setGalleryCaption(e.target.value)}
                />
                <Select
                  value={galleryCategory}
                  onValueChange={v => setGalleryCategory(v as 'AMBIENCE' | 'DISHES')}
                >
                  <SelectTrigger aria-label="Gallery category" style={{ width: '140px' }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AMBIENCE">Ambience</SelectItem>
                    <SelectItem value="DISHES">Dishes</SelectItem>
                  </SelectContent>
                </Select>
                <label
                  className="upload-btn-label"
                  style={
                    gallery.length >= MAX_GALLERY_IMAGES
                      ? { opacity: 0.55, pointerEvents: 'none' }
                      : undefined
                  }
                >
                  <ImagePlus size={15} />
                  {galleryUploading
                    ? `Compressing & Uploading (${galleryProgress})…`
                    : gallery.length >= MAX_GALLERY_IMAGES
                      ? '15 / 15 Cap Reached'
                      : 'Upload / Drop Photos'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={galleryUploading || gallery.length >= MAX_GALLERY_IMAGES}
                    hidden
                    onChange={e => {
                      const files = Array.from(e.target.files ?? []);
                      if (files.length > 0) void handleGalleryBatch(files);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            {gallery.length === 0 ? (
              <p className="panel-empty">No gallery photos uploaded yet.</p>
            ) : (
              <div className="manager-tables-grid">
                {gallery.map(img => (
                  <article key={img.id} className="manager-table-card">
                    <img
                      src={img.image_url}
                      alt={img.caption || 'Gallery photo'}
                      className="gallery-admin-preview"
                      style={
                        img.blur_placeholder
                          ? { backgroundImage: `url(${img.blur_placeholder})`, backgroundSize: 'cover' }
                          : undefined
                      }
                    />
                    <p className="menu-footnote">
                      {img.caption || 'No caption'} · {img.width}×{img.height} ·{' '}
                      {img.is_visible ? 'Visible' : 'Hidden'}
                    </p>
                    <div className="manager-table-actions">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleToggleGalleryVisible(img)}
                      >
                        {img.is_visible ? 'Hide' : 'Show'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDeleteGallery(img.id)}
                      >
                        <Trash2 size={14} />
                        Delete
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'history' && (
          <section className="workspace-panel">
            <div className="panel-title">
              <div>
                <h2>Paid Table Profiles History</h2>
                <p className="menu-footnote">
                  Completed dining sessions automatically archived once the full bill was paid.
                </p>
              </div>
            </div>
            {paidHistory.length === 0 ? (
              <p className="panel-empty">No settled table profiles yet.</p>
            ) : (
              <div className="manager-orders-grid">
                {paidHistory.map(item => (
                  <article key={item.id} className="kitchen-order manager-ticket paid">
                    <div className="panel-title">
                      <div>
                        <strong>
                          Table {item.table_number} · {item.guest_name}
                        </strong>
                        <small className="ticket-time">
                          {' '}
                          · {item.source} · {item.order_count} order(s)
                        </small>
                      </div>
                      <span className="order-status-pill paid">Paid</span>
                    </div>
                    <div className="history-meta-row">
                      <small>Opened: {new Date(item.opened_at).toLocaleString()}</small>
                      <small>Closed: {new Date(item.closed_at).toLocaleString()}</small>
                    </div>
                    <div className="history-total-row">
                      <span>Total Paid</span>
                      <strong>{formatInr(item.total_paid_paise)}</strong>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'team' && (
          <section className="workspace-panel space-y-6">
            <div className="panel-title">
              <div>
                <h2>Owner, Chefs &amp; Dining Team</h2>
                <p className="menu-footnote">
                  Manage who appears on the About Us page. Photos are compressed to WebP (800px) in
                  your browser and stored in Neon Object Storage.
                </p>
              </div>
            </div>

            <form
              className="maa-recessed p-4 sm:p-5 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              onSubmit={async e => {
                e.preventDefault();
                if (!teamForm.name.trim() || !teamForm.role_title.trim()) return;
                setTeamBusy(true);
                setActionError('');
                try {
                  const payload = {
                    name: teamForm.name.trim(),
                    role_title: teamForm.role_title.trim(),
                    group_type: teamForm.group_type,
                    bio_or_specialty: teamForm.bio_or_specialty.trim() || null,
                    sort_order: Number(teamForm.sort_order) || 0,
                    is_visible: teamForm.is_visible,
                  };
                  const res = await fetch(
                    teamForm.id ? `/api/team/${teamForm.id}` : '/api/team',
                    {
                      method: teamForm.id ? 'PATCH' : 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(payload),
                    },
                  );
                  if (!res.ok) {
                    const err = (await res.json().catch(() => ({}))) as { error?: string };
                    throw new Error(err.error || 'Could not save team member.');
                  }
                  setTeamForm({
                    id: null,
                    name: '',
                    role_title: '',
                    group_type: 'CHEF',
                    bio_or_specialty: '',
                    sort_order: '0',
                    is_visible: true,
                  });
                  await loadData();
                } catch (err) {
                  setActionError(err instanceof Error ? err.message : 'Save failed.');
                } finally {
                  setTeamBusy(false);
                }
              }}
            >
              <label className="text-xs font-medium text-[#52645E] space-y-1">
                <span>Full Name</span>
                <input
                  required
                  value={teamForm.name}
                  onChange={e => setTeamForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Chef Ramesh Sahoo"
                  className="w-full rounded-xl border border-[#d9d0c0] bg-white px-3 py-2 text-sm text-[#10231C]"
                />
              </label>
              <label className="text-xs font-medium text-[#52645E] space-y-1">
                <span>Role / Title</span>
                <input
                  required
                  value={teamForm.role_title}
                  onChange={e => setTeamForm(f => ({ ...f, role_title: e.target.value }))}
                  placeholder="e.g. Head Chef"
                  className="w-full rounded-xl border border-[#d9d0c0] bg-white px-3 py-2 text-sm text-[#10231C]"
                />
              </label>
              <label className="text-xs font-medium text-[#52645E] space-y-1">
                <span>Group</span>
                <select
                  value={teamForm.group_type}
                  onChange={e =>
                    setTeamForm(f => ({ ...f, group_type: e.target.value as TeamMemberGroup }))
                  }
                  className="w-full rounded-xl border border-[#d9d0c0] bg-white px-3 py-2 text-sm text-[#10231C]"
                >
                  <option value="OWNER">Owner &amp; Host</option>
                  <option value="CHEF">Chef</option>
                  <option value="STAFF">Dining Staff</option>
                </select>
              </label>
              <label className="text-xs font-medium text-[#52645E] space-y-1">
                <span>Display Order</span>
                <input
                  type="number"
                  value={teamForm.sort_order}
                  onChange={e => setTeamForm(f => ({ ...f, sort_order: e.target.value }))}
                  className="w-full rounded-xl border border-[#d9d0c0] bg-white px-3 py-2 text-sm text-[#10231C]"
                />
              </label>
              <label className="text-xs font-medium text-[#52645E] space-y-1 sm:col-span-2 lg:col-span-3">
                <span>Welcome Note / Culinary Specialty</span>
                <input
                  value={teamForm.bio_or_specialty}
                  onChange={e => setTeamForm(f => ({ ...f, bio_or_specialty: e.target.value }))}
                  placeholder="e.g. Coastal fish curries, prawn masala, and traditional Odia thalis."
                  className="w-full rounded-xl border border-[#d9d0c0] bg-white px-3 py-2 text-sm text-[#10231C]"
                />
              </label>
              <div className="flex items-end gap-2">
                <Button type="submit" disabled={teamBusy} className="flex-1 min-h-[40px]">
                  <Plus size={15} />
                  <span>{teamForm.id ? 'Update Member' : 'Add Member'}</span>
                </Button>
                {teamForm.id && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setTeamForm({
                        id: null,
                        name: '',
                        role_title: '',
                        group_type: 'CHEF',
                        bio_or_specialty: '',
                        sort_order: '0',
                        is_visible: true,
                      })
                    }
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {teamMembers.map(member => (
                <article key={member.id} className="maa-card-md p-4 flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <div className="h-20 w-16 shrink-0 overflow-hidden rounded-t-full rounded-b-xl bg-[#efe8dc] border border-white flex items-center justify-center">
                      {member.image_url ? (
                        <img
                          src={member.image_url}
                          alt={member.name}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <span className="text-xs font-semibold text-[#7D6640]">No Photo</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="maa-recessed-sand px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider text-[#8B6A37]">
                          {member.group_type}
                        </span>
                        <span className="text-[11px] text-[#64756F]">
                          {member.is_visible ? 'Visible' : 'Hidden'}
                        </span>
                      </div>
                      <h3 className="font-serif text-lg font-medium text-[#10231C] truncate">
                        {member.name}
                      </h3>
                      <p className="text-xs font-medium text-[#056B56]">{member.role_title}</p>
                    </div>
                  </div>

                  {member.bio_or_specialty && (
                    <p className="text-xs text-[#52645E] line-clamp-2">{member.bio_or_specialty}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="maa-pod px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer inline-flex items-center gap-1.5">
                      <Upload size={13} />
                      <span>
                        {teamUploadingId === member.id ? 'Uploading...' : 'Portrait'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={teamUploadingId === member.id}
                        onChange={async e => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setTeamUploadingId(member.id);
                          setActionError('');
                          try {
                            const uploaded = await uploadCompressedWebP(file, 'team');
                            const res = await fetch(`/api/team/${member.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                image_url: uploaded.image_url,
                                storage_key: uploaded.storage_key,
                                blur_placeholder: uploaded.blur_placeholder ?? null,
                              }),
                            });
                            if (!res.ok) throw new Error('Failed to save portrait.');
                            await loadData();
                          } catch (err) {
                            setActionError(
                              err instanceof Error ? err.message : 'Portrait upload failed.',
                            );
                          } finally {
                            setTeamUploadingId(null);
                          }
                        }}
                      />
                    </label>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setTeamForm({
                          id: member.id,
                          name: member.name,
                          role_title: member.role_title,
                          group_type: member.group_type,
                          bio_or_specialty: member.bio_or_specialty ?? '',
                          sort_order: String(member.sort_order),
                          is_visible: member.is_visible,
                        })
                      }
                    >
                      <Edit3 size={13} />
                      <span>Edit</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/team/${member.id}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ is_visible: !member.is_visible }),
                        });
                        await loadData();
                      }}
                    >
                      {member.is_visible ? 'Hide' : 'Show'}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/team/${member.id}`, { method: 'DELETE' });
                        await loadData();
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </article>
              ))}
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
              <input maxLength={60} value={editLabel} onChange={e => setEditLabel(e.target.value)} />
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

      {/* Menu Dish Modal with Browser WebP Compression */}
      <Dialog open={menuModalOpen} onOpenChange={setMenuModalOpen}>
        <DialogContent className="order-dialog">
          <DialogTitle className="cart-title">{editingMenuId ? 'Edit Dish' : 'Add Dish'}</DialogTitle>
          <DialogDescription>
            Photos are compressed in your browser to WebP (800px @ 0.75) and uploaded directly to Neon Object Storage.
          </DialogDescription>
          <form className="dish-form" onSubmit={handleSaveDish}>
            <label>
              Dish Name *
              <input required value={dishName} onChange={e => setDishName(e.target.value)} />
            </label>
            <label>
              Category
              <Select
                value={dishCategory}
                onValueChange={v => setDishCategory(v as NeonMenuItem['category'])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Indian Main Course Non-Veg">Indian Main Course Non-Veg</SelectItem>
                  <SelectItem value="Non-Veg Tandoor Items">Non-Veg Tandoor Items</SelectItem>
                  <SelectItem value="Soup">Soup</SelectItem>
                  <SelectItem value="Chinese Rice Items">Chinese Rice Items</SelectItem>
                  <SelectItem value="Chinese Main Course (Noodles)">Chinese Main Course (Noodles)</SelectItem>
                  <SelectItem value="Chinese Starters (Veg)">Chinese Starters (Veg)</SelectItem>
                  <SelectItem value="Indian Starter Veg">Indian Starter Veg</SelectItem>
                  <SelectItem value="Indian Main Course Veg">Indian Main Course Veg</SelectItem>
                  <SelectItem value="Sea Food & Fish">Sea Food &amp; Fish</SelectItem>
                  <SelectItem value="Chinese Non-Veg Starters">Chinese Non-Veg Starters</SelectItem>
                  <SelectItem value="Thali Items">Thali Items</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label>
              Portion
              <input value={dishPortion} onChange={e => setDishPortion(e.target.value)} />
            </label>
            <label>
              Price (₹) *
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={dishPriceRs}
                onChange={e => setDishPriceRs(e.target.value)}
              />
            </label>
            <label>
              Description
              <textarea
                rows={2}
                value={dishDesc}
                onChange={e => setDishDesc(e.target.value)}
              />
            </label>
            <label className="upload-btn-label" style={{ marginTop: '8px' }}>
              <Upload size={14} />
              {dishUploading ? 'Compressing & Uploading WebP…' : 'Upload Dish Photo (WebP)'}
              <input
                type="file"
                accept="image/*"
                disabled={dishUploading}
                hidden
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) void handleDishPhotoUpload(f);
                  e.currentTarget.value = '';
                }}
              />
            </label>
            {dishImageUrl && (
              <img src={dishImageUrl} alt="Dish preview" className="menu-admin-thumb" style={{ marginTop: '8px' }} />
            )}
            <label className="checkbox-label">
              <input type="checkbox" checked={dishVeg} onChange={e => setDishVeg(e.target.checked)} />
              Vegetarian
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={dishAvailable}
                onChange={e => setDishAvailable(e.target.checked)}
              />
              Available to order
            </label>
            {dishError && (
              <p className="form-error" role="alert">
                {dishError}
              </p>
            )}
            <div className="form-actions">
              <Button type="submit" disabled={dishBusy || dishUploading}>
                {dishBusy ? 'Saving…' : 'Save Dish'}
              </Button>
              <Button variant="outline" type="button" onClick={() => setMenuModalOpen(false)}>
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
              {qrCardUrl ? (
                <img
                  src={qrCardUrl}
                  alt={`Printable QR Card for Table ${qrModal.table.table_number}`}
                  className="qr-luxury-preview"
                />
              ) : (
                <div
                  className="qr-svg-frame"
                  aria-label={`QR code for Table ${qrModal.table.table_number}`}
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              )}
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
              <div key={t.id} className="print-qr-card luxury-print-card">
                {printSvgs[t.id] ? (
                  <img
                    src={printSvgs[t.id]}
                    alt={`Table ${t.table_number} QR Card`}
                    className="print-luxury-card-img"
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
