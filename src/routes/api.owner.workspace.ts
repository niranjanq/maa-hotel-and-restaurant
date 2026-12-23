import { createFileRoute } from '@tanstack/react-router';
import { isOwnerAuthenticated, unauthorizedOwnerResponse } from '@/lib/owner-auth.server';
import { listMenuItems, listQrOrders } from '@/lib/neon-db.server';

export const Route = createFileRoute('/api/owner/workspace')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isOwnerAuthenticated(request)) return unauthorizedOwnerResponse();
        const [rows, orders] = await Promise.all([listMenuItems(false), listQrOrders(100)]);
        const items = rows.map(r => ({
          id: r.id,
          name_en: r.name,
          name_hi: r.name_hi,
          name_or: r.name_or,
          description_en: r.description,
          description_hi: r.description_hi,
          description_or: r.description_or,
          price_paise: r.price,
          category: r.category,
          image_key: 'thali',
          image_url: r.image_url,
          portion: r.portion,
          storage_key: r.storage_key,
          vegetarian: r.is_veg,
          available: r.is_available,
          created_at: r.created_at,
        }));
        return Response.json({ items, orders });
      },
    },
  },
});
