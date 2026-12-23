import { Link } from '@tanstack/react-router';
import { ArrowRight, Waves } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { restaurantInfo } from '@/lib/restaurant-info';

const DINING_ZONES = [
  { name: 'Main Hall', code: 'T01–T10' },
  { name: 'Rooftop', code: 'R01–R04' },
  { name: 'Private Dining', code: 'PDR-1' },
] as const;

const HEADER_CHIPS = ['Walk-In Only', 'UPI / GPay / NFC', 'Free Wi-Fi'] as const;

export function Footer() {
  const footerRef = useRef<HTMLElement>(null);
  const [stampArmed, setStampArmed] = useState(false);
  const [stampKey, setStampKey] = useState(0);

  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setStampArmed(true);
      setStampKey(1);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setStampArmed(true);
          setStampKey(k => (k === 0 ? 1 : k));
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const replayStamp = () => {
    setStampArmed(true);
    setStampKey(k => k + 1);
  };

  const displayPhone = restaurantInfo.phoneDisplay.replace(/^0/, '');

  return (
    <footer
      ref={footerRef}
      className="px-4 sm:px-6 lg:px-8 pt-14 pb-10 overflow-x-clip"
      aria-label="Restaurant footer"
    >
      <div className="relative mx-auto max-w-6xl maa-card-lg rounded-[28px] sm:rounded-[34px] bg-[#FAF8F3] border border-[#B3925C]/20 shadow-[0_20px_50px_-15px_rgba(16,35,28,0.08)] p-6 sm:p-10">
        {/* Animated WOMEN-OWNED Ink Stamp (Top-Right Overlap on Desktop, Centered on Mobile) */}
        <button
          key={stampKey}
          type="button"
          onClick={replayStamp}
          aria-label="Women-Owned 4.7 stars Chandipur MAA Hotel and Restaurant — tap to replay stamp"
          className={`relative block mx-auto mb-5 w-fit -rotate-[5deg] sm:mb-0 sm:mx-0 sm:absolute sm:-top-7 sm:right-8 sm:-rotate-[7deg] z-10 cursor-pointer rounded-full border-2 border-[#056B56]/70 bg-[#FAF8F3]/95 p-1 shadow-sm focus-visible:outline-2 focus-visible:outline-[#056B56] ${
            stampArmed ? 'maa-stamp-slam' : 'opacity-0'
          }`}
        >
          {stampArmed && (
            <span
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#056B56]/45 maa-stamp-shockwave"
              aria-hidden="true"
            />
          )}
          <span className="block rounded-full border border-[#056B56]/30 px-4 py-1.5 text-center">
            <span className="block text-[10px] tracking-[0.22em] font-semibold text-[#056B56] uppercase">
              WOMEN-OWNED
            </span>
            <span className="block text-[13px] font-bold tracking-[0.06em] text-[#10231C] leading-tight mt-0.5">
              {restaurantInfo.rating}★ • CHANDIPUR
            </span>
            <span className="block text-[9px] tracking-[0.18em] text-[#056B56]/85 uppercase mt-0.5">
              MAA HOTEL &amp; REST.
            </span>
          </span>
        </button>

        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pr-0 sm:pr-44 lg:pr-52">
          <div className="flex items-start sm:items-center gap-3.5">
            <span className="h-12 w-12 shrink-0 rounded-full bg-[#056B56]/10 border border-[#056B56]/20 text-[#056B56] inline-flex items-center justify-center">
              <Waves size={22} />
            </span>
            <div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <strong className="font-serif text-2xl sm:text-[26px] font-medium tracking-wide text-[#10231C]">
                  MAA
                </strong>
                <span className="text-[11px] tracking-[0.18em] uppercase font-semibold text-[#425750]">
                  HOTEL &amp; RESTAURANT
                </span>
              </div>
              <p className="text-sm italic text-[#056B56] mt-0.5">
                &ldquo;Odia flavours. Seaside memories.&rdquo;
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {HEADER_CHIPS.map(chip => (
              <span
                key={chip}
                className="rounded-full border border-[#B3925C]/25 bg-[#F5F1E8]/60 px-3.5 py-1.5 text-xs font-medium text-[#10231C]"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>

        {/* Symmetrical 3-Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-8">
          {/* Card 1 — MENU */}
          <div className="rounded-[22px] bg-[#F5F1E8] border border-[#B3925C]/15 p-6 flex flex-col">
            <h3 className="text-[11px] font-semibold tracking-[0.18em] text-[#B3925C] uppercase mb-3">
              MENU
            </h3>
            <p className="text-[14px] leading-relaxed text-[#425750]">
              Veg, Chicken &amp; Fish Thalis · Crab Masala &amp; Prawns · Chicken &amp; Prawn
              Biryani · Curries &amp; Tandoori Roti · Breakfast &amp; Kids&apos; Menu
            </p>
          </div>

          {/* Card 2 — DINING ZONES (Strictly 3 zones) */}
          <div className="rounded-[22px] bg-[#F5F1E8] border border-[#B3925C]/15 p-6 flex flex-col">
            <h3 className="text-[11px] font-semibold tracking-[0.18em] text-[#B3925C] uppercase mb-3">
              DINING ZONES
            </h3>
            <ul className="space-y-2.5 text-[14px]">
              {DINING_ZONES.map(zone => (
                <li key={zone.name} className="flex items-baseline">
                  <span className="font-medium text-[#10231C] whitespace-nowrap">{zone.name}</span>
                  <span
                    className="border-b border-dotted border-[#B3925C]/45 flex-1 mx-3"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[13px] font-semibold tabular-nums text-[#056B56] whitespace-nowrap">
                    {zone.code}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Card 3 — TABLE QR & STAFF */}
          <div className="rounded-[22px] bg-[#F5F1E8] border border-[#B3925C]/15 p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-[11px] font-semibold tracking-[0.18em] text-[#B3925C] uppercase mb-3">
                TABLE QR &amp; STAFF
              </h3>
              <p className="text-[14px] leading-relaxed text-[#425750]">
                Dining with us right now? Scan the QR code on your table to order with your name
                &amp; number, and pay via UPI, NFC, or waiter cash/POS.
              </p>
            </div>

            <Link
              to="/manager"
              className="mt-5 w-full min-h-[46px] rounded-full bg-[#056B56] hover:bg-[#045746] text-[#FAF8F3] font-medium text-sm shadow-[0_8px_20px_-6px_rgba(5,107,86,0.45)] transition-all duration-300 inline-flex items-center justify-center gap-2 maa-glaze-sheen group active:scale-[0.98]"
            >
              <span>Owner / Kitchen Sign In</span>
              <ArrowRight
                size={15}
                className="transition-transform duration-300 group-hover:translate-x-1"
              />
            </Link>
          </div>
        </div>

        {/* Bottom Ledger Bar */}
        <div className="border-t border-[#B3925C]/20 mt-8 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#425750]">
          <p className="text-center sm:text-left">
            &copy; {new Date().getFullYear()} {restaurantInfo.name} &middot; {restaurantInfo.address}
          </p>
          <p className="text-center sm:text-right">
            Made for good food &amp; good company &middot;{' '}
            <a
              href={restaurantInfo.phoneHref}
              className="tabular-nums font-medium text-[#10231C] hover:text-[#056B56] transition-colors"
            >
              {displayPhone}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
