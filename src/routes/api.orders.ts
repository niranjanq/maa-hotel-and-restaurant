import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { getIstScheduleStatus } from '@/lib/ist-schedule';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { publishOrderEvent } from '@/lib/qr-events.server';
import { createQrOrder, listQrOrders, OrderValidationError } from '@/lib/neon-db.server';

const createOrderSchema = z.object({
  qr_slug: z.string().trim().min(1).max(64),
  customer_name: z.string().trim().min(1, 'Please enter your name.').max(80),
  customer_email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default('')
    .refine(val => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), 'Please enter a valid email address.'),
  source: z.enum(['QR', 'WEBSITE']).optional(),
  items: z
    .array(
      z.object({
        menu_item_id: z.string().uuid('Invalid dish ID.'),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1, 'Please select at least one dish.')
    .max(40),
});

export const Route = createFileRoute('/api/orders')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const orders = await listQrOrders();
        return Response.json({ orders });
      },
      POST: async ({ request }) => {
        const ist = getIstScheduleStatus();
        if (!ist.isOpen) {
          return Response.json(
            { code: 'RESTAURANT_CLOSED', error: ist.message },
            { status: 403 },
          );
        }
        const body = await request.json().catch(() => null);
        const parsed = createOrderSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid order request.' },
            { status: 400 },
          );
        }
        try {
          const { order, session } = await createQrOrder(parsed.data);
          publishOrderEvent({ type: 'order.created', order });
          return Response.json(
            { order, tracking_token: order.tracking_token ?? '', session },
            { status: 201 },
          );
        } catch (err) {
          if (err instanceof OrderValidationError) {
            return Response.json({ error: err.message }, { status: err.status });
          }
          return Response.json({ error: 'Order could not be placed. Please try again.' }, { status: 500 });
        }
      },
    },
  },
});
