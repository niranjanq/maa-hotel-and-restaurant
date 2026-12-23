import { createServerFn } from '@tanstack/react-start';
import { MAA_MENU_SEED } from './maa-menu-seed';
import { orderInput, type MenuItem } from './restaurant';

export const getMenu = createServerFn({ method: 'GET' }).handler(async (): Promise<MenuItem[]> => {
  try {
    const { listMenuItems } = await import('./neon-db.server');
    const rows = await listMenuItems(true);
    return rows.map(r => ({
      id: r.id,
      name_en: r.name,
      name_hi: r.name_hi,
      name_or: r.name_or,
      description_en: r.description,
      description_hi: r.description_hi,
      description_or: r.description_or,
      price_paise: r.price,
      category: r.category,
      image_key: 'thali',
      image_url: r.image_url,
      portion: r.portion,
      storage_key: r.storage_key,
      vegetarian: r.is_veg,
      available: r.is_available,
      created_at: r.created_at,
    }));
  } catch {
    return MAA_MENU_SEED.map((item, idx) => ({
      id: `seed-${idx + 1}`,
      name_en: item.name,
      name_hi: '',
      name_or: '',
      description_en: '',
      description_hi: '',
      description_or: '',
      price_paise: item.price_paise,
      category: item.category,
      image_key: 'thali',
      image_url: item.image_url,
      portion: item.portion,
      storage_key: '',
      vegetarian: item.is_veg,
      available: true,
      created_at: '',
    }));
  }
});

export const placeOrder = createServerFn({ method: 'POST' })
  .validator(orderInput)
  .handler(async ({ data }) => {
    const { getIstScheduleStatus } = await import('./ist-schedule');
    const ist = getIstScheduleStatus();
    if (!ist.isOpen) {
      throw new Error(ist.message);
    }
    const { createQrOrder, getActiveTableByNumber } = await import('./neon-db.server');
    const { publishOrderEvent } = await import('./qr-events.server');
    const table = await getActiveTableByNumber(data.table);
    if (!table) {
      throw new Error(`Table ${data.table} is not currently active.`);
    }

    const { order, session } = await createQrOrder({
      qr_slug: table.qr_slug,
      customer_name: data.name.trim() || `Table ${data.table} Guest`,
      customer_email: data.email.trim(),
      source: 'WEBSITE',
      items: data.items.map(i => ({ menu_item_id: i.id, quantity: i.quantity })),
    });
    publishOrderEvent({ type: 'order.created', order });
    return {
      orderCode: order.order_code,
      orderId: order.id,
      trackingToken: order.tracking_token ?? '',
      session,
    };
  });
