import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { publishOrderEvent } from '@/lib/qr-events.server';
import { settleTableOrders } from '@/lib/neon-db.server';

const settleSchema = z.object({
  table_id: z.string().uuid(),
});

export const Route = createFileRoute('/api/orders/settle-table')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const body = await request.json().catch(() => null);
        const parsed = settleSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: 'Invalid table ID.' }, { status: 400 });
        }
        const result = await settleTableOrders(parsed.data.table_id);
        for (const sessionId of result.closed_session_ids) {
          publishOrderEvent({ type: 'session.closed', sessionId, tableId: parsed.data.table_id });
        }
        return Response.json(result);
      },
    },
  },
});
