import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { publishOrderEvent } from '@/lib/qr-events.server';
import { OrderValidationError, updateQrOrderStatus } from '@/lib/neon-db.server';

const statusSchema = z.object({
  status: z.enum(['NEW', 'RECEIVED', 'PREPARING', 'SERVED', 'PAID', 'CANCELLED']),
  cancellation_reason: z.string().trim().max(240).optional(),
});

export const Route = createFileRoute('/api/orders/$id')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const body = await request.json().catch(() => null);
        const parsed = statusSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: 'Invalid order status.' }, { status: 400 });
        }
        try {
          const order = await updateQrOrderStatus(
            params.id,
            parsed.data.status,
            parsed.data.cancellation_reason,
          );
          publishOrderEvent({ type: 'order.updated', order });
          return Response.json({ order });
        } catch (err) {
          if (err instanceof OrderValidationError) {
            return Response.json({ error: err.message }, { status: err.status });
          }
          return Response.json({ error: 'Could not update order status.' }, { status: 500 });
        }
      },
    },
  },
});
