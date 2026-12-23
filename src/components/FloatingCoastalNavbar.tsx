import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { ArrowRight, ArrowUpRight, Globe2, Phone, ShoppingBag, Waves, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getIstScheduleStatus } from '@/components/opening-hours-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ActiveTableProfile } from '@/lib/qr-types';
import type { Language } from '@/lib/restaurant';

export type NavSectionId = 'home' | 'menu' | 'gallery' | 'about' | 'contact';

const DEFAULT_MAPS_LINK =
  (import.meta.env['VITE_RESTAURANT_MAPS_LINK'] as string | undefined) ||
  'https://www.google.com/maps/search/?api=1&query=MAA+HOTEL+AND+RESTAURANT+Chandipur+Srikona+Odisha&query_place_id=ChIJZ4uUcADzHDoRyHUyxnUwjXo';

const NAV_ITEMS: ReadonlyArray<{
  id: NavSectionId;
  label: string;
  targetId: string | null;
}> = [
  { id: 'home', label: 'Home', targetId: null },
  { id: 'menu', label: 'Menu', targetId: 'menu' },
  { id: 'gallery', label: 'Gallery', targetId: 'gallery' },
  { id: 'about', label: 'About us', targetId: 'about' },
  { id: 'contact', label: 'Contact', targetId: 'hours-location' },
];

const LANG_SHORT: Record<Language, string> = {
  en: 'EN',
  hi: 'HI',
  or: 'OR',
};

export interface FloatingCoastalNavbarProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  cartCount: number;
  orderLabel: string;
  activeProfile: ActiveTableProfile | null;
  onOpenOrder: () => void;
}

export function FloatingCoastalNavbar({
  lang,
  onChangeLang,
  cartCount,
  orderLabel,
  activeProfile,
  onOpenOrder,
}: FloatingCoastalNavbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSectionId>('home');
  const [ist, setIst] = useState(() => getIstScheduleStatus());
  const [badgeBounce, setBadgeBounce] = useState(false);
  const prevCountRef = useRef(cartCount);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
      if (location.pathname === '/' && window.scrollY < 160) {
        setActiveNav('home');
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname]);

  // IntersectionObserver scroll-spy for Home sections (#menu -> #gallery -> #about -> #hours-location)
  useEffect(() => {
    if (location.pathname !== '/' || typeof IntersectionObserver === 'undefined') return;
    const sectionTargets: Array<{ id: NavSectionId; elId: string }> = [
      { id: 'menu', elId: 'menu' },
      { id: 'gallery', elId: 'gallery' },
      { id: 'about', elId: 'about' },
      { id: 'contact', elId: 'hours-location' },
    ];
    const els = sectionTargets
      .map(s => ({ ...s, el: document.getElementById(s.elId) }))
      .filter((s): s is { id: NavSectionId; elId: string; el: HTMLElement } => Boolean(s.el));
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const found = els.find(s => s.el === entry.target);
            if (found) setActiveNav(found.id);
          }
        }
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: 0 },
    );
    for (const s of els) observer.observe(s.el);
    return () => observer.disconnect();
  }, [location.pathname]);

  useEffect(() => {
    const id = window.setInterval(() => setIst(getIstScheduleStatus()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (prevCountRef.current !== cartCount) {
      prevCountRef.current = cartCount;
      setBadgeBounce(true);
      const t = window.setTimeout(() => setBadgeBounce(false), 320);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [cartCount]);

  // Lock body scroll & handle Escape key while mobile drawer is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const effectiveActive: NavSectionId = activeNav;

  const navigateSection = (item: (typeof NAV_ITEMS)[number]) => {
    setActiveNav(item.id);
    setIsOpen(false);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduced ? 'instant' : 'smooth';

    if (location.pathname !== '/') {
      if (item.targetId) {
        void navigate({ to: '/', search: { lang } as never, hash: item.targetId });
      } else {
        void navigate({ to: '/', search: { lang } as never });
      }
      return;
    }

    if (!item.targetId) {
      window.scrollTo({ top: 0, behavior });
      return;
    }
    const el = document.getElementById(item.targetId);
    if (el) {
      el.scrollIntoView({ behavior, block: 'start' });
    }
  };

  return (
    <>
      <header className="maa-nav-header">
        <div className={`maa-nav-island ${scrolled ? 'maa-nav-island--scrolled' : ''}`}>
          {/* Desktop Layout (>= 1024px) */}
          <div className="maa-nav-desktop">
            <Link
              to="/"
              search={{ lang }}
              className="maa-island-brand"
              aria-label="MAA Hotel and Restaurant home"
              onClick={() => setActiveNav('home')}
            >
              <span className="maa-brand-circle">
                <Waves size={22} />
              </span>
              <span className="maa-brand-text">
                <strong>MAA</strong>
                <small>Hotel and Restaurant</small>
              </span>
            </Link>

            <nav className="maa-island-links" aria-label="Main navigation">
              {NAV_ITEMS.map(item => {
                const isActive = effectiveActive === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={isActive ? 'maa-island-link active' : 'maa-island-link'}
                    onClick={() => navigateSection(item)}
                  >
                    <span>{item.label}</span>
                    <span className="maa-active-gold-dot" aria-hidden="true" />
                  </button>
                );
              })}
            </nav>

            <div className="maa-island-actions">
              <span
                className={ist.isOpenNow ? 'maa-ist-pill open' : 'maa-ist-pill closed'}
                title={ist.isOpenNow ? 'Open Now (IST)' : 'Currently Closed (IST)'}
              >
                <span className="maa-ist-dot" aria-hidden="true" />
                {ist.isOpenNow ? 'Open' : 'Closed'}
              </span>

              {activeProfile && (
                <button
                  type="button"
                  className="maa-live-table-pill"
                  onClick={onOpenOrder}
                >
                  <span className="live-dot" aria-hidden="true" />
                  Table {activeProfile.table_number} Live
                </button>
              )}

              <div className="maa-lang-pod">
                <Globe2 size={14} className="maa-lang-globe" aria-hidden="true" />
                <Select value={lang} onValueChange={v => onChangeLang(v as Language)}>
                  <SelectTrigger aria-label="Language" className="maa-lang-trigger">
                    <SelectValue>{LANG_SHORT[lang]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English (EN)</SelectItem>
                    <SelectItem value="hi">हिन्दी (HI)</SelectItem>
                    <SelectItem value="or">ଓଡ଼ିଆ (OR)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <button type="button" className="maa-island-order-btn" onClick={onOpenOrder}>
                <ShoppingBag size={16} />
                <span>{orderLabel}</span>
                <b className={badgeBounce ? 'maa-count-badge bounce' : 'maa-count-badge'}>
                  {cartCount}
                </b>
              </button>
            </div>
          </div>

          {/* Mobile Layout (< 1024px) — True 3-Column Grid */}
          <div className="maa-nav-mobile">
            <button
              type="button"
              className={`maa-hamburger-pod ${isOpen ? 'open' : ''}`}
              aria-label={isOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isOpen}
              onClick={() => setIsOpen(o => !o)}
            >
              <span className="maa-ham-bars" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </button>

            <Link
              to="/"
              search={{ lang }}
              className="maa-mobile-brand"
              aria-label="MAA Hotel and Restaurant home"
              onClick={() => {
                setActiveNav('home');
                setIsOpen(false);
              }}
            >
              <strong>MAA</strong>
              <small>Hotel and Restaurant</small>
            </Link>

            <button
              type="button"
              className="maa-mobile-order-pill"
              aria-label={`${orderLabel} (${cartCount})`}
              onClick={onOpenOrder}
            >
              <ShoppingBag size={16} />
              <b className={badgeBounce ? 'maa-count-badge bounce' : 'maa-count-badge'}>
                {cartCount}
              </b>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Left Slide-Out Porcelain Drawer */}
      <div
        className={`maa-drawer-layer ${isOpen ? 'open' : ''}`}
        aria-hidden={!isOpen}
      >
        <div
          className="maa-drawer-backdrop"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
        <aside
          className="maa-drawer-sheet"
          aria-label="Mobile navigation"
          onTouchStart={e => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={e => {
            const startX = touchStartXRef.current;
            const endX = e.changedTouches[0]?.clientX ?? null;
            touchStartXRef.current = null;
            if (startX !== null && endX !== null && startX - endX > 60) {
              setIsOpen(false);
            }
          }}
        >
          {/* Zone 1: Top Header */}
          <div className="maa-drawer-top">
            <div className="maa-drawer-top-row">
              <div className="maa-drawer-brand">
                <span className="maa-brand-circle small">
                  <Waves size={18} />
                </span>
                <span className="maa-brand-text">
                  <strong>MAA</strong>
                  <small>Hotel and Restaurant</small>
                </span>
              </div>
              <button
                type="button"
                className="maa-drawer-close-pod"
                aria-label="Close menu"
                onClick={() => setIsOpen(false)}
              >
                <X size={17} />
              </button>
            </div>

            <div className="maa-drawer-status-row">
              <span className={ist.isOpenNow ? 'maa-ist-pill open' : 'maa-ist-pill closed'}>
                <span className="maa-ist-dot" aria-hidden="true" />
                {ist.isOpenNow ? 'Open Now' : 'Closed'}
              </span>
            </div>

            {activeProfile && (
              <button
                type="button"
                className="maa-drawer-active-tab"
                onClick={() => {
                  setIsOpen(false);
                  onOpenOrder();
                }}
              >
                <span>Active Table {activeProfile.table_number} Profile</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>

          {/* Zone 2: Staggered Kinetic Navigation */}
          <nav className="maa-drawer-nav" aria-label="Drawer navigation">
            {NAV_ITEMS.map((item, idx) => {
              const isActive = effectiveActive === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  style={{ transitionDelay: isOpen ? `${idx * 45}ms` : '0ms' }}
                  className={isActive ? 'maa-drawer-nav-item active' : 'maa-drawer-nav-item'}
                  onClick={() => navigateSection(item)}
                >
                  <span className="maa-drawer-item-left">
                    {isActive && <span className="maa-drawer-gold-dot" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </span>
                  <ArrowRight size={15} className="maa-drawer-item-arrow" />
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Bottom Utilities Dock */}
          <div className="maa-drawer-dock">
            <div className="maa-drawer-lang-pod">
              <Globe2 size={15} className="maa-lang-globe" aria-hidden="true" />
              <Select value={lang} onValueChange={v => onChangeLang(v as Language)}>
                <SelectTrigger aria-label="Language" className="maa-drawer-lang-trigger">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="hi">हिन्दी</SelectItem>
                  <SelectItem value="or">ଓଡ଼ିଆ</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="maa-drawer-quick-grid">
              <a href="tel:+919337089740" className="maa-drawer-pod-link">
                <Phone size={14} />
                <span>Call</span>
              </a>
              <a
                href={DEFAULT_MAPS_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="maa-drawer-pod-link"
              >
                <span>Directions</span>
                <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
