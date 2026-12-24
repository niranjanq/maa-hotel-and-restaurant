const DEFAULT_MAPS_LINK =
  'https://www.google.com/maps/search/?api=1&query=MAA+HOTEL+AND+RESTAURANT+Chandipur+Srikona+Odisha&query_place_id=ChIJZ4uUcADzHDoRyHUyxnUwjXo';

export const restaurantInfo = {
  name: 'MAA Hotel and Restaurant',
  phone: '093370 89740',
  phoneDisplay: '093370 89740',
  telHref: 'tel:+919337089740',
  phoneHref: 'tel:+919337089740',
  address: 'Chandipur, Srikona, Odisha 756025',
  placeId: 'ChIJZ4uUcADzHDoRyHUyxnUwjXo',
  rating: 4.7,
  reviewCount: 209,
  mapsLink:
    (import.meta.env['VITE_RESTAURANT_MAPS_LINK'] as string | undefined) || DEFAULT_MAPS_LINK,
  email:
    (import.meta.env['VITE_RESTAURANT_EMAIL'] as string | undefined) ||
    'contact@maahotelandrestaurant.in',
} as const;
