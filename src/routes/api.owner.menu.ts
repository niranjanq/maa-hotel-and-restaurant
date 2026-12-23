import { createFileRoute } from '@tanstack/react-router';
import { isOwnerAuthenticated, unauthorizedOwnerResponse } from '@/lib/owner-auth.server';
import { upsertMenuItem } from '@/lib/neon-db.server';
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
        const d = parsed.data;
        const item = await upsertMenuItem({
          id: d.id,
          name: d.name_en,
          name_hi: d.name_hi,
          name_or: d.name_or,
          description: d.description_en,
          description_hi: d.description_hi,
          description_or: d.description_or,
          price: d.price_paise,
          category: d.category,
          is_veg: d.vegetarian,
          is_available: d.available,
        });
        return Response.json({ item }, { status: 200 });
      },
    },
  },
});
