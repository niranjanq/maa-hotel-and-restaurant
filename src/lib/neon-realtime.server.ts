import { createRealtime, pgParam, rawSql } from '@neon/realtime/server';
import { ensureNeonSchema } from './neon-db.server';

function getDatabaseName(): string {
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is missing.');
  return new URL(url).pathname.replace(/^\/+/, '') || 'neondb';
}

/** Seal the live orders SQL query so /manager can subscribe via Neon Realtime WebSocket. */
export async function getSealedOrdersQuery() {
  await ensureNeonSchema();
  const url = process.env['NEON_REALTIME_URL'];
  const secret = process.env['NEON_REALTIME_SECRET'];
  if (!url || !secret) {
    throw new Error('NEON_REALTIME_URL or NEON_REALTIME_SECRET is missing.');
  }

  const realtime = createRealtime({
    secret,
    db: getDatabaseName(),
  });

  const sealedQuery = await realtime.seal({
    query: rawSql(
      'SELECT id, order_code, table_id, table_number_snapshot, customer_name, customer_email, total_amount, status, received_at, preparing_at, served_at, paid_at, created_at, updated_at FROM orders ORDER BY created_at DESC LIMIT 150',
    ),
  });

  return { url, sealedQuery };
}

/** Seal a customer-scoped Neon Realtime query restricted strictly to WHERE id = <orderId>. */
export async function getSealedSingleOrderQuery(orderId: string) {
  await ensureNeonSchema();
  const url = process.env['NEON_REALTIME_URL'];
  const secret = process.env['NEON_REALTIME_SECRET'];
  if (!url || !secret) {
    throw new Error('NEON_REALTIME_URL or NEON_REALTIME_SECRET is missing.');
  }

  const realtime = createRealtime({
    secret,
    db: getDatabaseName(),
  });

  const sealedQuery = await realtime.seal({
    query: rawSql(
      'SELECT id, order_code, table_number_snapshot, total_amount, status, received_at, preparing_at, served_at, paid_at, updated_at FROM orders WHERE id = $1',
      [pgParam.text('uuid', orderId)],
    ),
  });

  return { url, sealedQuery };
}

/** Seal customer-scoped Neon Realtime queries restricted strictly to a single table_sessions.id. */
export async function getSealedTableSessionQueries(sessionId: string) {
  await ensureNeonSchema();
  const url = process.env['NEON_REALTIME_URL'];
  const secret = process.env['NEON_REALTIME_SECRET'];
  if (!url || !secret) {
    throw new Error('NEON_REALTIME_URL or NEON_REALTIME_SECRET is missing.');
  }

  const realtime = createRealtime({
    secret,
    db: getDatabaseName(),
  });

  const [sessionQuery, ordersQuery] = await Promise.all([
    realtime.seal({
      query: rawSql(
        'SELECT id, status, closed_at FROM table_sessions WHERE id = $1',
        [pgParam.text('uuid', sessionId)],
      ),
    }),
    realtime.seal({
      query: rawSql(
        'SELECT id, order_code, session_id, table_number_snapshot, total_amount, status, received_at, preparing_at, served_at, paid_at, updated_at FROM orders WHERE session_id = $1 ORDER BY created_at ASC',
        [pgParam.text('uuid', sessionId)],
      ),
    }),
  ]);

  return { url, sessionQuery, ordersQuery };
}
