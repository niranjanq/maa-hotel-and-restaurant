import { ArrowUpRight, Check, Copy, MapPin, ParkingCircle, Phone } from 'lucide-react';
import { useState } from 'react';

const RESTAURANT_ADDRESS = 'Chandipur, Srikona, Odisha 756025';
const DEFAULT_MAPS_LINK =
  (import.meta.env['VITE_RESTAURANT_MAPS_LINK'] as string | undefined) ||
  'https://www.google.com/maps/search/?api=1&query=MAA+HOTEL+AND+RESTAURANT+Chandipur+Srikona+Odisha&query_place_id=ChIJZ4uUcADzHDoRyHUyxnUwjXo';

export function LocationSection() {
  const [copied, setCopied] = useState(false);

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(`MAA HOTEL AND RESTAURANT, ${RESTAURANT_ADDRESS}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="location-section-wrap" aria-label="Restaurant location">
      <a
        href={DEFAULT_MAPS_LINK}
        target="_blank"
        rel="noopener noreferrer"
        className="location-maps-card porcelain-card-location"
      >
        <div className="location-pin-header">
          <div className="location-pin-badge">
            <MapPin size={22} />
          </div>
          <span className="location-eyebrow">CHANDIPUR SEA BEACH ROAD</span>
        </div>

        <div className="location-card-body">
          <h3>MAA Hotel and Restaurant</h3>
          <p className="location-address">{RESTAURANT_ADDRESS}</p>

          <div className="location-perks">
            <span>
              <ParkingCircle size={14} /> Free Parking
            </span>
            <span>Dine-in · Family Seating</span>
          </div>
        </div>

        <div className="location-maps-cta">
          <span>Tap to Open in Google Maps</span>
          <ArrowUpRight size={16} />
        </div>
      </a>

      <div className="location-quick-actions">
        <a href="tel:+919337089740" className="location-quick-btn porcelain-pod-btn">
          <Phone size={15} />
          <span>Call 093370 89740</span>
        </a>
        <button
          type="button"
          className="location-quick-btn porcelain-pod-btn"
          onClick={() => void handleCopyAddress()}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          <span>{copied ? 'Address Copied!' : 'Copy Address'}</span>
        </button>
      </div>
    </div>
  );
}
