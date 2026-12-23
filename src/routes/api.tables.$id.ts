import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import {
  softDeleteTable,
  TableConflictError,
  TableNotFoundError,
  updateTable,
} from '@/lib/neon-db.server';

const patchTableSchema = z.object({
  table_number: z.number().int().min(1).max(999).optional(),
  label: z.string().trim().max(60).optional(),
  capacity: z.number().int().min(1).max(50).nullable().optional(),
  is_active: z.boolean().optional(),
});

export const Route = createFileRoute('/api/tables/$id')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        const body = await request.json().catch(() => null);
        const parsed = patchTableSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid table update.' },
            { status: 400 },
          );
        }
        try {
          const table = await updateTable(params.id, parsed.data);
          return Response.json({ table });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          if (err instanceof TableConflictError) {
            return Response.json({ error: err.message }, { status: 409 });
          }
          return Response.json({ error: 'Could not update table.' }, { status: 500 });
        }
      },
      DELETE: async ({ request, params }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();
        try {
          await softDeleteTable(params.id);
          return Response.json({ deleted: true });
        } catch (err) {
          if (err instanceof TableNotFoundError) {
            return Response.json({ error: err.message }, { status: 404 });
          }
          if (err instanceof TableConflictError) {
            return Response.json({ error: err.message }, { status: 409 });
          }
          return Response.json({ error: 'Could not delete table.' }, { status: 500 });
        }
      },
    },
  },
});
