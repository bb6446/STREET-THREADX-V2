
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  startAfter,
  deleteDoc,
  updateDoc,
  where,
  writeBatch,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Order, OrderStatusHistoryEntry, Customer } from '../types';
import { supabase } from '../supabase';
import { OperationType } from './priceAlertService';

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const fetchOrderById = async (orderId: string): Promise<Order | null> => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderSnap = await getDoc(orderRef);
    if (orderSnap.exists()) {
      return { id: orderSnap.id, ...orderSnap.data() } as Order;
    }
    return null;
  } catch (error) {
    console.error("Error fetching order by ID:", error);
    throw error;
  }
};

export const fetchOrdersByCustomerEmail = async (customerEmail: string): Promise<Order[]> => {
  const normalizedEmail = customerEmail.trim();
  if (!normalizedEmail) return [];

  if (supabase) {
    return fetchOrdersSupabase(false, normalizedEmail);
  }

  try {
    const q = query(collection(db, 'orders'), where('customerEmail', '==', normalizedEmail));
    const snapshot = await getDocs(q);
    const fetched: Order[] = [];
    snapshot.forEach((docSnap) => {
      fetched.push({ id: docSnap.id, ...docSnap.data() } as Order);
    });
    return fetched.sort((a, b) => {
      const dateA = new Date(`${a.date} ${a.time || '00:00'}`).getTime();
      const dateB = new Date(`${b.date} ${b.time || '00:00'}`).getTime();
      return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
};

export type NormalizedOrderStage =
  | 'PENDING'
  | 'PROCESSING'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED';

export type OrderStatusNotificationTarget = 'Dispatched' | 'Delivered';

export interface OrderStatusTransitionEvent {
  order: Order;
  orderId: string;
  previousStage: 'Pending';
  nextStage: OrderStatusNotificationTarget;
  rawPreviousStatus: string;
  rawNextStatus: string;
  detectedAt: string;
}

export function normalizeOrderStage(rawStatus?: string): NormalizedOrderStage {
  const normalized = (rawStatus || 'PENDING').trim().toUpperCase();
  if (normalized === 'CANCELLED' || normalized === 'CANCELED') return 'CANCELLED';
  if (normalized === 'DELIVERED' || normalized === 'COMPLETED') return 'DELIVERED';
  if (
    normalized === 'SHIPPED' ||
    normalized === 'DISPATCHED' ||
    normalized === 'IN_TRANSIT' ||
    normalized === 'PICKED_UP' ||
    normalized === 'OUT_FOR_DELIVERY'
  ) {
    return 'DISPATCHED';
  }
  if (
    normalized === 'PAYMENT_VERIFIED' ||
    normalized === 'PROCESSING' ||
    normalized === 'PACKED' ||
    normalized === 'PACKAGED' ||
    normalized === 'PREPARING'
  ) {
    return 'PROCESSING';
  }
  return 'PENDING';
}

export function formatOrderStageLabel(stage: NormalizedOrderStage): string {
  switch (stage) {
    case 'DISPATCHED':
      return 'Dispatched';
    case 'DELIVERED':
      return 'Delivered';
    case 'PROCESSING':
      return 'Processing';
    case 'CANCELLED':
      return 'Cancelled';
    case 'PENDING':
    default:
      return 'Pending';
  }
}

/**
 * Real-time Firestore listener on the `orders` collection scoped to a logged-in customer.
 * Establishes a baseline on the initial snapshot so historical orders never re-notify,
 * then emits transition events whenever an order changes from 'Pending' to 'Dispatched' or 'Delivered'.
 */
export const subscribeToCustomerOrderStatusChanges = (
  customerEmail: string,
  onTransition: (event: OrderStatusTransitionEvent) => void,
  onError?: (error: Error) => void
): (() => void) => {
  const trimmedEmail = customerEmail.trim();
  const normalizedEmail = trimmedEmail.toLowerCase();
  const currentUser = auth.currentUser;
  const authEmail = (currentUser?.email || '').trim().toLowerCase();

  if (!normalizedEmail || !currentUser || currentUser.isAnonymous || !currentUser.emailVerified || authEmail !== normalizedEmail) {
    return () => {};
  }

  const q = query(
    collection(db, 'orders'),
    where('customerEmail', '==', currentUser.email || trimmedEmail)
  );

  let isInitialSnapshot = true;
  const lastStageByOrderId = new Map<string, NormalizedOrderStage>();
  const lastRawStatusByOrderId = new Map<string, string>();
  const pendingOriginOrderIds = new Set<string>();
  const emittedTransitions = new Set<string>();

  return onSnapshot(
    q,
    (snapshot) => {
      if (isInitialSnapshot) {
        isInitialSnapshot = false;
        snapshot.docs.forEach((docSnap) => {
          const data = docSnap.data() as Omit<Order, 'id'>;
          const docEmail = (data.customerEmail || '').trim().toLowerCase();
          if (docEmail !== normalizedEmail) return;

          const stage = normalizeOrderStage(data.status);
          lastStageByOrderId.set(docSnap.id, stage);
          lastRawStatusByOrderId.set(docSnap.id, data.status || 'PENDING');
          if (stage === 'PENDING') {
            pendingOriginOrderIds.add(docSnap.id);
          }
        });
        return;
      }

      snapshot.docChanges().forEach((change) => {
        const orderData = change.doc.data() as Omit<Order, 'id'>;
        const order: Order = { id: change.doc.id, ...orderData };
        const docEmail = (order.customerEmail || '').trim().toLowerCase();
        if (docEmail !== normalizedEmail) return;

        if (change.type === 'removed') {
          lastStageByOrderId.delete(order.id);
          lastRawStatusByOrderId.delete(order.id);
          pendingOriginOrderIds.delete(order.id);
          return;
        }

        const nextStage = normalizeOrderStage(order.status);
        const rawNextStatus = order.status || 'PENDING';

        if (change.type === 'added') {
          lastStageByOrderId.set(order.id, nextStage);
          lastRawStatusByOrderId.set(order.id, rawNextStatus);
          if (nextStage === 'PENDING') {
            pendingOriginOrderIds.add(order.id);
          }
          return;
        }

        // change.type === 'modified'
        const previousStage = lastStageByOrderId.get(order.id);
        const rawPreviousStatus = lastRawStatusByOrderId.get(order.id) || 'PENDING';

        lastStageByOrderId.set(order.id, nextStage);
        lastRawStatusByOrderId.set(order.id, rawNextStatus);

        if (nextStage === 'PENDING') {
          pendingOriginOrderIds.add(order.id);
          emittedTransitions.delete(`${order.id}->Dispatched`);
          emittedTransitions.delete(`${order.id}->Delivered`);
          return;
        }

        const transitionedFromPending =
          previousStage === 'PENDING' ||
          (previousStage === 'PROCESSING' && pendingOriginOrderIds.has(order.id));

        if (!transitionedFromPending) {
          return;
        }

        if (nextStage === 'DISPATCHED' || nextStage === 'DELIVERED') {
          const targetLabel: OrderStatusNotificationTarget =
            nextStage === 'DISPATCHED' ? 'Dispatched' : 'Delivered';
          const transitionKey = `${order.id}->${targetLabel}`;

          if (emittedTransitions.has(transitionKey)) {
            return;
          }

          emittedTransitions.add(transitionKey);
          if (nextStage === 'DELIVERED') {
            pendingOriginOrderIds.delete(order.id);
          }

          onTransition({
            order,
            orderId: order.id,
            previousStage: 'Pending',
            nextStage: targetLabel,
            rawPreviousStatus,
            rawNextStatus,
            detectedAt: new Date().toISOString(),
          });
        }
      });
    },
    (error: any) => {
      if (
        error?.code === 'permission-denied' ||
        error?.code === 'unavailable' ||
        error?.code === 'cancelled' ||
        error?.name === 'AbortError' ||
        error?.message?.includes('offline')
      ) {
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch (structuredError) {
        if (onError && structuredError instanceof Error) {
          onError(structuredError);
        }
      }
    }
  );
};

export const subscribeToOrders = (callback: (orders: Order[]) => void, isAdmin: boolean = false, customerEmail: string = '') => {
  if (!isAdmin && !customerEmail) {
    callback([]);
    return () => {};
  }
  // If Supabase is available, we check it for orders
  if (supabase) {
    fetchOrdersSupabase(isAdmin, customerEmail).then(callback);
    
    const channel = supabase
      .channel('public:orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, async () => {
        const updatedOrders = await fetchOrdersSupabase(isAdmin, customerEmail);
        callback(updatedOrders);
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  }

  if (!auth.currentUser) {
    callback([]);
    return () => {};
  }

  const q = !isAdmin && customerEmail
    ? query(collection(db, 'orders'), where('customerEmail', '==', customerEmail))
    : query(collection(db, 'orders'), orderBy('date', 'desc'), orderBy('time', 'desc'));
  
  let isSeeding = false;
  return onSnapshot(q, (snapshot) => {
    if (snapshot.empty) {
      if (isAdmin && !isSeeding) {
        isSeeding = true;
        seedOrdersIfEmpty();
      }
      callback([]);
      return;
    }
    
    const orders: Order[] = [];
    snapshot.forEach((docSnap) => {
      orders.push({ id: docSnap.id, ...docSnap.data() } as Order);
    });
    
    callback(orders);
  }, (error) => {
     if ((error as { code?: string })?.code === 'permission-denied' || (error instanceof Error && error.message.includes('Missing or insufficient permissions'))) {
       callback([]);
       return;
     }
     console.error("Firestore Order Sync Error:", error);
  });
};

const fetchOrdersSupabase = async (isAdmin: boolean, customerEmail: string) => {
  if (!supabase) return [];
  if (!isAdmin && !customerEmail) return [];
  
  let q = supabase.from('orders').select('*, order_items(*)');
  if (!isAdmin && customerEmail) {
    // Only fetch for this customer if RLS isn't set up on supabase
    // q = q.eq('customerEmail', customerEmail);
  }
  const { data, error } = await q;
    
  if (error) {
    console.error('Supabase orders fetch error:', error);
    return [];
  }
  
  // Map SQL schema to Order type
  return data.map((o: any) => ({
    id: o.id,
    customerName: 'Customer', // Would fetch from customers table joined
    customerEmail: 'customer@example.com',
    total: Number(o.total_amount),
    subtotal: Number(o.subtotal),
    discount: Number(o.discount),
    date: o.created_at?.split('T')[0] || new Date().toISOString().split('T')[0],
    time: o.created_at?.split('T')[1]?.substring(0, 5) || '00:00',
    status: o.status.toUpperCase(),
    items: o.order_items?.length || 0,
    orderItems: o.order_items || [],
    shippingAddress: o.shipping_address
  })) as Order[];
};

export const saveOrderToFirestore = async (order: Order) => {
  if (supabase) {
    // Preparing items for Supabase RPC
    const items = order.orderItems.map(item => ({
      product_id: item.productId,
      quantity: item.quantity,
      price: item.price
    }));

    const { error } = await supabase.rpc('create_order', {
      p_customer_id: order.id, // Placeholder
      p_subtotal: order.subtotal,
      p_discount: order.discount,
      p_total_amount: order.total,
      p_shipping_address: order.shippingAddress,
      p_items: items
    });
    if (error) throw error;
    return;
  }

  try {
    const orderRef = doc(db, 'orders', order.id);
    await setDoc(orderRef, order);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
};

/**
 * Atomic Fast-Track Order Placement using Firestore `writeBatch()`.
 * Writes the order document (with shareable STX-XXXX tracking ID), deducts stock on
 * matching Firestore product docs, and optionally upserts the customer record in one batch commit.
 */
export const placeFastTrackOrderBatch = async (params: {
  order: Order;
  itemsToDeduct: Array<{ productId: string; quantity: number }>;
  customerUpsert?: {
    id: string;
    data: Partial<Customer>;
  } | null;
}): Promise<Order> => {
  const { order, itemsToDeduct, customerUpsert } = params;

  if (supabase) {
    await saveOrderToFirestore(order);
    return order;
  }

  try {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();

    // 1. Pre-read product documents in parallel so we validate stock and skip unseeded mock IDs cleanly
    const uniqueQtyByProduct = new Map<string, number>();
    itemsToDeduct.forEach(({ productId, quantity }) => {
      if (!productId || quantity <= 0) return;
      uniqueQtyByProduct.set(productId, (uniqueQtyByProduct.get(productId) || 0) + quantity);
    });

    const productEntries = Array.from(uniqueQtyByProduct.entries());
    const productSnaps = await Promise.all(
      productEntries.map(([productId]) => getDoc(doc(db, 'products', productId)))
    );

    productSnaps.forEach((snap, idx) => {
      if (!snap.exists()) return;
      const [productId, requestedQty] = productEntries[idx];
      const data = snap.data() as any;
      const currentStock = typeof data.stock === 'number' ? data.stock : 0;
      const currentSales = typeof data.sales === 'number' ? data.sales : 0;

      if (currentStock < requestedQty) {
        throw new Error(
          `Insufficient stock for ${data.name || 'item'}. Only ${currentStock} left.`
        );
      }

      batch.update(doc(db, 'products', productId), {
        stock: Math.max(0, currentStock - requestedQty),
        sales: currentSales + requestedQty,
        updatedAt: nowIso,
      });
    });

    // 2. Write the Order document atomically into `orders/{STX-XXXX}`
    const cleanOrder = Object.fromEntries(
      Object.entries(order).filter(([, v]) => v !== undefined)
    ) as Order;

    const orderRef = doc(db, 'orders', order.id);
    batch.set(orderRef, cleanOrder);

    // 3. Upsert Customer document atomically if customer details provided
    if (customerUpsert && customerUpsert.id) {
      const cleanCustomer = Object.fromEntries(
        Object.entries(customerUpsert.data).filter(([, v]) => v !== undefined)
      );
      batch.set(doc(db, 'customers', customerUpsert.id), cleanCustomer, { merge: true });
    }

    // Commit everything atomically
    await batch.commit();
    return cleanOrder;
  } catch (error) {
    // Re-throw stock errors as clean user messages; wrap Firestore permission/network errors
    if (error instanceof Error && error.message.startsWith('Insufficient stock')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
};

export const updateOrder = async (orderId: string, data: Partial<Order>) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    await setDoc(orderRef, data, { merge: true });
  } catch (error) {
    console.error("Error updating order:", error);
    throw error;
  }
};

export const updateOrderInternalNotes = async (
  orderId: string,
  internalNotes: string,
  updatedBy: string = 'Admin'
): Promise<{ internalNotes: string; internalNotesUpdatedAt: string; internalNotesUpdatedBy: string }> => {
  if (!orderId) {
    throw new Error('Order ID is required to update internal notes.');
  }

  const sanitizedNotes = internalNotes.slice(0, 2000);
  const updatedAt = new Date().toISOString();
  const author = (updatedBy || 'Admin').trim().slice(0, 100);
  const payload = {
    internalNotes: sanitizedNotes,
    internalNotesUpdatedAt: updatedAt,
    internalNotesUpdatedBy: author
  };

  try {
    const orderRef = doc(db, 'orders', orderId);
    await setDoc(orderRef, payload, { merge: true });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
};

export const deleteOrderFromFirestore = async (orderId: string) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    await deleteDoc(orderRef);
  } catch (error) {
    console.error("Error deleting order:", error);
    throw error;
  }
};

export const updateOrderStatus = async (
  orderId: string, 
  status: string, 
  updatedBy: string = 'Staff', 
  notes?: string
) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderSnap = await getDoc(orderRef);
    let existingHistory: OrderStatusHistoryEntry[] = [];
    let previousStatus = 'PENDING';
    
    if (orderSnap.exists()) {
      const data = orderSnap.data();
      previousStatus = data.status || 'PENDING';
      existingHistory = Array.isArray(data.statusHistory) ? data.statusHistory : [];
    }

    const formattedTimestamp = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZoneName: 'short'
    });

    const newHistoryEntry: OrderStatusHistoryEntry = {
      id: `HIST-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      status: status.toUpperCase(),
      timestamp: formattedTimestamp,
      updatedBy: updatedBy || 'Staff',
      notes: notes || `Status updated from ${previousStatus} to ${status.toUpperCase()}`,
      previousStatus
    };

    const updatedAtIso = new Date().toISOString();
    const upperStatus = status.toUpperCase();
    const extraPaymentPatch: Partial<Order> = {};

    if (upperStatus === 'PAYMENT_VERIFIED') {
      extraPaymentPatch.paymentStatus = 'ADVANCE_VERIFIED';
    } else if (upperStatus === 'DELIVERED') {
      extraPaymentPatch.paymentStatus = 'FULLY_PAID';
      extraPaymentPatch.isPaid = true;
    }

    await setDoc(orderRef, { 
      status: upperStatus,
      updatedAt: updatedAtIso,
      ...extraPaymentPatch,
      statusHistory: [newHistoryEntry, ...existingHistory] 
    }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
};

export interface PaginatedOrdersResult {
  orders: Order[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

/**
 * Quota-safe real-time listener for the Admin Orders Manager.
 * Uses `limit(pageLimit)` (default 25) to protect Firebase free-tier read quotas.
 */
export const subscribeToPaginatedOrders = (
  pageLimit: number = 25,
  onUpdate: (result: PaginatedOrdersResult) => void,
  onError?: (error: Error) => void
): (() => void) => {
  const q = query(
    collection(db, 'orders'),
    orderBy('date', 'desc'),
    limit(pageLimit)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Order[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<Order, 'id'>),
      }));

      // Secondary client sort by date + time descending so same-day orders stay newest-first
      list.sort((a, b) => {
        const keyA = `${a.date || ''} ${a.time || ''}`;
        const keyB = `${b.date || ''} ${b.time || ''}`;
        return keyB.localeCompare(keyA);
      });

      const lastDoc = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
      onUpdate({
        orders: list,
        lastDoc,
        hasMore: snapshot.docs.length >= pageLimit,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch (structuredErr) {
        if (onError && structuredErr instanceof Error) {
          onError(structuredErr);
        }
      }
    }
  );
};

/**
 * Loads the next page (+25) of older orders using Firestore cursor pagination (`startAfter`).
 */
export const fetchNextOrdersPage = async (
  lastDoc: QueryDocumentSnapshot<DocumentData>,
  pageLimit: number = 25
): Promise<PaginatedOrdersResult> => {
  try {
    const q = query(
      collection(db, 'orders'),
      orderBy('date', 'desc'),
      startAfter(lastDoc),
      limit(pageLimit)
    );
    const snapshot = await getDocs(q);
    const list: Order[] = snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<Order, 'id'>),
    }));
    const nextLastDoc = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
    return {
      orders: list,
      lastDoc: nextLastDoc,
      hasMore: snapshot.docs.length >= pageLimit,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
};

export const seedOrdersIfEmpty = async () => {
    const mockOrders: Order[] = [
      { id: '1', customerName: 'Jordan D.', customerEmail: 'jordan@example.com', total: 45000, subtotal: 45000, discount: 0, date: new Date().toISOString().split('T')[0], time: '14:30', status: 'DELIVERED', items: 4, orderItems: [], shippingAddress: '123 Main St' },
      { id: '2', customerName: 'Sarah K.', customerEmail: 'sarah@example.com', total: 12000, subtotal: 12000, discount: 0, date: new Date().toISOString().split('T')[0], time: '10:15', status: 'SHIPPED', items: 2, orderItems: [], shippingAddress: '456 Oak Ave' },
      { id: '3', customerName: 'Mike R.', customerEmail: 'mike@example.com', total: 8500, subtotal: 8500, discount: 0, date: new Date().toISOString().split('T')[0], time: '16:45', status: 'PENDING', items: 1, orderItems: [], shippingAddress: '789 Pine Rd' }
    ];
    for (const order of mockOrders) {
      await saveOrderToFirestore(order);
    }
};
