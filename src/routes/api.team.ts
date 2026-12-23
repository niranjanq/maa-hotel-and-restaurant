import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { isOwnerAuthenticated } from '@/lib/owner-auth.server';
import { listTeamMembers, upsertTeamMember } from '@/lib/neon-db.server';

const createTeamSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(80),
  role_title: z.string().trim().min(1, 'Role title is required.').max(80),
  group_type: z.enum(['OWNER', 'CHEF', 'STAFF']).default('CHEF'),
  bio_or_specialty: z.string().trim().max(500).optional().default(''),
  image_url: z.string().trim().nullable().optional(),
  storage_key: z.string().trim().max(260).optional().default(''),
  blur_placeholder: z.string().max(4000).optional().default(''),
  sort_order: z.number().int().min(0).max(999).optional().default(0),
  is_visible: z.boolean().optional().default(true),
});

export const Route = createFileRoute('/api/team')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const wantAll = url.searchParams.get('all') === 'true';
        if (wantAll && !isManagerAuthenticated(request) && !isOwnerAuthenticated(request)) {
          return unauthorizedManagerResponse();
        }
        const members = await listTeamMembers(!wantAll);
        return Response.json(
          { members },
          wantAll
            ? { headers: { 'Cache-Control': 'no-store' } }
            : {
                headers: {
                  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
                },
              },
        );
      },
      POST: async ({ request }) => {
        if (!isManagerAuthenticated(request) && !isOwnerAuthenticated(request)) {
          return unauthorizedManagerResponse();
        }
        const body = await request.json().catch(() => null);
        const parsed = createTeamSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid team member.' },
            { status: 400 },
          );
        }
        const member = await upsertTeamMember(parsed.data);
        return Response.json({ member }, { status: 201 });
      },
    },
  },
});
