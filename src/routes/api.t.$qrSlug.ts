import { createFileRoute } from '@tanstack/react-router';
import { getActiveTableBySlug, getAuthoritativeAvailableMenu } from '@/lib/qr-store.server';

export const Route = createFileRoute('/api/t/$qrSlug')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const table = getActiveTableBySlug(params.qrSlug);
        if (!table) {
          return Response.json(
            { error: 'This table QR is no longer active—please ask your server.' },
            { status: 404 },
          );
        }
        const menu = await getAuthoritativeAvailableMenu();
        return Response.json({
          table: {
            table_number: table.table_number,
            label: table.label,
            capacity: table.capacity,
            qr_slug: table.qr_slug,
          },
          menu,
        });
      },
    },
  },
});
