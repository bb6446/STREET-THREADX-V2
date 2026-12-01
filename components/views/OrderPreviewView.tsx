import React from 'react';
import { Order, Product, ViewState } from '../../types';
import { SmartOrderPreview } from '../SmartOrderPreview';
import { useTheme } from '../../hooks/useTheme';

interface OrderPreviewViewProps {
  previewOrder: Order;
  products: Product[];
  setCurrentView: (view: ViewState) => void;
  previewOrderBackView: ViewState;
  showToast: (msg: string) => void;
  isAdmin?: boolean;
  adminUsername?: string;
  onInternalNotesSaved?: (orderId: string, internalNotes: string, updatedAt: string, updatedBy: string) => void;
}

export const OrderPreviewView: React.FC<OrderPreviewViewProps> = ({
  previewOrder,
  products,
  setCurrentView,
  previewOrderBackView,
  showToast,
  isAdmin = false,
  adminUsername,
  onInternalNotesSaved
}) => {
  const { isDark } = useTheme();
  return (
    <SmartOrderPreview 
      order={previewOrder}
      products={products}
      isDarkMode={isDark}
      onNavigateBack={() => {
        setCurrentView(previewOrderBackView);
        window.scrollTo(0, 0);
      }}
      onCopySuccess={() => showToast('Trace ID Copied')}
      isAdmin={isAdmin}
      adminUsername={adminUsername}
      onInternalNotesSaved={onInternalNotesSaved}
      onToast={showToast}
    />
  );
};
