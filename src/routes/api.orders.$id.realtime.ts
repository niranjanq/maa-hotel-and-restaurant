import { createFileRoute } from '@tanstack/react-router';
import { getOrderByIdWithToken } from '@/lib/neon-db.server';
import { getSealedSingleOrderQuery } from '@/lib/neon-realtime.server';

async function handleCustomerRealtime(orderId: string, token: string): Promise<Response> {
  if (!token.trim()) {
    return Response.json({ error: 'Tracking token required.' }, { status: 401 });
  }
  const order = await getOrderByIdWithToken(orderId, token);
  if (!order) {
    return Response.json({ error: 'Order not found or invalid tracking token.' }, { status: 404 });
  }
  try {
    const payload = await getSealedSingleOrderQuery(order.id);
    return Response.json(payload, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json(
      { url: null, sealedQuery: null, fallback: 'sse' },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const Route = createFileRoute('/api/orders/$id/realtime')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get('token') || '';
        return handleCustomerRealtime(params.id, token);
      },
      POST: async ({ request, params }) => {
        const body = (await request.json().catch(() => null)) as { tracking_token?: string } | null;
        return handleCustomerRealtime(params.id, body?.tracking_token || '');
      },
    },
  },
});
