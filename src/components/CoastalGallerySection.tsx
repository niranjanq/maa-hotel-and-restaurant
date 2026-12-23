import { ChevronLeft, ChevronRight, Sparkles, Utensils, Waves, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_GALLERY_IMAGES, type GalleryImage } from '@/lib/qr-types';

type GalleryFilter = 'ALL' | 'AMBIENCE' | 'DISHES';

interface ManifestItem {
  slug: string;
  caption: string;
  category: string;
  is_featured_hero: boolean;
  sort_order: number;
  width: number;
  height: number;
  thumb_url: string;
  full_url: string;
  blur_placeholder: string;
}

const GALLERY_CACHE_KEY = 'maa_gallery_cascade_v1';

function normalizeGalleryCategory(raw: string): 'AMBIENCE' | 'DISHES' {
  const upper = raw.trim().toUpperCase();
  if (upper === 'DISHES' || upper === 'FOOD' || upper === 'DISH') return 'DISHES';
  return 'AMBIENCE';
}

export function CoastalGallerySection() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [filter, setFilter] = useState<GalleryFilter>('ALL');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    try {
      const cached = localStorage.getItem(GALLERY_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as GalleryImage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setImages(parsed.slice(0, MAX_GALLERY_IMAGES));
        }
      }
    } catch {
      // Ignore cache read error
    }

    fetch('/api/gallery')
      .then(res => (res.ok ? res.json() : { images: [] }))
      .then(async (data: { images?: GalleryImage[] }) => {
        if (!active) return;
        if (Array.isArray(data.images) && data.images.length > 0) {
          const capped = data.images.slice(0, MAX_GALLERY_IMAGES);
          setImages(capped);
          try {
            localStorage.setItem(GALLERY_CACHE_KEY, JSON.stringify(capped));
          } catch {
            // Ignore quota errors
          }
          return;
        }
        // Static manifest fallback if DB is not seeded yet
        const mRes = await fetch('/gallery/manifest.json').catch(() => null);
        if (mRes && mRes.ok && active) {
          const manifest = (await mRes.json()) as ManifestItem[];
          const fallback: GalleryImage[] = manifest.slice(0, MAX_GALLERY_IMAGES).map((m, i) => ({
            id: `static-${m.slug}-${i}`,
            image_url: m.full_url,
            storage_key: `gallery/${m.slug}.webp`,
            blur_placeholder: m.blur_placeholder,
            width: m.width,
            height: m.height,
            caption: m.caption,
            category: m.category,
            is_featured_hero: m.is_featured_hero,
            sort_order: m.sort_order,
            is_visible: true,
            created_at: '',
          }));
          setImages(fallback);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [images.length]);

  const counts = useMemo(() => {
    let ambience = 0;
    let dishes = 0;
    for (const img of images) {
      if (normalizeGalleryCategory(img.category) === 'DISHES') dishes += 1;
      else ambience += 1;
    }
    return { total: images.length, ambience, dishes };
  }, [images]);

  const visible = useMemo(() => {
    if (filter === 'ALL') return images;
    return images.filter(img => normalizeGalleryCategory(img.category) === filter);
  }, [images, filter]);

  const closeLightbox = useCallback(() => setLightboxIdx(null), []);
  const prevLightbox = useCallback(() => {
    setLightboxIdx(idx => (idx === null || visible.length === 0 ? null : (idx - 1 + visible.length) % visible.length));
  }, [visible.length]);
  const nextLightbox = useCallback(() => {
    setLightboxIdx(idx => (idx === null || visible.length === 0 ? null : (idx + 1) % visible.length));
  }, [visible.length]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') prevLightbox();
      else if (e.key === 'ArrowRight') nextLightbox();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxIdx, closeLightbox, prevLightbox, nextLightbox]);

  const activeLightboxItem = lightboxIdx !== null ? visible[lightboxIdx] ?? null : null;

  return (
    <section
      id="gallery"
      className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 overflow-x-clip"
      aria-labelledby="coastal-gallery-heading"
    >
      {/* Centered Heading */}
      <div className="text-center max-w-2xl mx-auto mb-7">
        <h2
          id="coastal-gallery-heading"
          className="font-serif text-3xl sm:text-4xl font-medium text-[#10231C] leading-tight"
        >
          Come for the food. Stay for the feeling.
        </h2>
      </div>

      {/* Filter Pills */}
      <div className="maa-cat-track !px-0 !pt-1 !pb-5 mb-2 justify-start sm:justify-center" role="group" aria-label="Gallery filter">
        <button
          type="button"
          onClick={() => setFilter('ALL')}
          className={`maa-cat-pill maa-cat-pill--slow maa-glaze-sheen min-h-[44px] ${
            filter === 'ALL' ? 'active' : ''
          }`}
        >
          <Sparkles size={15} />
          <span>All</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              filter === 'ALL' ? 'bg-white/20 text-white' : 'bg-[#ede5d7]/85 text-[#52645e]'
            }`}
          >
            {counts.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFilter('AMBIENCE')}
          className={`maa-cat-pill maa-cat-pill--slow maa-glaze-sheen min-h-[44px] ${
            filter === 'AMBIENCE' ? 'active' : ''
          }`}
        >
          <Waves size={15} />
          <span>Ambience</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              filter === 'AMBIENCE' ? 'bg-white/20 text-white' : 'bg-[#ede5d7]/85 text-[#52645e]'
            }`}
          >
            {counts.ambience}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFilter('DISHES')}
          className={`maa-cat-pill maa-cat-pill--slow maa-glaze-sheen min-h-[44px] ${
            filter === 'DISHES' ? 'active' : ''
          }`}
        >
          <Utensils size={15} />
          <span>Dishes</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              filter === 'DISHES' ? 'bg-white/20 text-white' : 'bg-[#ede5d7]/85 text-[#52645e]'
            }`}
          >
            {counts.dishes}
          </span>
        </button>
      </div>

      {/* Asymmetric Staggered Porcelain Cascade Bento Grid */}
      <div
        ref={gridRef}
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 overflow-visible"
      >
        {visible.map((img, idx) => {
          const isHero = idx === 0 && visible.length >= 5;
          const cat = normalizeGalleryCategory(img.category);
          const delayMs = Math.min(idx * 45, 360);

          return (
            <button
              key={img.id}
              type="button"
              onClick={() => setLightboxIdx(idx)}
              style={{ transitionDelay: revealed ? `${delayMs}ms` : '0ms' }}
              className={`maa-card-md maa-cascade-tile group relative p-2 rounded-[22px] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#056B56] ${
                revealed ? 'is-revealed' : ''
              } ${isHero ? 'col-span-2 row-span-2' : 'aspect-[4/3]'}`}
              aria-label={img.caption || `Open gallery photo ${idx + 1}`}
            >
              <div
                className={`relative w-full h-full overflow-hidden rounded-[16px] bg-[#efe8dc] ${
                  isHero ? 'min-h-[240px] sm:min-h-[320px] h-full' : ''
                }`}
                style={
                  img.blur_placeholder
                    ? {
                        backgroundImage: `url(${img.blur_placeholder})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }
                    : undefined
                }
              >
                <img
                  src={img.image_url}
                  alt={img.caption || 'MAA Hotel and Restaurant'}
                  width={img.width}
                  height={img.height}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover maa-cascade-img"
                />

                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#10231C]/55 via-[#10231C]/15 to-transparent opacity-85 transition-opacity duration-300 group-hover:opacity-100" />

                <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.12em] bg-[#FAF8F3]/90 text-[#10231C] backdrop-blur-sm shadow-sm">
                  {cat === 'DISHES' ? 'Dish' : 'Ambience'}
                </span>

                {img.caption && (
                  <span className="absolute bottom-2.5 left-3 right-3 text-xs sm:text-[13px] font-medium text-white line-clamp-1 drop-shadow-sm">
                    {img.caption}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Frosted Porcelain Lightbox Modal */}
      {activeLightboxItem && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 bg-[#10231C]/70 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Gallery photo lightbox"
          onClick={closeLightbox}
          onTouchStart={e => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={e => {
            const start = touchStartX.current;
            const end = e.changedTouches[0]?.clientX ?? null;
            touchStartX.current = null;
            if (start !== null && end !== null) {
              if (start - end > 50) nextLightbox();
              else if (end - start > 50) prevLightbox();
            }
          }}
        >
          <div
            className="maa-card-lg relative w-full max-w-4xl p-3 sm:p-4 rounded-[28px]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-2 pb-3">
              <span className="maa-recessed-sand px-3 py-1 rounded-full text-xs font-semibold text-[#8B6A37]">
                {lightboxIdx + 1} / {visible.length}
              </span>
              <span className="text-xs sm:text-sm font-medium text-[#10231C] truncate">
                {activeLightboxItem.caption || 'MAA Hotel and Restaurant'}
              </span>
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Close lightbox"
                className="maa-pod h-11 w-11 rounded-full inline-flex items-center justify-center text-[#10231C] shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative overflow-hidden rounded-[20px] bg-[#efe8dc] max-h-[72vh] flex items-center justify-center">
              <img
                src={activeLightboxItem.image_url}
                alt={activeLightboxItem.caption || 'Gallery preview'}
                className="max-h-[72vh] w-auto max-w-full object-contain"
              />

              {visible.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={prevLightbox}
                    aria-label="Previous photo"
                    className="maa-pod absolute left-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full inline-flex items-center justify-center text-[#10231C]"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    onClick={nextLightbox}
                    aria-label="Next photo"
                    className="maa-pod absolute right-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full inline-flex items-center justify-center text-[#10231C]"
                  >
                    <ChevronRight size={20} />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
