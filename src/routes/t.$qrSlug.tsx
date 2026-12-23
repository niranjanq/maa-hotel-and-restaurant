import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Globe2,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  UserCheck,
  Waves,
  X,
} from 'lucide-react';
import { CustomModal } from '@/components/custom-modal';
import { OrderSuccessLottie } from '@/components/lottie-animations';
import { MenuCategoryBar } from '@/components/MenuCategoryBar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ActiveTableProfilePanel, useActiveTableProfile } from '@/components/active-table-profile';
import { LiveOrderTracker, type TrackedOrderRef } from '@/components/live-order-tracker';
import { getIstScheduleStatus } from '@/lib/ist-schedule';
import type { QrOrderWithItems, TableSessionSummary } from '@/lib/qr-types';
import { saveStoredTableProfile } from '@/lib/table-profile-storage';
import {
  cartTotal,
  changeQuantity,
  copy,
  itemDescription,
  itemName,
  itemPhoto,
  money,
  type Language,
  type MenuItem,
} from '@/lib/restaurant';

const DINER_SESSION_KEY = 'maa_diner_session_v1';
const MENU_CACHE_KEY = 'maa_menu_cache_v2';
const ACTIVE_ORDERS_TTL_MS = 3 * 60 * 60 * 1000;
const DINER_TTL_MS = 2 * 60 * 60 * 1000;

function readTrackedOrders(qrSlug: string): TrackedOrderRef[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`maa_active_orders_${qrSlug}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TrackedOrderRef[];
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - ACTIVE_ORDERS_TTL_MS;
    return parsed.filter(o => o.orderId && o.trackingToken && o.createdAt > cutoff);
  } catch {
    return [];
  }
}

function writeTrackedOrders(qrSlug: string, list: TrackedOrderRef[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`maa_active_orders_${qrSlug}`, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

interface DinerSession {
  name: string;
  email: string;
  qr_slug: string;
  table_number: number;
  expires_at: number;
}

interface TableInfo {
  table_number: number;
  label: string;
  capacity: number | null;
  qr_slug: string;
}

export const Route = createFileRoute('/t/$qrSlug')({
  head: () => ({
    meta: [
      { title: 'Table Order | Maa Hotel & Restaurant' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: TableOrderPage,
});

function slugifyCategory(cat: string): string {
  return `cat-${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

function readDinerSession(qrSlug: string): DinerSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DINER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DinerSession;
    if (
      parsed.qr_slug === qrSlug &&
      typeof parsed.name === 'string' &&
      parsed.name.trim().length > 0 &&
      typeof parsed.expires_at === 'number' &&
      parsed.expires_at > Date.now()
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveDinerSession(session: DinerSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(DINER_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

function readCachedMenu(): MenuItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MENU_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MenuItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedMenu(items: MenuItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MENU_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function TableOrderPage() {
  const { qrSlug } = Route.useParams();
  const [lang, setLang] = useState<Language>('en');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'nonveg'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryIndexOpen, setCategoryIndexOpen] = useState(false);
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [invalidReason, setInvalidReason] = useState('');
  const [table, setTable] = useState<TableInfo | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [offlineFallback, setOfflineFallback] = useState(false);

  // Micro-gate state
  const [diner, setDiner] = useState<DinerSession | null>(null);
  const [gateOpen, setGateOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [gateError, setGateError] = useState('');

  // Cart & order state
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [istSchedule, setIstSchedule] = useState(() => getIstScheduleStatus());

  useEffect(() => {
    const id = window.setInterval(() => setIstSchedule(getIstScheduleStatus()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<QrOrderWithItems | null>(null);
  const [trackedOrders, setTrackedOrders] = useState<TrackedOrderRef[]>(() => readTrackedOrders(qrSlug));
  const { profile: activeProfile, justSettled, refresh: refreshTableProfile, dismissSettled } = useActiveTableProfile(() => {
    setTrackedOrders([]);
    writeTrackedOrders(qrSlug, []);
  });

  const c = copy[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setInvalidReason('');
      setOfflineFallback(false);
      try {
        const res = await fetch(`/api/t/${encodeURIComponent(qrSlug)}`);
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          if (!active) return;
          setInvalidReason(payload?.error ?? 'This table QR is no longer active—please ask your server.');
          setTable(null);
          return;
        }
        const data = (await res.json()) as {
          table: TableInfo;
          menu: MenuItem[];
          activeSession?: {
            id: string;
            session_token: string;
            guest_name: string;
            table_number: number;
            opened_at: string;
          } | null;
        };
        if (!active) return;
        setTable(data.table);
        setMenu(data.menu);
        writeCachedMenu(data.menu);
        if (data.activeSession) {
          saveStoredTableProfile({
            sessionId: data.activeSession.id,
            sessionToken: data.activeSession.session_token,
            tableNumber: data.activeSession.table_number,
            qrSlug,
            guestName: data.activeSession.guest_name,
            savedAt: Date.now(),
          });
        }

        const existing = readDinerSession(qrSlug);
        if (existing) {
          setDiner(existing);
          setNameInput(existing.name);
          setEmailInput(existing.email);
          setGateOpen(false);
        } else {
          setDiner(null);
          setGateOpen(true);
        }
      } catch {
        if (!active) return;
        const cached = readCachedMenu();
        if (cached.length > 0) {
          setMenu(cached);
          setOfflineFallback(true);
          const existing = readDinerSession(qrSlug);
          if (existing) {
            setTable({ table_number: existing.table_number, label: '', capacity: null, qr_slug: qrSlug });
            setDiner(existing);
            setGateOpen(false);
          } else {
            setInvalidReason('Unable to verify table right now. Please check your connection or ask your server.');
          }
        } else {
          setInvalidReason('Unable to load menu. Please check your connection or ask your server.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [qrSlug]);

  const availableMenu = useMemo(() => menu.filter(item => item.available), [menu]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableMenu.filter(item => {
      if (dietFilter === 'veg' && !item.vegetarian) return false;
      if (dietFilter === 'nonveg' && item.vegetarian) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (q) {
        const hay = `${item.name_en} ${item.category} ${item.portion ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [availableMenu, dietFilter, selectedCategory, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of availableMenu) {
      if (dietFilter === 'veg' && !item.vegetarian) continue;
      if (dietFilter === 'nonveg' && item.vegetarian) continue;
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([category, count]) => ({ category, count }));
  }, [availableMenu, dietFilter]);

  const groupedSections = useMemo(() => {
    const groups = new Map<string, MenuItem[]>();
    for (const item of filteredMenu) {
      const arr = groups.get(item.category) ?? [];
      arr.push(item);
      groups.set(item.category, arr);
    }
    return Array.from(groups.entries()).map(([category, items]) => ({ category, items }));
  }, [filteredMenu]);

  const count = useMemo(() => menu.reduce((sum, item) => sum + (cart[item.id] ?? 0), 0), [menu, cart]);
  const total = useMemo(() => cartTotal(menu, cart), [menu, cart]);

  const jumpToCategory = (cat: string) => {
    setSelectedCategory('all');
    setCategoryIndexOpen(false);
    setTimeout(() => {
      document.getElementById(slugifyCategory(cat))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleGateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    const trimmedEmail = emailInput.trim();
    if (!trimmedName) {
      setGateError('Please enter your name so our kitchen knows who is ordering.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setGateError('Please enter a valid email address, or leave it blank.');
      return;
    }
    if (!table) return;
    const session: DinerSession = {
      name: trimmedName,
      email: trimmedEmail,
      qr_slug: qrSlug,
      table_number: table.table_number,
      expires_at: Date.now() + DINER_TTL_MS,
    };
    saveDinerSession(session);
    setDiner(session);
    setGateError('');
    setGateOpen(false);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!diner) {
      setCartOpen(false);
      setGateOpen(true);
      return;
    }
    const items = menu
      .filter(i => (cart[i.id] ?? 0) > 0)
      .map(i => ({ menu_item_id: i.id, quantity: cart[i.id] ?? 0 }));
    if (items.length === 0) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qr_slug: qrSlug,
          customer_name: diner.name,
          customer_email: diner.email,
          source: 'QR',
          items,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        order?: QrOrderWithItems;
        tracking_token?: string;
        session?: TableSessionSummary;
        error?: string;
      } | null;
      if (!res.ok || !payload?.order) {
        setSubmitError(payload?.error ?? 'Could not place order. Please try again.');
        return;
      }
      saveDinerSession({ ...diner, expires_at: Date.now() + DINER_TTL_MS });
      if (payload.session) {
        saveStoredTableProfile({
          sessionId: payload.session.id,
          sessionToken: payload.session.session_token,
          tableNumber: payload.session.table_number,
          qrSlug,
          guestName: payload.session.guest_name,
          savedAt: Date.now(),
        });
      }
      const token = payload.tracking_token || payload.order.tracking_token || '';
      if (token) {
        const nextTracked: TrackedOrderRef[] = [
          {
            orderId: payload.order.id,
            orderCode: payload.order.order_code,
            trackingToken: token,
            createdAt: Date.now(),
          },
          ...trackedOrders.filter(o => o.orderId !== payload.order!.id),
        ];
        setTrackedOrders(nextTracked);
        writeTrackedOrders(qrSlug, nextTracked);
      }
      setCart({});
      setReceipt(payload.order);
    } catch {
      setSubmitError('Network error while sending order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="service-message">
        <Waves size={40} />
        <h1>Setting your table…</h1>
        <p>Checking table QR and loading today&apos;s fresh menu.</p>
      </main>
    );
  }

  if (invalidReason || !table) {
    return (
      <main className="service-message">
        <QrCode size={42} />
        <h1>This table QR is no longer active—please ask your server</h1>
        <p>{invalidReason}</p>
        <Link to="/" className="primary-button">
          View main restaurant site
          <ArrowRight size={17} />
        </Link>
      </main>
    );
  }

  return (
    <div className="restaurant-page">
      <header className="site-header qr-site-header">
        <Link to="/" className="wordmark" aria-label="Maa Hotel and Restaurant home">
          <span className="brand-symbol">
            <Waves size={28} />
          </span>
          <span>
            <strong>MAA</strong>
            <small>Hotel and Restaurant</small>
          </span>
        </Link>

        <div className="qr-table-pill" aria-label={`Ordering for Table ${table.table_number}`}>
          <QrCode size={15} />
          <strong>Table {table.table_number}</strong>
          {table.label && <span>· {table.label}</span>}
        </div>

        <div className="header-actions">
          <Globe2 className="language-icon" size={17} />
          <Select value={lang} onValueChange={v => setLang(v as Language)}>
            <SelectTrigger aria-label="Language" className="language-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="hi">हिन्दी</SelectItem>
              <SelectItem value="or">ଓଡ଼ିଆ</SelectItem>
            </SelectContent>
          </Select>
          <button
            className="header-cart"
            onClick={() => {
              setSubmitError('');
              setReceipt(null);
              refreshTableProfile();
              setCartOpen(true);
            }}
          >
            <ShoppingBag size={17} />
            <span>{c.order}</span>
            {activeProfile && <span className="header-cart-tab-dot" aria-label="Active table tab" />}
            <b>{count}</b>
          </button>
        </div>
      </header>

      <main className="qr-main">
        <section className="qr-banner">
          <div>
            <span className="eyebrow">
              TABLE {table.table_number}
              {table.label ? ` · ${table.label.toUpperCase()}` : ''}
            </span>
            <h1>{c.title}</h1>
            <p>
              {availableMenu.length} dishes freshly prepared to order.
            </p>
          </div>
          {diner && (
            <div className="qr-diner-badge">
              <UserCheck size={16} />
              <span>
                Ordering as <strong>{diner.name}</strong>
              </span>
              <button
                type="button"
                className="qr-switch-link"
                onClick={() => {
                  setGateError('');
                  setGateOpen(true);
                }}
              >
                Switch
              </button>
            </div>
          )}
        </section>

        {offlineFallback && (
          <p className="qr-offline-banner" role="status">
            Showing cached menu for spotty reception. Reconnect to send your order.
          </p>
        )}

        {justSettled && !activeProfile && (
          <ActiveTableProfilePanel
            profile={null}
            justSettled={justSettled}
            onDismissSettled={dismissSettled}
            onAddMoreDishes={() => {
              document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
            }}
          />
        )}

        {!activeProfile && !justSettled && (
          <LiveOrderTracker
            orders={trackedOrders}
            onOrderMore={() => {
              document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
            }}
            onDismiss={orderId => {
              const next = trackedOrders.filter(o => o.orderId !== orderId);
              setTrackedOrders(next);
              writeTrackedOrders(qrSlug, next);
            }}
          />
        )}

        {/* Sticky Search + Diet Filter + Category Jump Bar */}
        <div className="menu-sticky-controls">
          <div className="menu-search-row">
            <div className="menu-search-box">
              <Search size={16} />
              <input
                type="search"
                placeholder="Search 145 dishes (e.g. Handi, Pomfret, Thali, Noodles)..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                aria-label="Search menu dishes"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear-btn"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="diet-pills" role="group" aria-label="Dietary filter">
              <button
                type="button"
                className={dietFilter === 'all' ? 'diet-pill active' : 'diet-pill'}
                onClick={() => setDietFilter('all')}
              >
                All ({availableMenu.length})
              </button>
              <button
                type="button"
                className={dietFilter === 'veg' ? 'diet-pill active' : 'diet-pill'}
                onClick={() => setDietFilter('veg')}
              >
                <span className="diet-dot veg" /> Veg Only
              </button>
              <button
                type="button"
                className={dietFilter === 'nonveg' ? 'diet-pill active' : 'diet-pill'}
                onClick={() => setDietFilter('nonveg')}
              >
                <span className="diet-dot nonveg" /> Non-Veg
              </button>
            </div>
          </div>

          <MenuCategoryBar
            categories={categoryCounts.map(item => ({ name: item.category, count: item.count }))}
            totalCount={availableMenu.length}
            selectedCategory={selectedCategory}
            allLabel="All dishes"
            onSelectCategory={catKey =>
              setSelectedCategory(curr => (catKey === 'all' || curr === catKey ? 'all' : catKey))
            }
          />
        </div>

        <section className="menu-section page-section qr-menu-section" id="menu">
          {groupedSections.length === 0 ? (
            <p className="empty-category">No dishes match your search or filter.</p>
          ) : (
            groupedSections.map(section => (
              <div
                key={section.category}
                id={slugifyCategory(section.category)}
                className="menu-category-group"
              >
                <div className="category-section-header">
                  <h2>{section.category}</h2>
                  <span>{section.items.length} items</span>
                </div>
                <div className="food-grid">
                  {section.items.map(item => (
                    <article className="food-card" key={item.id}>
                      <div
                        className="food-image-wrap food-card-trigger"
                        onClick={() => setSelectedDish(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedDish(item);
                          }
                        }}
                        aria-label={`View details for ${itemName(item, lang)}`}
                      >
                        <img
                          src={itemPhoto(item)}
                          alt={itemName(item, lang)}
                          width={800}
                          height={600}
                          loading="lazy"
                          decoding="async"
                        />
                        <span
                          className={`diet-mark ${item.vegetarian ? 'veg' : 'nonveg'}`}
                          aria-label={item.vegetarian ? 'Vegetarian' : 'Non-vegetarian'}
                        >
                          <span />
                        </span>
                      </div>
                      <div className="food-content">
                        <div className="food-category">
                          {item.category}
                          {item.portion ? ` · ${item.portion}` : ''}
                        </div>
                        <h3 className="food-card-trigger" onClick={() => setSelectedDish(item)}>
                          {itemName(item, lang)}
                        </h3>
                        {itemDescription(item, lang) && <p>{itemDescription(item, lang)}</p>}
                        <div className="food-footer">
                          <strong>{money(item.price_paise)}</strong>
                          {(cart[item.id] ?? 0) > 0 ? (
                            <div className="quantity">
                              <button
                                aria-label={`${c.remove} ${itemName(item, lang)}`}
                                onClick={() => setCart(curr => changeQuantity(curr, item.id, -1))}
                              >
                                <Minus size={15} />
                              </button>
                              <span aria-live="polite">{cart[item.id]}</span>
                              <button
                                aria-label={`${c.add} ${itemName(item, lang)}`}
                                disabled={(cart[item.id] ?? 0) >= 20}
                                onClick={() => setCart(curr => changeQuantity(curr, item.id, 1))}
                              >
                                <Plus size={15} />
                              </button>
                            </div>
                          ) : (
                            <button
                              className="add-button"
                              aria-label={`${c.add} ${itemName(item, lang)}`}
                              onClick={() => setCart(curr => changeQuantity(curr, item.id, 1))}
                            >
                              {c.add}
                              <Plus size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>
      </main>

      {/* Floating bottom-right "Menu" category index button */}
      <AnimatePresence>
        {!gateOpen && !cartOpen && (
          <motion.button
            key="qr-menu-idx"
            type="button"
            className={count > 0 ? 'floating-menu-index with-cart' : 'floating-menu-index'}
            onClick={() => setCategoryIndexOpen(true)}
            aria-label="Open menu categories"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            whileTap={{ scale: 0.95 }}
          >
            <BookOpen size={17} />
            <span>Menu</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {count > 0 && !cartOpen && !gateOpen && (
          <motion.button
            key="qr-float-cart"
            className="floating-cart"
            onClick={() => {
              setSubmitError('');
              setReceipt(null);
              setCartOpen(true);
            }}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            whileTap={{ scale: 0.98 }}
          >
            <ShoppingBag size={20} />
            <span>
              {count} {count === 1 ? 'item' : 'items'} · Table {table.table_number}
            </span>
            <strong>
              {total > 0 ? money(total) : 'Review'} <ArrowRight size={17} />
            </strong>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Dish Quick-View Custom Modal */}
      <CustomModal
        open={Boolean(selectedDish)}
        onClose={() => setSelectedDish(null)}
        title={selectedDish ? itemName(selectedDish, lang) : ''}
        description={
          selectedDish
            ? `${selectedDish.category}${selectedDish.portion ? ` · ${selectedDish.portion}` : ''}`
            : ''
        }
        maxWidth={480}
      >
        {selectedDish && (
          <div className="dish-detail-modal">
            <div className="dish-detail-photo">
              <img src={itemPhoto(selectedDish)} alt={itemName(selectedDish, lang)} />
              <span className={`diet-mark ${selectedDish.vegetarian ? 'veg' : 'nonveg'}`}>
                <span />
              </span>
            </div>
            {itemDescription(selectedDish, lang) && (
              <p className="dish-detail-desc">{itemDescription(selectedDish, lang)}</p>
            )}
            <div className="dish-detail-footer">
              <div className="dish-detail-price">
                <small>Price</small>
                <strong>{money(selectedDish.price_paise)}</strong>
              </div>
              {(cart[selectedDish.id] ?? 0) > 0 ? (
                <div className="quantity">
                  <button
                    type="button"
                    aria-label={`${c.remove} ${itemName(selectedDish, lang)}`}
                    onClick={() => setCart(curr => changeQuantity(curr, selectedDish.id, -1))}
                  >
                    <Minus size={15} />
                  </button>
                  <span aria-live="polite">{cart[selectedDish.id]}</span>
                  <button
                    type="button"
                    aria-label={`${c.add} ${itemName(selectedDish, lang)}`}
                    disabled={(cart[selectedDish.id] ?? 0) >= 20}
                    onClick={() => setCart(curr => changeQuantity(curr, selectedDish.id, 1))}
                  >
                    <Plus size={15} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setCart(curr => changeQuantity(curr, selectedDish.id, 1))}
                >
                  {c.add} <Plus size={16} />
                </button>
              )}
            </div>
          </div>
        )}
      </CustomModal>

      {/* Category Index Custom Modal */}
      <CustomModal
        open={categoryIndexOpen}
        onClose={() => setCategoryIndexOpen(false)}
        title="Jump to Category"
        description="Select a section to scroll directly to those dishes."
        maxWidth={440}
      >
        <div className="category-index-list">
          {categoryCounts.map(({ category, count: catCount }) => (
            <button
              key={category}
              type="button"
              className={selectedCategory === category ? 'category-index-row active' : 'category-index-row'}
              onClick={() => jumpToCategory(category)}
            >
              <span>{category}</span>
              <strong>{catCount}</strong>
            </button>
          ))}
        </div>
      </CustomModal>

      {/* Name & Optional Email Micro-Gate */}
      <Dialog
        open={gateOpen}
        onOpenChange={open => {
          if (diner) setGateOpen(open);
        }}
      >
        <DialogContent className="order-dialog qr-gate-dialog">
          <DialogTitle className="cart-title">Welcome to Table {table.table_number}</DialogTitle>
          <DialogDescription>
            Tell us your name so our kitchen can send your dishes straight to your table.
          </DialogDescription>
          <form className="qr-gate-form" onSubmit={handleGateSubmit}>
            <label>
              Your Name *
              <input
                required
                autoFocus
                maxLength={80}
                placeholder="e.g. Aarav"
                value={nameInput}
                onChange={e => setNameInput(e.target.value)}
              />
            </label>
            <label>
              Email <small className="qr-optional-tag">(Optional)</small>
              <input
                type="email"
                maxLength={160}
                placeholder="you@example.com"
                value={emailInput}
                onChange={e => setEmailInput(e.target.value)}
              />
            </label>
            {gateError && (
              <p className="form-error" role="alert">
                {gateError}
              </p>
            )}
            <button className="primary-button send-order" type="submit">
              Continue to Menu
              <ArrowRight size={17} />
            </button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Review & Place Order / Receipt Custom Modal */}
      <CustomModal
        open={cartOpen}
        onClose={() => {
          setCartOpen(false);
          if (justSettled) dismissSettled();
        }}
        title={receipt ? 'Order Sent to Kitchen' : `Review & Place Order · Table ${table.table_number}`}
        description={
          receipt
            ? `Order ${receipt.order_code} received for Table ${receipt.table_number_snapshot}`
            : `Ordering as ${diner?.name ?? 'Guest'}${diner?.email ? ` (${diner.email})` : ''}`
        }
        maxWidth={500}
      >
        {(activeProfile || justSettled) && (
          <div className="dialog-active-profile-wrap">
            <ActiveTableProfilePanel
              profile={activeProfile}
              justSettled={justSettled}
              onDismissSettled={dismissSettled}
              onAddMoreDishes={() => {
                setCartOpen(false);
                document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </div>
        )}

        {receipt ? (
          <div className="order-success qr-receipt">
            <OrderSuccessLottie size={92} />
            <div className="qr-receipt-code">{receipt.order_code}</div>
            <ul className="qr-receipt-items">
              {receipt.items.map(line => (
                <li key={line.id}>
                  <span>
                    {line.item_name_snapshot} × {line.quantity}
                  </span>
                  <strong>{money(line.line_total)}</strong>
                </li>
              ))}
            </ul>
            <div className="cart-total">
              <span>Total</span>
              <strong>{money(receipt.total_amount)}</strong>
            </div>
            <button
              type="button"
              className="primary-button send-order"
              onClick={() => {
                setReceipt(null);
                setCartOpen(false);
              }}
            >
              Order more items
              <ArrowRight size={17} />
            </button>
          </div>
        ) : (
          <>
            <div className="cart-lines">
              {count === 0 ? (
                <p>{c.cartEmpty}</p>
              ) : (
                menu
                  .filter(i => (cart[i.id] ?? 0) > 0)
                  .map(i => (
                    <div className="cart-line" key={i.id}>
                      <img src={itemPhoto(i)} alt="" width={64} height={64} />
                      <div>
                        <strong>{itemName(i, lang)}</strong>
                        <small>{money(i.price_paise)}</small>
                      </div>
                      <div className="quantity">
                        <button
                          type="button"
                          aria-label={`${c.remove} ${itemName(i, lang)}`}
                          disabled={submitting}
                          onClick={() => setCart(curr => changeQuantity(curr, i.id, -1))}
                        >
                          <Minus size={13} />
                        </button>
                        <span>{cart[i.id]}</span>
                        <button
                          type="button"
                          aria-label={`${c.add} ${itemName(i, lang)}`}
                          disabled={submitting || (cart[i.id] ?? 0) >= 20}
                          onClick={() => setCart(curr => changeQuantity(curr, i.id, 1))}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>

            {count > 0 && (
              <form onSubmit={handlePlaceOrder}>
                <div className="cart-total">
                  <span>{c.subtotal}</span>
                  <strong>{money(total)}</strong>
                </div>
                {!istSchedule.isOpen && (
                  <div className="maa-recessed p-3.5 rounded-2xl mb-3 text-xs sm:text-sm text-[#10231C]" role="status">
                    <strong>{istSchedule.message}</strong>
                    <div className="text-[#52645E] mt-1">Next opening: {istSchedule.nextOpenLabel}</div>
                  </div>
                )}
                {submitError && (
                  <p className="form-error" role="alert">
                    {submitError}
                  </p>
                )}
                <button
                  className="primary-button send-order"
                  type="submit"
                  disabled={submitting || !istSchedule.isOpen}
                  aria-disabled={submitting || !istSchedule.isOpen}
                >
                  {submitting ? c.sending : 'Place Order'}
                  <ArrowRight size={17} />
                </button>
              </form>
            )}
          </>
        )}
      </CustomModal>
    </div>
  );
}
