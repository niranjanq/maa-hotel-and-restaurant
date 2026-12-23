import { createFileRoute } from '@tanstack/react-router';

export interface GoogleReviewItem {
  id: string;
  authorName: string;
  authorPhotoUri: string;
  rating: number;
  relativeTime: string;
  text: string;
  publishTime: string;
  isFallback?: boolean | undefined;
}

export interface ReviewsApiResponse {
  source: 'google_places' | 'fallback';
  rating: number;
  userRatingCount: number;
  googleMapsUri: string;
  reviews: GoogleReviewItem[];
  cachedAt: string;
}

const DEFAULT_PLACE_ID = 'ChIJZ4uUcADzHDoRyHUyxnUwjXo';
const DEFAULT_MAPS_LINK =
  'https://www.google.com/maps/search/?api=1&query=MAA+HOTEL+AND+RESTAURANT+Chandipur+Srikona+Odisha&query_place_id=ChIJZ4uUcADzHDoRyHUyxnUwjXo';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours (~4 calls/day)

const globalForReviews = globalThis as unknown as {
  __maaReviewsCache?: {
    key: string;
    expiresAt: number;
    payload: ReviewsApiResponse;
  };
};

const FALLBACK_REVIEWS: GoogleReviewItem[] = [
  {
    id: 'fallback-1',
    authorName: 'Subham Mohanty',
    authorPhotoUri: '',
    rating: 5,
    relativeTime: '2 weeks ago',
    text: 'Best coastal dining near Chandipur beach. The Chicken Biryani and Crab Masala were fresh, aromatic, and served piping hot.',
    publishTime: '',
    isFallback: true,
  },
  {
    id: 'fallback-2',
    authorName: 'Ananya Senapati',
    authorPhotoUri: '',
    rating: 5,
    relativeTime: '1 month ago',
    text: 'Pocket-friendly prices and generous portions. We ordered the Special Veg Thali and Egg Tadka with Butter Tandoori Roti — felt just like home.',
    publishTime: '',
    isFallback: true,
  },
  {
    id: 'fallback-3',
    authorName: 'Ritwik Das',
    authorPhotoUri: '',
    rating: 5,
    relativeTime: '3 weeks ago',
    text: 'Stopped by after visiting Chandipur sea beach. Quick table service, very clean family seating, and the Fish Thali is a must-try.',
    publishTime: '',
    isFallback: true,
  },
  {
    id: 'fallback-4',
    authorName: 'Priyanka Panda',
    authorPhotoUri: '',
    rating: 4,
    relativeTime: '1 month ago',
    text: 'Loved the Chicken Handi and Laccha Paratha for dinner. Easy QR ordering right from our table without waiting around.',
    publishTime: '',
    isFallback: true,
  },
  {
    id: 'fallback-5',
    authorName: 'Debashis Nayak',
    authorPhotoUri: '',
    rating: 5,
    relativeTime: '2 months ago',
    text: 'Great seafood and warm hospitality in Srikona. Prawn Curry and Chilli Chicken were flavourful and freshly cooked to order.',
    publishTime: '',
    isFallback: true,
  },
];

function buildFallbackPayload(mapsLink: string): ReviewsApiResponse {
  return {
    source: 'fallback',
    rating: 4.7,
    userRatingCount: 209,
    googleMapsUri: mapsLink,
    reviews: FALLBACK_REVIEWS,
    cachedAt: new Date().toISOString(),
  };
}

export const Route = createFileRoute('/api/reviews')({
  server: {
    handlers: {
      GET: async () => {
        const placeId = (process.env['GOOGLE_PLACE_ID'] || DEFAULT_PLACE_ID).trim();
        const apiKey = (process.env['GOOGLE_PLACES_API_KEY'] || '').trim();
        const mapsLink = (process.env['VITE_RESTAURANT_MAPS_LINK'] || DEFAULT_MAPS_LINK).trim();
        const cacheKey = `${placeId}:${apiKey ? 'live' : 'fallback'}`;

        const cached = globalForReviews.__maaReviewsCache;
        if (cached && cached.key === cacheKey && Date.now() < cached.expiresAt) {
          return Response.json(cached.payload, {
            headers: {
              'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400',
            },
          });
        }

        let payload: ReviewsApiResponse | null = null;

        if (apiKey) {
          try {
            const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
              headers: {
                'X-Goog-Api-Key': apiKey,
                'X-Goog-FieldMask': 'rating,userRatingCount,reviews,googleMapsUri',
              },
            });
            if (res.ok) {
              const data = (await res.json()) as {
                rating?: number;
                userRatingCount?: number;
                googleMapsUri?: string;
                reviews?: Array<{
                  name?: string;
                  rating?: number;
                  relativePublishTimeDescription?: string;
                  publishTime?: string;
                  text?: { text?: string };
                  originalText?: { text?: string };
                  authorAttribution?: {
                    displayName?: string;
                    photoUri?: string;
                  };
                }>;
              };

              const mapped: GoogleReviewItem[] = (data.reviews ?? [])
                .map((r, idx) => {
                  const text = (r.text?.text ?? r.originalText?.text ?? '').trim();
                  return {
                    id: r.name || `google-review-${idx}`,
                    authorName: r.authorAttribution?.displayName?.trim() || 'Google Guest',
                    authorPhotoUri: r.authorAttribution?.photoUri?.trim() || '',
                    rating: Number(r.rating ?? 5),
                    relativeTime: r.relativePublishTimeDescription?.trim() || '',
                    text,
                    publishTime: r.publishTime ?? '',
                  };
                })
                .filter(r => r.text.length > 0);

              if (mapped.length > 0) {
                payload = {
                  source: 'google_places',
                  rating: Number(data.rating ?? 4.7),
                  userRatingCount: Number(data.userRatingCount ?? mapped.length),
                  googleMapsUri: data.googleMapsUri?.trim() || mapsLink,
                  reviews: mapped,
                  cachedAt: new Date().toISOString(),
                };
              }
            }
          } catch {
            // Fall through to graceful fallback
          }
        }

        if (!payload) {
          payload = buildFallbackPayload(mapsLink);
        }

        globalForReviews.__maaReviewsCache = {
          key: cacheKey,
          expiresAt: Date.now() + CACHE_TTL_MS,
          payload,
        };

        return Response.json(payload, {
          headers: {
            'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400',
          },
        });
      },
    },
  },
});
