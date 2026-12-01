
import React from 'react';

export const StockProgressBar: React.FC<{ stock: number, maxCapacity?: number }> = ({ stock, maxCapacity = 50 }) => {
  if (stock <= 0) return null;
  const percentage = Math.min(100, (stock / maxCapacity) * 100);
  const colorClass = stock < 5 ? 'bg-rose-500' : stock < 15 ? 'bg-amber-500' : 'bg-[#0055ff]';
  return (
    <div className="mt-2 space-y-1 block w-full px-2 pb-1">
      <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden flex">
        <div 
          className={`h-full rounded-full transition-all duration-500 ${colorClass}`} 
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};
