import { createFileRoute } from '@tanstack/react-router';
import { isManagerAuthenticated, unauthorizedManagerResponse } from '@/lib/manager-auth.server';
import { subscribeOrderEvents } from '@/lib/qr-events.server';

export const Route = createFileRoute('/api/orders/stream')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isManagerAuthenticated(request)) return unauthorizedManagerResponse();

        const encoder = new TextEncoder();
        let cleanup: (() => void) | undefined;

        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const send = (chunk: string) => {
              controller.enqueue(encoder.encode(chunk));
            };

            send(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

            const unsubscribe = subscribeOrderEvents(event => {
              send(`event: ${event.type}\ndata: ${JSON.stringify(event.order)}\n\n`);
            });

            const heartbeat = setInterval(() => {
              try {
                send(': keep-alive\n\n');
              } catch {
                clearInterval(heartbeat);
              }
            }, 25000);

            cleanup = () => {
              clearInterval(heartbeat);
              unsubscribe();
            };

            request.signal.addEventListener('abort', () => {
              cleanup?.();
              try {
                controller.close();
              } catch {
                // Already closed
              }
            });
          },
          cancel() {
            cleanup?.();
          },
        });

        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
          },
        });
      },
    },
  },
});
