import { createFileRoute } from '@tanstack/react-router';
import { isOwnerAuthenticated, unauthorizedOwnerResponse } from '@/lib/owner-auth.server';
import { listAllOwnerMenuItems, listQrOrders } from '@/lib/qr-store.server';

export const Route = createFileRoute('/api/owner/workspace')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isOwnerAuthenticated(request)) return unauthorizedOwnerResponse();
        const [items, orders] = await Promise.all([
          listAllOwnerMenuItems(),
          Promise.resolve(listQrOrders(100)),
        ]);
        return Response.json({ items, orders });
      },
    },
  },
});
