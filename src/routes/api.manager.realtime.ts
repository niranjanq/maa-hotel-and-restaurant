import { createFileRoute } from '@tanstack/react-router';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { getSealedOrdersQuery } from '@/lib/neon-realtime.server';

export const Route = createFileRoute('/api/manager/realtime')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        try {
          const payload = await getSealedOrdersQuery();
          return Response.json(payload, {
            headers: { 'Cache-Control': 'no-store' },
          });
        } catch {
          return Response.json(
            { url: null, sealedQuery: null, fallback: 'sse' },
            { headers: { 'Cache-Control': 'no-store' } },
          );
        }
      },
    },
  },
});
