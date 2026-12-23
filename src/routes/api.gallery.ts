import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import {
  createGalleryImage,
  deleteGalleryImage,
  GalleryLimitError,
  listGalleryImages,
  TableNotFoundError,
  updateGalleryImage,
} from '@/lib/neon-db.server';

const createSchema = z.object({
  image_url: z.string().trim().min(1).max(500),
  storage_key: z.string().trim().min(1).max(300),
  blur_placeholder: z.string().trim().max(2000).default(''),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  caption: z.string().trim().max(200).optional().default(''),
  category: z.string().trim().max(60).optional().default('AMBIENCE'),
  is_featured_hero: z.boolean().optional().default(false),
  sort_order: z.number().int().min(0).max(100).optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  is_visible: z.boolean().optional(),
  is_featured_hero: z.boolean().optional(),
  caption: z.string().trim().max(200).optional(),
});

export const Route = createFileRoute('/api/gallery')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const includeAll = url.searchParams.get('all') === 'true' && isManagerAuthenticated(request);
        const images = await listGalleryImages(!includeAll);
        return Response.json(
          { images },
          {
            headers: includeAll
              ? { 'Cache-Control': 'no-store' }
              : { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' },
          },
        );
      },
      POST: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const body = await request.json().catch(() => null);
        const parsed = createSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid gallery image payload.' },
            { status: 400 },
          );
        }
        try {
          const image = await createGalleryImage(parsed.data);
          return Response.json({ image }, { status: 201 });
        } catch (err) {
          if (err instanceof GalleryLimitError || (err instanceof Error && err.message.includes('15-photo'))) {
            return Response.json({ error: err.message }, { status: 409 });
          }
          return Response.json({ error: 'Could not save gallery image.' }, { status: 500 });
        }
      },
      PATCH: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const body = await request.json().catch(() => null);
        const parsed = patchSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: 'Invalid gallery update.' }, { status: 400 });
        }
        try {
          const image = await updateGalleryImage(parsed.data.id, {
            is_visible: parsed.data.is_visible,
            is_featured_hero: parsed.data.is_featured_hero,
            caption: parsed.data.caption,
          });
          return Response.json({ image });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          return Response.json({ error: 'Could not update gallery image.' }, { status: 500 });
        }
      },
      DELETE: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) return Response.json({ error: 'Missing image id.' }, { status: 400 });
        try {
          await deleteGalleryImage(id);
          return Response.json({ deleted: true });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          return Response.json({ error: 'Could not delete gallery image.' }, { status: 500 });
        }
      },
    },
  },
});
