export type OrderStatus = 'NEW' | 'PREPARING' | 'SERVED' | 'PAID' | 'CANCELLED';

export interface RestaurantTable {
  id: string;
  table_number: number;
  label: string;
  capacity: number | null;
  qr_slug: string;
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  open_orders_count?: number | undefined;
}

export interface QrOrderItem {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
}

export interface QrOrderWithItems {
  id: string;
  order_code: string;
  table_id: string;
  table_number: number;
  customer_name: string;
  customer_email: string;
  status: OrderStatus;
  total_paise: number;
  created_at: string;
  updated_at: string;
  items: QrOrderItem[];
}
