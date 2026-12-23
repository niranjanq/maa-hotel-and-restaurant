import { createFileRoute, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Lock, LogOut, Plus, RefreshCw, Waves } from 'lucide-react';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { menuInput, money, type MenuItem } from '@/lib/restaurant';
import type { OrderStatus, QrOrderWithItems } from '@/lib/qr-types';

export const Route = createFileRoute('/owner')({
  head: () => ({
    meta: [
      { title: 'Owner workspace | Maa Hotel & Restaurant' },
      { name: 'description', content: 'Manage the restaurant menu and table orders.' },
      { name: 'robots', content: 'noindex' },
      { property: 'og:title', content: 'Maa owner workspace' },
      { property: 'og:description', content: 'Manage your menu and kitchen orders.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: OwnerPage,
  errorComponent: ({ reset }) => (
    <main className="service-message">
      <h1>Workspace could not load</h1>
      <button
        className="primary-button"
        onClick={() => {
          window.location.reload();
          reset();
        }}
      >
        Try again
      </button>
      <Link to="/">Back to restaurant</Link>
    </main>
  ),
});

const emptyDish: z.infer<typeof menuInput> = {
  name_en: '',
  name_hi: '',
  name_or: '',
  description_en: '',
  description_hi: '',
  description_or: '',
  price_paise: 0,
  category: 'seafood',
  image_key: 'fish',
  vegetarian: false,
  available: false,
};

function OwnerPage() {
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/owner/auth')
      .then(r => r.json() as Promise<{ authenticated: boolean }>)
      .then(d => {
        if (!active) return;
        setAuthenticated(d.authenticated);
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/owner/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const payload = (await res.json().catch(() => null)) as {
        authenticated?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !payload?.authenticated) {
        setError(payload?.error ?? 'Invalid username or password.');
        return;
      }
      setPassword('');
      setAuthenticated(true);
    } catch {
      setError('Sign-in is unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await fetch('/api/owner/auth', { method: 'DELETE' });
    setAuthenticated(false);
  };

  return (
    <div className="owner-page">
      <header className="owner-header">
        <Link to="/" className="wordmark">
          <Waves />
          <span>
            <strong>MAA</strong>
            <small>OWNER WORKSPACE</small>
          </span>
        </Link>
        {authenticated ? (
          <Button variant="outline" onClick={() => void signOut()}>
            <LogOut />
            Sign out
          </Button>
        ) : (
          <Link to="/" className="text-button">
            <ArrowLeft size={16} />
            Back to restaurant
          </Link>
        )}
      </header>

      {!ready ? (
        <main className="service-message">
          <p>Checking your session…</p>
        </main>
      ) : !authenticated ? (
        <main className="owner-login">
          <Lock size={38} />
          <span className="eyebrow">FOR THE RESTAURANT TEAM</span>
          <h1>Owner Sign In</h1>
          <p>Sign in with your predefined owner username and password to manage dishes and orders.</p>
          <form className="qr-gate-form" style={{ width: '100%', textAlign: 'left' }} onSubmit={signIn}>
            <label>
              Username
              <input
                required
                autoFocus
                autoComplete="username"
                placeholder="Enter username"
                value={username}
                onChange={e => setUsername(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} style={{ width: '100%', height: '42px' }}>
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          <small>Customers can browse and order without signing in.</small>
        </main>
      ) : (
        <Workspace onUnauthorized={() => setAuthenticated(false)} />
      )}
    </div>
  );
}

function Workspace({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<QrOrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [dish, setDish] = useState(emptyDish);
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/owner/workspace');
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { items: MenuItem[]; orders: QrOrderWithItems[] };
      setItems(data.items);
      setOrders(data.orders);
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const edit = (item: MenuItem) => {
    const parsedImageKey = (['fish', 'prawn', 'thali'].includes(item.image_key)
      ? item.image_key
      : 'thali') as 'fish' | 'prawn' | 'thali';
    const parsedCategory = (['seafood', 'odia', 'vegetarian', 'drinks'].includes(item.category)
      ? item.category
      : 'odia') as 'seafood' | 'odia' | 'vegetarian' | 'drinks';
    setDish({
      id: item.id,
      name_en: item.name_en,
      name_hi: item.name_hi,
      name_or: item.name_or,
      description_en: item.description_en,
      description_hi: item.description_hi,
      description_or: item.description_or,
      price_paise: item.price_paise,
      category: parsedCategory,
      image_key: parsedImageKey,
      vegetarian: item.vegetarian,
      available: item.available,
    });
    setPrice(String(item.price_paise / 100));
    setSaveError('');
    setEditing(true);
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch('/api/owner/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...dish,
          price_paise: Math.round(Number(price) * 100),
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setSaveError(payload?.error ?? 'The dish could not be saved.');
        return;
      }
      setEditing(false);
      setDish(emptyDish);
      setPrice('');
      await loadWorkspace();
    } catch {
      setSaveError('Network error while saving dish.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="workspace">
      <div className="workspace-heading">
        <div>
          <span className="eyebrow">WELCOME TO YOUR RESTAURANT</span>
          <h1>Let’s serve something good.</h1>
          <p>Only dishes marked available appear on the customer menu.</p>
        </div>
        <div className="manager-table-buttons">
          <Link to="/manager" className="text-button">
            Open Live Manager &amp; Table QRs
          </Link>
          <Button variant="outline" onClick={() => void loadWorkspace()} disabled={loading}>
            <RefreshCw />
            Refresh
          </Button>
        </div>
      </div>

      <div className="workspace-columns">
        <section className="workspace-panel">
          <div className="panel-title">
            <h2>
              Your menu <small>({items.length})</small>
            </h2>
            <Button
              onClick={() => {
                setDish(emptyDish);
                setPrice('');
                setSaveError('');
                setEditing(true);
              }}
            >
              <Plus />
              Add dish
            </Button>
          </div>

          {editing && (
            <form className="dish-form" onSubmit={handleSaveDish}>
              <h3>{dish.id ? 'Edit dish' : 'New dish'}</h3>
              {(['en', 'hi', 'or'] as const).map(language => (
                <label key={language}>
                  Name · {language === 'en' ? 'English' : language === 'hi' ? 'Hindi' : 'Odia'}
                  <input
                    required={language === 'en'}
                    maxLength={120}
                    value={dish[`name_${language}`]}
                    onChange={e => setDish(d => ({ ...d, [`name_${language}`]: e.target.value }))}
                  />
                </label>
              ))}
              <label>
                Description · English
                <textarea
                  maxLength={500}
                  value={dish.description_en}
                  onChange={e => setDish(d => ({ ...d, description_en: e.target.value }))}
                />
              </label>
              <label>
                Description · Hindi
                <textarea
                  maxLength={500}
                  value={dish.description_hi}
                  onChange={e => setDish(d => ({ ...d, description_hi: e.target.value }))}
                />
              </label>
              <label>
                Description · Odia
                <textarea
                  maxLength={500}
                  value={dish.description_or}
                  onChange={e => setDish(d => ({ ...d, description_or: e.target.value }))}
                />
              </label>
              <label>
                Price (₹)
                <input
                  required
                  type="number"
                  min="0.01"
                  max="10000"
                  step="0.01"
                  value={price}
                  onChange={e => setPrice(e.target.value)}
                />
              </label>
              <label>Category</label>
              <Select
                value={dish.category}
                onValueChange={v =>
                  setDish(d => ({ ...d, category: menuInput.shape.category.parse(v) }))
                }
              >
                <SelectTrigger aria-label="Dish category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="seafood">Seafood</SelectItem>
                  <SelectItem value="odia">Odia favourites</SelectItem>
                  <SelectItem value="vegetarian">Vegetarian</SelectItem>
                  <SelectItem value="drinks">Drinks</SelectItem>
                </SelectContent>
              </Select>
              <label className="spaced-label">Illustrative photo</label>
              <Select
                value={dish.image_key}
                onValueChange={v =>
                  setDish(d => ({ ...d, image_key: menuInput.shape.image_key.parse(v) }))
                }
              >
                <SelectTrigger aria-label="Dish photo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fish">Pomfret fry</SelectItem>
                  <SelectItem value="prawn">Prawn curry</SelectItem>
                  <SelectItem value="thali">Odia thali</SelectItem>
                </SelectContent>
              </Select>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={dish.vegetarian}
                  onChange={e => setDish(d => ({ ...d, vegetarian: e.target.checked }))}
                />
                Vegetarian
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={dish.available}
                  onChange={e => setDish(d => ({ ...d, available: e.target.checked }))}
                />
                Available to order now
              </label>
              <p className="menu-footnote">
                Confirm names and prices before making a dish available. Empty translations use English.
              </p>
              {saveError && (
                <p className="form-error" role="alert">
                  {saveError}
                </p>
              )}
              <div className="form-actions">
                <Button disabled={saving} type="submit">
                  {saving ? 'Saving…' : 'Save dish'}
                </Button>
                <Button variant="outline" type="button" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {items.length === 0 && !editing && (
            <p className="panel-empty">
              Add your first real dish. Until then, customers see a clearly marked sample menu.
            </p>
          )}
          {items.map(item => (
            <div className="owner-dish" key={item.id}>
              <div>
                <strong>{item.name_en}</strong>
                <p>
                  {money(item.price_paise)} · {item.available ? 'Available' : 'Unavailable'}
                </p>
              </div>
              <Button variant="outline" onClick={() => edit(item)}>
                Edit
              </Button>
            </div>
          ))}
        </section>

        <section className="workspace-panel">
          <h2>Kitchen orders</h2>
          <p className="menu-footnote">
            Latest 100 QR table orders. For real-time SSE + chimes, use <Link to="/manager">/manager</Link>.
          </p>
          {orders.length === 0 && (
            <p className="panel-empty">New customer orders will appear here.</p>
          )}
          {orders.map(order => (
            <article className="kitchen-order" key={order.id}>
              <div className="panel-title">
                <h3>Table {order.table_number_snapshot}</h3>
                <strong>{money(order.total_amount)}</strong>
              </div>
              <small>{order.order_code}</small>
              <p>
                {order.customer_name || 'Guest'} · {new Date(order.created_at).toLocaleString()}
              </p>
              <ul>
                {order.items.map(line => (
                  <li key={line.id}>
                    {line.quantity} × {line.item_name_snapshot}
                  </li>
                ))}
              </ul>
              <small>Status: {order.status as OrderStatus}</small>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
