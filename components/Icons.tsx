
import React from 'react';

export const BehanceIcon = ({ size = 16, className = "" }: { size?: number, className?: string }) => (
  <svg 
    viewBox="0 0 24 24" 
    width={size} 
    height={size} 
    fill="currentColor" 
    className={className}
  >
    <path d="M8.2 5h-4.2v14h4.5c2.3 0 4.1-1.3 4.1-3.6 0-1.8-1-2.9-2.6-3.3 1.2-.5 2-1.6 2-3 0-2.3-1.6-4.1-3.8-4.1zm-2.2 2.3h1.8c1.1 0 1.8.6 1.8 1.6s-.7 1.6-1.8 1.6h-1.8v-3.2zm2 9.5h-2v-3.5h1.9c1.2 0 1.9.7 1.9 1.7 0 1.1-.7 1.8-1.8 1.8zm11-.3c-1.3 0-2.3-.9-2.4-2.2h5c0-2.4-1.5-4.4-4-4.4s-4.2 2-4.2 4.6c0 2.8 1.8 4.7 4.5 4.7 2 0 3.6-.9 4.1-2.4l-1.8-.7c-.3.7-.8 1-1.2 1zm-1.5-4.2h-2.4c.1-1 .7-1.5 1.2-1.5s1.1.5 1.2 1.5zm-2.8-4.6h3.4V10h-3.4V7.7z"/>
  </svg>
);
