import { Pool } from '@neondatabase/serverless';
import { MAA_MENU_SEED } from '../src/lib/maa-menu-seed.ts';

async function main() {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error('DATABASE_URL is missing. Run with --env-file=.env');
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Ensure schema supports dynamic categories, portion, and is_veg
    await client.query(`
      ALTER TABLE menu_items DROP CONSTRAINT IF EXISTS menu_items_category_check;
      ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS portion TEXT NOT NULL DEFAULT '';
      ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS is_veg BOOLEAN NOT NULL DEFAULT false;
    `);

    // Clear pre-launch test orders so legacy demo menu rows can be cleanly removed
    await client.query('DELETE FROM order_items');
    await client.query('DELETE FROM orders');

    // Remove legacy 17-item demo rows not in the 145-item catalog
    const seedKeys = new Set(MAA_MENU_SEED.map(i => `${i.category}::${i.name}`));
    const existing = await client.query<{ id: string; category: string; name: string }>(
      'SELECT id, category, name FROM menu_items',
    );
    const toDelete = existing.rows
      .filter(r => !seedKeys.has(`${r.category}::${r.name}`))
      .map(r => r.id);

    if (toDelete.length > 0) {
      await client.query('DELETE FROM menu_items WHERE id = ANY($1::uuid[])', [toDelete]);
    }

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS menu_items_category_name_uidx
        ON menu_items(category, name);
    `);

    for (const item of MAA_MENU_SEED) {
      await client.query(
        `
        INSERT INTO menu_items (
          name, category, portion, price, is_veg, is_available, image_url, storage_key
        ) VALUES ($1, $2, $3, $4, $5, true, $6, '')
        ON CONFLICT (category, name) DO UPDATE SET
          portion = EXCLUDED.portion,
          price = EXCLUDED.price,
          is_veg = EXCLUDED.is_veg,
          is_available = true,
          image_url = CASE
            WHEN menu_items.storage_key <> '' THEN menu_items.image_url
            ELSE EXCLUDED.image_url
          END,
          updated_at = now()
        `,
        [item.name, item.category, item.portion, item.price_paise, item.is_veg, item.image_url],
      );
    }

    await client.query('COMMIT');

    const countRes = await client.query<{ c: string; veg: string; nonveg: string }>(
      `SELECT
         COUNT(*)::text AS c,
         COUNT(*) FILTER (WHERE is_veg = true)::text AS veg,
         COUNT(*) FILTER (WHERE is_veg = false)::text AS nonveg
       FROM menu_items WHERE is_available = true`,
    );
    const catRes = await client.query<{ category: string; c: string }>(
      `SELECT category, COUNT(*)::text AS c FROM menu_items WHERE is_available = true GROUP BY category ORDER BY MIN(created_at)`,
    );

    console.log('Seed complete:', countRes.rows[0]);
    console.log('Categories:', catRes.rows);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
