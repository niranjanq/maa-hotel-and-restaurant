import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { isOwnerAuthenticated } from '@/lib/owner-auth.server';
import { createPresignedWebPUpload } from '@/lib/neon-storage.server';

const presignSchema = z.object({
  folder: z.enum(['menu', 'gallery', 'team']),
});

export const Route = createFileRoute('/api/storage/presign')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isManagerAuthenticated(request) && !isOwnerAuthenticated(request)) {
          return unauthorizedManagerResponse();
        }
        const body = await request.json().catch(() => null);
        const parsed = presignSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: 'Invalid upload folder.' }, { status: 400 });
        }
        try {
          const result = await createPresignedWebPUpload(parsed.data.folder);
          return Response.json(result);
        } catch (err) {
          return Response.json(
            { error: err instanceof Error ? err.message : 'Could not create presigned URL.' },
            { status: 500 },
          );
        }
      },
    },
  },
});
