import { createFileRoute } from '@tanstack/react-router';
import { getOrderByIdWithToken } from '@/lib/neon-db.server';

export const Route = createFileRoute('/api/orders/$id/status')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const token = (url.searchParams.get('token') || '').trim();
        if (!token) {
          return Response.json({ error: 'Tracking token required.' }, { status: 401 });
        }
        const order = await getOrderByIdWithToken(params.id, token);
        if (!order) {
          return Response.json({ error: 'Order not found or invalid tracking token.' }, { status: 404 });
        }
        return Response.json({ order }, { headers: { 'Cache-Control': 'no-store' } });
      },
    },
  },
});
