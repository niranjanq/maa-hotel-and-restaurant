import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { menuInput, orderInput } from './restaurant';

export const getMenu = createServerFn({ method: 'GET' }).handler(async () => {
 const { publicRestaurantClient } = await import('./restaurant.server');
 const { data, error } = await publicRestaurantClient().from('menu_items').select('*').eq('available', true).order('created_at').order('id').limit(300);
 if (error) throw new Error('The menu is unavailable. Please try again.'); return data;
});
export const placeOrder = createServerFn({ method: 'POST' }).inputValidator(orderInput).handler(async ({ data }) => {
 const { publicRestaurantClient } = await import('./restaurant.server');
 const { data: code, error } = await publicRestaurantClient().rpc('place_restaurant_order', { _id: data.id, _table: data.table, _name: data.name, _notes: data.notes, _items: data.items, _expected_total: data.total });
 if (error) throw new Error(error.message.includes('Refresh') ? error.message : 'Your order was not sent. Check your details and try again.'); return code;
});
export const getWorkspace = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
 const { data: allowed, error: claimError } = await context.supabase.rpc('claim_restaurant_owner');
 if (claimError) throw new Error('Could not check owner access.');
 if (!allowed) return { allowed: false as const, items: [], orders: [] };
 const [menu, orders] = await Promise.all([context.supabase.from('menu_items').select('*').order('created_at').order('id').limit(300), context.supabase.from('orders').select('*').order('created_at', { ascending: false }).order('id').limit(100)]);
 if (menu.error || orders.error) throw new Error('Could not load your workspace.');
 return { allowed: true as const, items: menu.data, orders: orders.data };
});
export const saveMenuItem = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(menuInput).handler(async ({ context, data }) => {
 const { data: owner, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'owner' });
 if (roleError || !owner) throw new Error('Owner access required.');
 const { id, ...values } = data;
 const result = id ? await context.supabase.from('menu_items').update(values).eq('id', id).select('id').single() : await context.supabase.from('menu_items').insert(values).select('id').single();
 if (result.error) throw new Error('The dish could not be saved.'); return result.data;
});
export const updateOrderStatus = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid(), status: z.enum(['new','preparing','ready','served','cancelled']) })).handler(async ({ context, data }) => {
 const { data: owner, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'owner' });
 if (roleError || !owner) throw new Error('Owner access required.');
 const { error } = await context.supabase.from('orders').update({ status: data.status }).eq('id', data.id).select('id').single();
 if (error) throw new Error('Order status could not be updated.'); return { success: true };
});
