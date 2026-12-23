import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { isOwnerAuthenticated } from '@/lib/owner-auth.server';
import { deleteTeamMember, TableNotFoundError, upsertTeamMember } from '@/lib/neon-db.server';

const patchTeamSchema = z.object({
  name: z.string().trim().min(1).max(80),
  role_title: z.string().trim().min(1).max(80),
  group_type: z.enum(['OWNER', 'CHEF', 'STAFF']),
  bio_or_specialty: z.string().trim().max(500).optional(),
  image_url: z.string().trim().nullable().optional(),
  storage_key: z.string().trim().max(260).optional(),
  blur_placeholder: z.string().max(4000).optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  is_visible: z.boolean().optional(),
});

export const Route = createFileRoute('/api/team/$id')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        if (!isManagerAuthenticated(request) && !isOwnerAuthenticated(request)) {
          return unauthorizedManagerResponse();
        }
        const body = await request.json().catch(() => null);
        const parsed = patchTeamSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid team member update.' },
            { status: 400 },
          );
        }
        try {
          const member = await upsertTeamMember({ id: params.id, ...parsed.data });
          return Response.json({ member });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          return Response.json({ error: 'Could not update team member.' }, { status: 500 });
        }
      },
      DELETE: async ({ request, params }) => {
        if (!isManagerAuthenticated(request) && !isOwnerAuthenticated(request)) {
          return unauthorizedManagerResponse();
        }
        try {
          await deleteTeamMember(params.id);
          return Response.json({ ok: true });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          return Response.json({ error: 'Could not delete team member.' }, { status: 500 });
        }
      },
    },
  },
});
