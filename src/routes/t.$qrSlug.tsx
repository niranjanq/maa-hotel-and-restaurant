import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Globe2,
  Leaf,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  UserCheck,
  Waves,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import type { QrOrderWithItems } from '@/lib/qr-types';

const DINER_SESSION_KEY = 'maa_diner_session_v1';
const MENU_CACHE_KEY = 'maa_menu_cache_v1';
const DINER_TTL_MS = 2 * 60 * 60 * 1000;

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
  const [category, setCategory] = useState<'all' | 'seafood' | 'odia' | 'vegetarian' | 'drinks'>('all');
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
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<QrOrderWithItems | null>(null);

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
        const data = (await res.json()) as { table: TableInfo; menu: MenuItem[] };
        if (!active) return;
        setTable(data.table);
        setMenu(data.menu);
        writeCachedMenu(data.menu);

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

  const visibleMenu = useMemo(
    () =>
      menu.filter(
        item =>
          item.available &&
          (category === 'all' || (category === 'vegetarian' ? item.vegetarian : item.category === category)),
      ),
    [menu, category],
  );

  const count = useMemo(() => menu.reduce((sum, item) => sum + (cart[item.id] ?? 0), 0), [menu, cart]);
  const total = useMemo(() => cartTotal(menu, cart), [menu, cart]);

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
          items,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { order?: QrOrderWithItems; error?: string } | null;
      if (!res.ok || !payload?.order) {
        setSubmitError(payload?.error ?? 'Could not place order. Please try again.');
        return;
      }
      // Refresh TTL on repeat orders
      saveDinerSession({ ...diner, expires_at: Date.now() + DINER_TTL_MS });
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
            <small>HOTEL &amp; RESTAURANT</small>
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
              setCartOpen(true);
            }}
          >
            <ShoppingBag size={17} />
            <span>{c.order}</span>
            <b>{count}</b>
          </button>
        </div>
      </header>

      <main className="qr-main">
        <section className="qr-banner">
          <div>
            <span className="eyebrow">TABLE {table.table_number}{table.label ? ` · ${table.label.toUpperCase()}` : ''}</span>
            <h1>{c.title}</h1>
            <p>{c.subtitle}</p>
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

        <section className="menu-section page-section qr-menu-section" id="menu">
          <div className="menu-toolbar">
            <div className="category-list" aria-label="Menu categories">
              {(['all', 'seafood', 'odia', 'vegetarian', 'drinks'] as const).map(key => (
                <button
                  key={key}
                  className={category === key ? 'category active' : 'category'}
                  aria-pressed={category === key}
                  onClick={() => setCategory(key)}
                >
                  {key === 'all' ? c.all : c[key]}
                </button>
              ))}
            </div>
            <span className="menu-note">
              <span className="status-dot" />
              Table {table.table_number} · Live kitchen ordering
            </span>
          </div>

          <div className="food-grid">
            {visibleMenu.map(item => (
              <article className="food-card" key={item.id}>
                <div className="food-image-wrap">
                  <img
                    src={itemPhoto(item)}
                    alt={itemName(item, lang)}
                    width={1472}
                    height={1104}
                    loading="lazy"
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
                    {item.vegetarian && <Leaf size={12} />}{' '}
                    {c[item.category as 'seafood' | 'odia' | 'vegetarian' | 'drinks'] ?? c.odia}
                  </div>
                  <h3>{itemName(item, lang)}</h3>
                  <p>{itemDescription(item, lang)}</p>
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

          {visibleMenu.length === 0 && <p className="empty-category">{c.noItems}</p>}
        </section>
      </main>

      {count > 0 && !cartOpen && !gateOpen && (
        <button
          className="floating-cart"
          onClick={() => {
            setSubmitError('');
            setReceipt(null);
            setCartOpen(true);
          }}
        >
          <ShoppingBag size={20} />
          <span>
            {count} {count === 1 ? 'item' : 'items'} · Table {table.table_number}
          </span>
          <strong>
            {total > 0 ? money(total) : 'Review'} <ArrowRight size={17} />
          </strong>
        </button>
      )}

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

      {/* Review & Place Order / Receipt Modal */}
      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent className="order-dialog">
          <DialogTitle className="cart-title">
            {receipt ? 'Order Sent to Kitchen' : `Review & Place Order · Table ${table.table_number}`}
          </DialogTitle>
          <DialogDescription>
            {receipt
              ? `Order ${receipt.order_code} received for Table ${receipt.table_number}`
              : `Ordering as ${diner?.name ?? 'Guest'}${diner?.email ? ` (${diner.email})` : ''}`}
          </DialogDescription>

          {receipt ? (
            <div className="order-success qr-receipt">
              <Check size={42} />
              <div className="qr-receipt-code">{receipt.order_code}</div>
              <ul className="qr-receipt-items">
                {receipt.items.map(line => (
                  <li key={line.id}>
                    <span>
                      {line.item_name} × {line.quantity}
                    </span>
                    <strong>{money(line.line_total_paise)}</strong>
                  </li>
                ))}
              </ul>
              <div className="cart-total">
                <span>Total</span>
                <strong>{money(receipt.total_paise)}</strong>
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
                            aria-label={`${c.remove} ${itemName(i, lang)}`}
                            disabled={submitting}
                            onClick={() => setCart(curr => changeQuantity(curr, i.id, -1))}
                          >
                            <Minus size={13} />
                          </button>
                          <span>{cart[i.id]}</span>
                          <button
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
                  {submitError && (
                    <p className="form-error" role="alert">
                      {submitError}
                    </p>
                  )}
                  <button className="primary-button send-order" type="submit" disabled={submitting}>
                    {submitting ? c.sending : 'Place Order'}
                    <ArrowRight size={17} />
                  </button>
                </form>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
