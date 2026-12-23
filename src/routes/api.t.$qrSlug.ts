import { createFileRoute } from '@tanstack/react-router';
import { getActiveSessionSummaryForTable, getActiveTableBySlug, listMenuItems } from '@/lib/neon-db.server';

export const Route = createFileRoute('/api/t/$qrSlug')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const table = await getActiveTableBySlug(params.qrSlug);
        if (!table) {
          return Response.json(
            { error: 'This table QR is no longer active—please ask your server.' },
            { status: 404 },
          );
        }
        const [rows, activeSession] = await Promise.all([
          listMenuItems(true),
          getActiveSessionSummaryForTable(table.id),
        ]);
        const menu = rows.map(r => ({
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
          vegetarian: r.is_veg,
          available: r.is_available,
          created_at: r.created_at,
        }));
        return Response.json(
          {
            table: {
              table_number: table.table_number,
              label: table.label,
              capacity: table.capacity,
              qr_slug: table.qr_slug,
            },
            activeSession: activeSession
              ? {
                  id: activeSession.id,
                  session_token: activeSession.session_token,
                  guest_name: activeSession.guest_name,
                  table_number: activeSession.table_number,
                  opened_at: activeSession.opened_at,
                }
              : null,
            menu,
          },
          {
            headers: { 'Cache-Control': 'no-store' },
          },
        );
      },
    },
  },
});
