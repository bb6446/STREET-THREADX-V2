
import React, { useState, useEffect } from 'react';

export const CountdownTimer: React.FC<{ endTime: string; title: string }> = ({ endTime, title }) => {
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(null);

  useEffect(() => {
    const calculateTimeLeft = () => {
      const difference = +new Date(endTime) - +new Date();
      if (difference > 0) {
        setTimeLeft({
          days: Math.floor(difference / (1000 * 60 * 60 * 24)),
          hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
          minutes: Math.floor((difference / 1000 / 60) % 60),
          seconds: Math.floor((difference / 1000) % 60)
        });
      } else {
        setTimeLeft(null);
      }
    };

    const timer = setInterval(calculateTimeLeft, 1000);
    calculateTimeLeft();
    return () => clearInterval(timer);
  }, [endTime]);

  if (!timeLeft) return null;

  return (
    <div className="flex flex-col gap-2 mt-4 animate-in fade-in slide-in-from-left-4 duration-1000">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-rose-600 animate-pulse"></div>
        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-rose-500">{title} ENDS IN</span>
      </div>
      <div className="flex gap-4">
        {[
          { label: 'D', value: timeLeft.days },
          { label: 'H', value: timeLeft.hours },
          { label: 'M', value: timeLeft.minutes },
          { label: 'S', value: timeLeft.seconds }
        ].map((item, idx) => (
          <div key={idx} className="flex flex-col items-center">
            <div className="bg-black/80 backdrop-blur-md border border-zinc-800 w-12 h-12 flex items-center justify-center">
              <span className="text-xl font-black heading-font text-white">{String(item.value).padStart(2, '0')}</span>
            </div>
            <span className="text-[8px] font-black text-zinc-500 mt-1 uppercase tracking-widest">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
