import { createFileRoute } from '@tanstack/react-router';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { rotateTableQr, TableNotFoundError } from '@/lib/neon-db.server';

export const Route = createFileRoute('/api/tables/$id/rotate-qr')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        try {
          const table = await rotateTableQr(params.id);
          return Response.json({ table });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          return Response.json({ error: 'Could not rotate QR code.' }, { status: 500 });
        }
      },
    },
  },
});
