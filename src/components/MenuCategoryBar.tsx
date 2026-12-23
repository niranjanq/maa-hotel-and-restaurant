import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export interface MenuCategoryItem {
  name: string;
  count: number;
}

export interface MenuCategoryBarProps {
  categories: MenuCategoryItem[];
  totalCount: number;
  selectedCategory: string;
  allLabel?: string | undefined;
  onSelectCategory: (category: string) => void;
}

function getCategoryIcon(category: string): ReactNode {
  const props = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (category) {
    case 'all':
      // Four-dot grid icon
      return (
        <svg {...props}>
          <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
        </svg>
      );
    case 'Indian Main Course Veg':
    case 'Indian Starter Veg':
      // Leaf / Sprout icon
      return (
        <svg {...props}>
          <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
          <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
        </svg>
      );
    case 'Indian Main Course Non-Veg':
      // Curry pot / Handi icon
      return (
        <svg {...props}>
          <path d="M5 10h14l-1.2 7.2a3 3 0 0 1-3 2.5H9.2a3 3 0 0 1-3-2.5L5 10Z" />
          <path d="M4 10h16" />
          <path d="M9 6.5c0-1.2.8-2 .8-3" />
          <path d="M14.5 6.5c0-1.2.8-2 .8-3" />
        </svg>
      );
    case 'Non-Veg Tandoor Items':
      // Flame icon
      return (
        <svg {...props}>
          <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4Z" />
        </svg>
      );
    case 'Soup':
      // Steaming bowl icon
      return (
        <svg {...props}>
          <path d="M4 12h16a8 8 0 0 1-16 0Z" />
          <path d="M9 8c0-1 .7-1.6.7-2.5" />
          <path d="M12 7.5c0-1 .7-1.6.7-2.5" />
          <path d="M15 8c0-1 .7-1.6.7-2.5" />
        </svg>
      );
    case 'Chinese Rice Items':
    case 'Chinese Main Course (Noodles)':
      // Bowl + chopsticks icon
      return (
        <svg {...props}>
          <path d="M4 12h16a7.5 7.5 0 0 1-16 0Z" />
          <path d="M7 12 18 4" />
          <path d="M11 12 20 6.5" />
        </svg>
      );
    case 'Chinese Starters (Veg)':
    case 'Chinese Non-Veg Starters':
      // Wok / Pepper flame icon
      return (
        <svg {...props}>
          <path d="M3 13h14a6 6 0 0 1-12 2" />
          <path d="M17 13l4-2.5" />
          <path d="M9 9c.5-1.5 2-2.5 2-4" />
          <path d="M13 9c.5-1.2 1.5-2 1.5-3.2" />
        </svg>
      );
    case 'Sea Food & Fish':
      // Coastal wave / Fish icon
      return (
        <svg {...props}>
          <path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6-3.56 0-7.56-2.53-8.5-6Z" />
          <path d="M6.5 12 2 9v6l4.5-3Z" />
          <circle cx="17" cy="11.5" r=".75" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'Thali Items':
      // Platter / Thali circle icon
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="9.5" cy="9.5" r="1.8" />
          <circle cx="14.5" cy="9.5" r="1.8" />
          <path d="M8.5 15h7" />
        </svg>
      );
    default:
      // Default bowl / utensils icon
      return (
        <svg {...props}>
          <path d="M4 11h16a8 8 0 0 1-16 0Z" />
          <path d="M9 19h6" />
        </svg>
      );
  }
}

export function MenuCategoryBar({
  categories,
  totalCount,
  selectedCategory,
  allLabel = 'All dishes',
  onSelectCategory,
}: MenuCategoryBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [shimmerKey, setShimmerKey] = useState<string | null>(null);
  const shimmerTimerRef = useRef<number | null>(null);

  const updateScrollEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const left = el.scrollLeft > 8;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 8;
    setCanScrollLeft(left);
    setCanScrollRight(right);
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = trackRef.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollEdges) : null;
    ro?.observe(el);
    window.addEventListener('resize', updateScrollEdges);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScrollEdges);
    };
  }, [categories.length, updateScrollEdges]);

  useEffect(() => {
    return () => {
      if (shimmerTimerRef.current !== null) {
        window.clearTimeout(shimmerTimerRef.current);
      }
    };
  }, []);

  const handleSelect = (catKey: string, btnEl: HTMLButtonElement) => {
    setShimmerKey(catKey);
    if (shimmerTimerRef.current !== null) {
      window.clearTimeout(shimmerTimerRef.current);
    }
    shimmerTimerRef.current = window.setTimeout(() => setShimmerKey(null), 2100);

    btnEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    onSelectCategory(catKey);
  };

  const maskClass =
    canScrollLeft && canScrollRight
      ? 'maa-cat-mask-both'
      : canScrollLeft
        ? 'maa-cat-mask-left'
        : canScrollRight
          ? 'maa-cat-mask-right'
          : '';

  return (
    <div className="maa-cat-bar-wrap">
      {canScrollLeft && (
        <button
          type="button"
          className="maa-cat-scroll-btn left"
          aria-label="Scroll categories left"
          onClick={() => trackRef.current?.scrollBy({ left: -260, behavior: 'smooth' })}
        >
          <ChevronLeft size={16} />
        </button>
      )}

      <div
        ref={trackRef}
        className={`maa-cat-track ${maskClass}`.trim()}
        role="tablist"
        aria-label="Menu categories"
        onScroll={updateScrollEdges}
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === 'all'}
          className={`maa-cat-pill ${selectedCategory === 'all' ? 'maa-cat-pill--active' : ''} ${
            shimmerKey === 'all' ? 'maa-cat-pill--shimmer' : ''
          }`.trim()}
          onClick={e => handleSelect('all', e.currentTarget)}
        >
          <span className="maa-cat-icon">{getCategoryIcon('all')}</span>
          <span>{allLabel}</span>
          <span className="maa-cat-count">{totalCount}</span>
        </button>

        {categories.map(({ name, count }) => {
          const isActive = selectedCategory === name;
          return (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`maa-cat-pill ${isActive ? 'maa-cat-pill--active' : ''} ${
                shimmerKey === name ? 'maa-cat-pill--shimmer' : ''
              }`.trim()}
              onClick={e => handleSelect(name, e.currentTarget)}
            >
              <span className="maa-cat-icon">{getCategoryIcon(name)}</span>
              <span>{name}</span>
              <span className="maa-cat-count">{count}</span>
            </button>
          );
        })}
      </div>

      {canScrollRight && (
        <button
          type="button"
          className="maa-cat-scroll-btn right"
          aria-label="Scroll categories right"
          onClick={() => trackRef.current?.scrollBy({ left: 260, behavior: 'smooth' })}
        >
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}
