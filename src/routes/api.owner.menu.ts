import { createFileRoute } from '@tanstack/react-router';
import { isOwnerAuthenticated, unauthorizedOwnerResponse } from '@/lib/owner-auth.server';
import { saveOwnerMenuItem } from '@/lib/qr-store.server';
import { menuInput } from '@/lib/restaurant';

export const Route = createFileRoute('/api/owner/menu')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isOwnerAuthenticated(request)) return unauthorizedOwnerResponse();
        const body = await request.json().catch(() => null);
        const parsed = menuInput.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid dish details.' },
            { status: 400 },
          );
        }
        const item = saveOwnerMenuItem(parsed.data);
        return Response.json({ item }, { status: 200 });
      },
    },
  },
});
