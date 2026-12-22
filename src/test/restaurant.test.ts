import { describe, expect, it } from 'vitest';
import { cartTotal, changeQuantity, orderInput, sampleMenu } from '@/lib/restaurant';
describe('Restaurant order rules', () => {
 it('calculates quantity times menu price without invented extra charges', () => { expect(cartTotal(sampleMenu, { 'sample-fish': 2, 'sample-thali': 1 })).toBe(86000); });
 it('removes a dish when its last serving is removed', () => { expect(changeQuantity({ dish: 1 }, 'dish', -1)).toEqual({}); });
 it('limits each dish to twenty servings', () => { expect(changeQuantity({ dish: 20 }, 'dish', 1)).toEqual({ dish: 20 }); });
 it('requires a table number and rejects duplicate dishes', () => { const item = { id: '67c5e221-b59d-4979-9fb5-afb21a7637f5', quantity: 1 }; const order = { id: '67c5e221-b59d-4979-9fb5-afb21a7637f6', table: 1, name: '', notes: '', items: [item], total: 32000 }; expect(orderInput.safeParse(order).success).toBe(true); expect(orderInput.safeParse({ ...order, table: 0 }).success).toBe(false); expect(orderInput.safeParse({ ...order, items: [item, item] }).success).toBe(false); });
});
