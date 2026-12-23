import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { deleteMenuItem, listMenuItems, TableNotFoundError, upsertMenuItem } from '@/lib/neon-db.server';

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  name_hi: z.string().trim().max(120).optional().default(''),
  name_or: z.string().trim().max(120).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  description_hi: z.string().trim().max(500).optional().default(''),
  description_or: z.string().trim().max(500).optional().default(''),
  category: z.string().trim().min(1).max(80),
  portion: z.string().trim().max(60).optional().default('Regular'),
  price: z.number().int().min(0).max(10000000),
  is_veg: z.boolean(),
  is_available: z.boolean(),
  image_url: z.string().trim().max(500).optional(),
  storage_key: z.string().trim().max(300).optional(),
});

export const Route = createFileRoute('/api/menu')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const includeAll = url.searchParams.get('all') === 'true' && isManagerAuthenticated(request);
        try {
          const items = await listMenuItems(!includeAll);
          return Response.json(
            { items },
            {
              headers: includeAll
                ? { 'Cache-Control': 'no-store' }
                : { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' },
            },
          );
        } catch (err) {
          return Response.json(
            { error: err instanceof Error ? err.message : 'Menu database temporarily unreachable.' },
            { status: 503 },
          );
        }
      },
      POST: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const body = await request.json().catch(() => null);
        const parsed = upsertSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid menu item.' },
            { status: 400 },
          );
        }
        try {
          const item = await upsertMenuItem(parsed.data);
          return Response.json({ item });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          return Response.json({ error: 'Could not save menu item.' }, { status: 500 });
        }
      },
      DELETE: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) return Response.json({ error: 'Missing item id.' }, { status: 400 });
        try {
          await deleteMenuItem(id);
          return Response.json({ deleted: true });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          return Response.json({ error: 'Could not delete menu item.' }, { status: 500 });
        }
      },
    },
  },
});
