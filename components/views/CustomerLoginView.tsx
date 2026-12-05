
import React, { Suspense } from 'react';
import { ViewState, Customer } from '../../types';
import { useTheme } from '../../hooks/useTheme';

const CustomerPortal = React.lazy(() => import('../CustomerPortal'));

interface CustomerLoginViewProps {
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  setCustomerInfo: React.Dispatch<React.SetStateAction<any>>;
  setCurrentView: (view: ViewState) => void;
}

export const CustomerLoginView: React.FC<CustomerLoginViewProps> = ({
  customers,
  setCustomers,
  setCustomerInfo,
  setCurrentView
}) => {
  const { isDark } = useTheme();

  return (
    <div className="pt-[108px] sm:pt-[124px] lg:pt-20 overflow-x-clip">
      <Suspense fallback={<div className={`min-h-screen flex items-center justify-center font-semibold uppercase text-xs tracking-widest ${isDark ? 'text-white' : 'text-zinc-900'}`}>Loading Account...</div>}>
        <CustomerPortal onLoginSuccess={(user) => {
          const existing = customers.find(c => c.email.toLowerCase() === user.email.toLowerCase());
          const resolvedName = existing ? existing.name : user.name;
          
          setCustomerInfo((prev: any) => ({ 
            ...prev, 
            name: resolvedName, 
            email: user.email,
            ...(existing ? {
              phone: existing.phone || '',
              address: existing.address || '',
              city: existing.city || '',
              zip: existing.zip || '',
              notes: existing.notes || '',
              profileImage: existing.profileImage || '',
            } : {})
          }));
          
          // Ensure user is added to customers state if new
          setCustomers((prev: Customer[]) => {
            if (existing) {
              return prev.map(c => c.id === existing.id ? { ...c, lastSeen: new Date().toISOString() } : c);
            } else {
              return [...prev, {
                id: Math.random().toString(36).substr(2, 9),
                name: resolvedName,
                email: user.email,
                totalSpent: 0,
                orders: 0,
                lastSeen: new Date().toISOString()
              }];
            }
          });

          setCurrentView(ViewState.CUSTOMER_PROFILE);
          window.scrollTo(0, 0);
        }} />
      </Suspense>
    </div>
  );
};
