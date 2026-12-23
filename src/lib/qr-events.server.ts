import type { QrOrderWithItems } from './qr-types';

export type OrderStreamEvent =
  | { type: 'order.created'; order: QrOrderWithItems }
  | { type: 'order.updated'; order: QrOrderWithItems }
  | { type: 'session.closed'; sessionId: string; tableId: string };

type Listener = (event: OrderStreamEvent) => void;

const globalForBus = globalThis as unknown as {
  __maaQrOrderListeners?: Set<Listener>;
};

const listeners = (globalForBus.__maaQrOrderListeners ??= new Set<Listener>());

/** Subscribe to real-time order events for SSE streaming. */
export function subscribeOrderEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Broadcast an order event to all connected manager dashboards. */
export function publishOrderEvent(event: OrderStreamEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      listeners.delete(listener);
    }
  }
}
