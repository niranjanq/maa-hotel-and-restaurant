export type OrderStatus = 'NEW' | 'RECEIVED' | 'PREPARING' | 'SERVED' | 'PAID' | 'CANCELLED';

export const ORDER_PIPELINE_STAGES: readonly OrderStatus[] = [
  'NEW',
  'RECEIVED',
  'PREPARING',
  'SERVED',
  'PAID',
] as const;

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  NEW: 'Ordered',
  RECEIVED: 'Received',
  PREPARING: 'Preparing',
  SERVED: 'Served',
  PAID: 'Paid',
  CANCELLED: 'Cancelled',
};

/** Human-readable status label (maps internal NEW -> Ordered). */
export function getOrderStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  NEW: ['RECEIVED', 'CANCELLED'],
  RECEIVED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['SERVED'],
  SERVED: ['PAID'],
  PAID: [],
  CANCELLED: [],
};

/** Check whether a forward-only order status transition is allowed. */
export function canTransitionStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

/** Return the single next primary forward stage (excluding CANCELLED), or null if terminal. */
export function getNextPrimaryStatus(status: OrderStatus): OrderStatus | null {
  const next = ORDER_STATUS_TRANSITIONS[status].find(s => s !== 'CANCELLED');
  return next ?? null;
}

/** Return the list of valid previous statuses that can transition into `to`. */
export function getAllowedPreviousStatuses(to: OrderStatus): OrderStatus[] {
  return (Object.keys(ORDER_STATUS_TRANSITIONS) as OrderStatus[]).filter(from =>
    ORDER_STATUS_TRANSITIONS[from].includes(to),
  );
}

export type OccupancyState = 'FREE' | 'OCCUPIED';
export type OccupiedSubStage = 'NEW' | 'KITCHEN' | 'BILL_DUE';

export interface TableOccupancy {
  occupancy: OccupancyState;
  subStage: OccupiedSubStage | null;
  unpaidTotalPaise: number;
  activeTicketCount: number;
  stageLabel: 'Free' | 'New Order' | 'In Kitchen' | 'Bill Due';
}

/**
 * Single source of truth for table occupancy.
 * A table remains OCCUPIED for NEW, RECEIVED, PREPARING, and SERVED orders
 * until EVERY active order on that table is PAID or CANCELLED.
 */
export function getTableOccupancy(
  ordersForTable: ReadonlyArray<{ status: OrderStatus; total_amount: number }>,
): TableOccupancy {
  const activeOrders = ordersForTable.filter(
    o => o.status !== 'PAID' && o.status !== 'CANCELLED',
  );
  if (activeOrders.length === 0) {
    return {
      occupancy: 'FREE',
      subStage: null,
      unpaidTotalPaise: 0,
      activeTicketCount: 0,
      stageLabel: 'Free',
    };
  }

  const unpaidTotalPaise = activeOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const activeTicketCount = activeOrders.length;

  if (activeOrders.some(o => o.status === 'NEW')) {
    return {
      occupancy: 'OCCUPIED',
      subStage: 'NEW',
      unpaidTotalPaise,
      activeTicketCount,
      stageLabel: 'New Order',
    };
  }
  if (activeOrders.some(o => o.status === 'RECEIVED' || o.status === 'PREPARING')) {
    return {
      occupancy: 'OCCUPIED',
      subStage: 'KITCHEN',
      unpaidTotalPaise,
      activeTicketCount,
      stageLabel: 'In Kitchen',
    };
  }
  return {
    occupancy: 'OCCUPIED',
    subStage: 'BILL_DUE',
    unpaidTotalPaise,
    activeTicketCount,
    stageLabel: 'Bill Due',
  };
}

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

export interface NeonMenuItem {
  id: string;
  name: string;
  name_hi: string;
  name_or: string;
  description: string;
  description_hi: string;
  description_or: string;
  category: string;
  portion: string;
  price: number; // stored in paise (e.g. 24000 = ₹240)
  is_veg: boolean;
  is_available: boolean;
  image_url: string;
  storage_key: string;
  created_at: string;
  updated_at: string;
}

export interface QrOrderItem {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name_snapshot: string;
  unit_price_snapshot: number;
  quantity: number;
  line_total: number;
}

export interface QrOrderWithItems {
  id: string;
  order_code: string;
  table_id: string;
  session_id?: string | null | undefined;
  table_number_snapshot: number;
  customer_name: string;
  customer_email: string;
  total_amount: number;
  status: OrderStatus;
  tracking_token?: string | undefined;
  received_at?: string | null | undefined;
  preparing_at?: string | null | undefined;
  served_at?: string | null | undefined;
  paid_at?: string | null | undefined;
  cancellation_reason?: string | null | undefined;
  cancelled_at?: string | null | undefined;
  created_at: string;
  updated_at: string;
  items: QrOrderItem[];
}

export type TableSessionStatus = 'ACTIVE' | 'PAID_CLOSED';
export type TableSessionSource = 'QR' | 'WEBSITE';

export interface TableSessionSummary {
  id: string;
  table_id: string;
  table_number: number;
  guest_name: string;
  guest_email: string;
  source: TableSessionSource;
  session_token: string;
  status: TableSessionStatus;
  opened_at: string;
  closed_at: string | null;
}

export interface ActiveTableProfile {
  id: string;
  table_id: string;
  table_number: number;
  guest_name: string;
  guest_email: string;
  source: TableSessionSource;
  status: TableSessionStatus;
  opened_at: string;
  closed_at: string | null;
  total_bill_paise: number;
  paid_paise: number;
  remaining_due_paise: number;
  orders: QrOrderWithItems[];
}

export interface PaidSessionHistoryItem {
  id: string;
  table_id: string;
  table_number: number;
  guest_name: string;
  guest_email: string;
  source: TableSessionSource;
  opened_at: string;
  closed_at: string;
  order_count: number;
  total_paid_paise: number;
}

export interface GalleryImage {
  id: string;
  image_url: string;
  storage_key: string;
  blur_placeholder: string;
  width: number;
  height: number;
  caption: string;
  category: string;
  is_featured_hero: boolean;
  sort_order: number;
  is_visible: boolean;
  created_at: string;
}

export const MAX_GALLERY_IMAGES = 15;

export type TeamMemberGroup = 'OWNER' | 'CHEF' | 'STAFF';

export interface TeamMember {
  id: string;
  name: string;
  role_title: string;
  group_type: TeamMemberGroup;
  bio_or_specialty: string;
  image_url: string | null;
  storage_key: string;
  blur_placeholder: string;
  sort_order: number;
  is_visible: boolean;
  created_at: string;
}
