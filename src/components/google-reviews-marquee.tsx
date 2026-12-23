import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Star } from 'lucide-react';
import { useState } from 'react';
import type { GoogleReviewItem, ReviewsApiResponse } from '@/routes/api.reviews';

const DEFAULT_MAPS_LINK =
  (import.meta.env['VITE_RESTAURANT_MAPS_LINK'] as string | undefined) ||
  'https://www.google.com/maps/search/?api=1&query=MAA+HOTEL+AND+RESTAURANT+Chandipur+Srikona+Odisha&query_place_id=ChIJZ4uUcADzHDoRyHUyxnUwjXo';

function ReviewAvatar({ name, photoUri }: { name: string; photoUri: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (name.trim()[0] || 'G').toUpperCase();

  if (photoUri && !imgFailed) {
    return (
      <img
        src={photoUri}
        alt={name}
        width={38}
        height={38}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="review-avatar-img"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <span className="review-avatar-fallback" aria-hidden="true">
      {initial}
    </span>
  );
}

function ReviewCard({ review }: { review: GoogleReviewItem }) {
  const [expanded, setExpanded] = useState(false);
  const stars = Math.max(1, Math.min(5, Math.round(review.rating)));

  return (
    <article className="google-review-card">
      <div className="review-card-head">
        <ReviewAvatar name={review.authorName} photoUri={review.authorPhotoUri} />
        <div className="review-author-meta">
          <strong>{review.authorName}</strong>
          <div className="review-stars-row" aria-label={`${stars} out of 5 stars`}>
            <span className="review-stars">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={13}
                  fill={i < stars ? '#F59E0B' : 'transparent'}
                  stroke={i < stars ? '#F59E0B' : '#CBD5E1'}
                />
              ))}
            </span>
            {review.relativeTime && <small>{review.relativeTime}</small>}
          </div>
        </div>
      </div>

      <p
        className={expanded ? 'review-quote expanded' : 'review-quote'}
        onClick={() => setExpanded(e => !e)}
        title="Click to expand or collapse review"
      >
        “{review.text}”
      </p>

      <div className="review-card-foot">
        <span className="google-attribution-pill">
          <span className="google-g-dot" aria-hidden="true">
            G
          </span>
          Posted on Google
        </span>
      </div>
    </article>
  );
}

export function GoogleReviewsMarquee() {
  const { data } = useQuery<ReviewsApiResponse>({
    queryKey: ['google-reviews'],
    queryFn: async () => {
      const res = await fetch('/api/reviews');
      if (!res.ok) throw new Error('Could not load reviews');
      return (await res.json()) as ReviewsApiResponse;
    },
    staleTime: 6 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
  });

  if (!data || data.reviews.length === 0) return null;

  const mapsUri = data.googleMapsUri || DEFAULT_MAPS_LINK;
  const loopReviews = [...data.reviews, ...data.reviews];

  return (
    <section className="reviews-marquee-section" id="reviews" aria-label="Guest reviews on Google">
      <div className="reviews-marquee-header">
        <div>
          <span className="eyebrow">GUEST LOVE ON GOOGLE</span>
          <div className="reviews-title-row">
            <h2>What diners say about Maa</h2>
            <span className="reviews-aggregate-badge">
              <Star size={15} fill="#F59E0B" stroke="#F59E0B" />
              <strong>{data.rating.toFixed(1)}</strong>
              <span>· {data.userRatingCount} Google Reviews</span>
            </span>
          </div>
        </div>
        <a
          href={mapsUri}
          target="_blank"
          rel="noopener noreferrer"
          className="reviews-cta-link"
        >
          See All / Write a Review
          <ArrowUpRight size={16} />
        </a>
      </div>

      <div className="reviews-marquee-viewport">
        <div className="reviews-marquee-track">
          {loopReviews.map((review, idx) => (
            <ReviewCard key={`${review.id}-${idx}`} review={review} />
          ))}
        </div>
      </div>
    </section>
  );
}
