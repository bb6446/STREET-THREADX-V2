import React, { Suspense } from 'react';
import { ViewState, Order, OrderItem, Product, AdminRole } from '../../types';
import { useTheme } from '../../hooks/useTheme';

const CustomerProfile = React.lazy(() => import('../CustomerProfile'));

interface CustomerProfileViewProps {
  customerInfo: any;
  orders: Order[];
  products: Product[];
  setCurrentView: (view: ViewState) => void;
  setCustomerInfo: React.Dispatch<React.SetStateAction<any>>;
  updateOrderStatus: (orderId: string, status: any) => Promise<void>;
  setAdminLogs: React.Dispatch<React.SetStateAction<any[]>>;
  setPreviewOrder: (order: Order) => void;
  setPreviewOrderBackView: (view: ViewState) => void;
  onReorderOrder?: (order: Order) => boolean | void | Promise<boolean | void>;
  onReorderItem?: (item: OrderItem, orderId?: string) => boolean | void | Promise<boolean | void>;
}

export const CustomerProfileView: React.FC<CustomerProfileViewProps> = ({
  customerInfo,
  orders,
  products,
  setCurrentView,
  setCustomerInfo,
  updateOrderStatus,
  setAdminLogs,
  setPreviewOrder,
  setPreviewOrderBackView,
  onReorderOrder,
  onReorderItem
}) => {
  const { isDark } = useTheme();
  if (!customerInfo?.email) return null;

  return (
    <div className="pt-[108px] sm:pt-[124px] lg:pt-20">
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-zinc-900 dark:text-white font-bold text-xs uppercase tracking-widest">Loading Profile...</div>}>
        <CustomerProfile 
          customerInfo={customerInfo}
          orders={orders}
          products={products}
          onNavigateBack={() => { setCurrentView(ViewState.STORE); window.scrollTo(0, 0); }}
          isDarkMode={isDark}
          onUpdateCustomerInfo={(updatedData: any) => {
            setCustomerInfo((prev: any) => ({ ...prev, ...updatedData }));
          }}
          onCancelOrder={async (orderId: string) => {
            await updateOrderStatus(orderId, 'CANCELLED');
            setAdminLogs((p: any[]) => [{ id: Math.random().toString(36).substr(2, 9), timestamp: new Date().toLocaleTimeString(), user: customerInfo.name, action: `Customer Cancelled Order: #${orderId}`, role: AdminRole.CUSTOMER }, ...p]);
          }}
          onOpenSmartPreview={(order: Order) => {
            setPreviewOrder(order);
            setPreviewOrderBackView(ViewState.CUSTOMER_PROFILE);
            setCurrentView(ViewState.ORDER_PREVIEW);
            window.scrollTo(0, 0);
          }}
          onReorderOrder={onReorderOrder}
          onReorderItem={onReorderItem}
        />
      </Suspense>
    </div>
  );
};
