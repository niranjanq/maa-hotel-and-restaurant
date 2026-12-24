import { ArrowUpRight, Check, Copy, Mail, MapPin, ParkingCircle, Phone, Share2 } from 'lucide-react';
import { useState } from 'react';
import { restaurantInfo } from '@/lib/restaurant-info';

export function LocationSection() {
  const handlePointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    e.currentTarget.style.setProperty('--mx', `${x.toFixed(1)}%`);
    e.currentTarget.style.setProperty('--my', `${y.toFixed(1)}%`);
  };

  return (
    <div className="location-section-wrap" aria-label="Restaurant location">
      <a
        href={restaurantInfo.mapsLink}
        target="_blank"
        rel="noopener noreferrer"
        className="location-maps-card porcelain-card-location maa-sheen-card maa-float-reveal-2"
        onPointerMove={handlePointerMove}
      >
        <div className="location-pin-header">
          <div className="location-pin-badge">
            <MapPin size={22} />
          </div>
          <span className="location-eyebrow maa-eyebrow-mint">CHANDIPUR SEA BEACH ROAD</span>
        </div>

        <div className="location-card-body">
          <h3>{restaurantInfo.name.toUpperCase()}</h3>
          <p className="location-address">{restaurantInfo.address}</p>

          <div className="location-perks">
            <span>
              <ParkingCircle size={14} /> Free Parking
            </span>
            <span>Dine-in · Family Seating</span>
          </div>
        </div>

        <div className="location-maps-cta maa-glaze-sheen">
          <span>Tap to Open in Google Maps</span>
          <ArrowUpRight size={16} className="maa-arrow-glide" />
        </div>
      </a>
    </div>
  );
}

export function HoursLocationContactPods() {
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [sharedPin, setSharedPin] = useState(false);

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(`MAA HOTEL AND RESTAURANT, ${restaurantInfo.address}`);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 2200);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleSharePin = async () => {
    const shareData = {
      title: restaurantInfo.name,
      text: `${restaurantInfo.name} — ${restaurantInfo.address}`,
      url: restaurantInfo.mapsLink,
    };

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share(shareData);
        setSharedPin(true);
        window.setTimeout(() => setSharedPin(false), 2200);
        return;
      }
      await navigator.clipboard.writeText(restaurantInfo.mapsLink);
      setSharedPin(true);
      window.setTimeout(() => setSharedPin(false), 2200);
    } catch {
      // User dismissed share sheet or clipboard unavailable
    }
  };

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-5 overflow-visible maa-float-reveal-3"
      aria-label="Quick contact and location actions"
    >
      {/* Under Left Card: Call + Email */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-visible">
        <a
          href={restaurantInfo.phoneHref}
          className="maa-pod maa-contact-pod maa-glaze-sheen min-h-[48px] px-4 py-3 rounded-2xl flex items-center justify-center gap-2.5 text-sm font-semibold text-[#10231C]"
        >
          <Phone size={16} className="text-[#056B56] shrink-0 maa-icon-phone" />
          <span>Call {restaurantInfo.phoneDisplay}</span>
        </a>

        <a
          href={`mailto:${restaurantInfo.email}`}
          className="maa-pod maa-contact-pod maa-glaze-sheen min-h-[48px] px-4 py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-semibold text-[#10231C] text-center"
          title={restaurantInfo.email}
        >
          <Mail size={16} className="text-[#056B56] shrink-0 maa-icon-mail" />
          <span className="break-all sm:break-normal">Write to Us</span>
        </a>
      </div>

      {/* Under Right Card: Copy Address + Share Pin */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-visible">
        <button
          type="button"
          onClick={() => void handleCopyAddress()}
          className="maa-pod maa-contact-pod maa-glaze-sheen min-h-[48px] px-4 py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-semibold text-[#10231C] cursor-pointer"
        >
          {copiedAddress ? (
            <Check size={16} className="text-[#056B56] shrink-0" />
          ) : (
            <Copy size={16} className="text-[#056B56] shrink-0" />
          )}
          <span>{copiedAddress ? '✓ Copied' : 'Copy Address'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleSharePin()}
          className="maa-pod maa-contact-pod maa-glaze-sheen min-h-[48px] px-4 py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-semibold text-[#10231C] cursor-pointer"
        >
          {sharedPin ? (
            <Check size={16} className="text-[#056B56] shrink-0" />
          ) : (
            <Share2 size={16} className="text-[#056B56] shrink-0" />
          )}
          <span>{sharedPin ? '✓ Pin Ready' : 'Share Pin'}</span>
        </button>
      </div>
    </div>
  );
}
