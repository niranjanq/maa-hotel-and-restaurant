import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { createTable, listTables, TableConflictError } from '@/lib/qr-store.server';

const createTableSchema = z.object({
  table_number: z.number().int().min(1).max(999),
  label: z.string().trim().max(60).optional().default(''),
  capacity: z.number().int().min(1).max(50).nullable().optional().default(null),
});

export const Route = createFileRoute('/api/tables')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const url = new URL(request.url);
        const includeArchived = url.searchParams.get('archived') !== 'false';
        return Response.json({ tables: listTables(includeArchived) });
      },
      POST: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const body = await request.json().catch(() => null);
        const parsed = createTableSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid table details.' },
            { status: 400 },
          );
        }
        try {
          const table = createTable(parsed.data);
          return Response.json({ table }, { status: 201 });
        } catch (err) {
          if (err instanceof TableConflictError) {
            return Response.json({ error: err.message }, { status: 409 });
          }
          return Response.json({ error: 'Could not create table.' }, { status: 500 });
        }
      },
    },
  },
});
