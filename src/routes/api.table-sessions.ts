import { createFileRoute } from '@tanstack/react-router';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { listManagerTableSessions } from '@/lib/neon-db.server';

export const Route = createFileRoute('/api/table-sessions')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const data = await listManagerTableSessions();
        return Response.json(data, {
          headers: { 'Cache-Control': 'no-store' },
        });
      },
    },
  },
});
