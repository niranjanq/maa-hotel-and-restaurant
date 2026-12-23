import { createFileRoute } from '@tanstack/react-router';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { isOwnerAuthenticated } from '@/lib/owner-auth.server';

const SAFE_KEY_RE = /^(menu|gallery)\/[a-zA-Z0-9_-]+\.webp$/;

export const Route = createFileRoute('/api/storage/local-upload')({
  server: {
    handlers: {
      PUT: async ({ request }) => {
        if (!isManagerAuthenticated(request) && !isOwnerAuthenticated(request)) {
          return unauthorizedManagerResponse();
        }
        const url = new URL(request.url);
        const key = (url.searchParams.get('key') || '').trim();
        if (!SAFE_KEY_RE.test(key)) {
          return Response.json({ error: 'Invalid upload key.' }, { status: 400 });
        }

        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.byteLength === 0 || bytes.byteLength > 5 * 1024 * 1024) {
          return Response.json({ error: 'Invalid image size.' }, { status: 400 });
        }

        const dest = join(process.cwd(), 'public', 'uploads', key);
        mkdirSync(join(dest, '..'), { recursive: true });
        writeFileSync(dest, bytes);

        return Response.json({
          image_url: `/uploads/${key}`,
          storage_key: `local:${key}`,
        });
      },
    },
  },
});
