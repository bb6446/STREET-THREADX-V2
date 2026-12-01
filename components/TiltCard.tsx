
import React from 'react';
import { motion, useMotionValue, useTransform, useSpring } from 'motion/react';

interface TiltCardProps extends React.ComponentProps<typeof motion.div> {
  children: React.ReactNode;
}

export const TiltCard: React.FC<TiltCardProps> = ({ children, className, style, ...props }) => {
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  // rotation limits: max 8 degrees for a subtle, professional feel
  const rotateX = useTransform(y, [-0.5, 0.5], [8, -8]);
  const rotateY = useTransform(x, [-0.5, 0.5], [-8, 8]);

  const springConfig = { damping: 25, stiffness: 200, mass: 0.5 };
  const rotateXSpring = useSpring(rotateX, springConfig);
  const rotateYSpring = useSpring(rotateY, springConfig);

  // glare/shine mapping
  const glareX = useTransform(x, [-0.5, 0.5], ['0%', '100%']);
  const glareY = useTransform(y, [-0.5, 0.5], ['0%', '100%']);
  // when mouse is in the center/not hovering, opacity is 0. when moving, it builds up to 0.12 opacity
  const glareOpacity = useSpring(
    useTransform(x, (val) => (val === 0 ? 0 : 0.12)),
    springConfig
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    
    const relativeX = (e.clientX - rect.left) / width - 0.5;
    const relativeY = (e.clientY - rect.top) / height - 0.5;

    x.set(relativeX);
    y.set(relativeY);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      {...props}
      style={{
        ...style,
        rotateX: rotateXSpring,
        rotateY: rotateYSpring,
        transformStyle: 'preserve-3d',
        perspective: '1000px',
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={(e) => {
        handleMouseLeave();
        if (props.onMouseLeave) props.onMouseLeave(e);
      }}
      className={`${className || ''} relative`}
    >
      {/* Glare effect overlay */}
      <motion.div
        style={{
          background: `radial-gradient(circle at var(--glare-x, 50%) var(--glare-y, 50%), rgba(255, 255, 255, 0.15) 0%, transparent 65%)`,
          '--glare-x': glareX,
          '--glare-y': glareY,
          opacity: glareOpacity,
        } as any}
        className="absolute inset-0 pointer-events-none z-30 rounded-[2rem]"
      />
      {/* 3D layer lift container */}
      <div style={{ transform: 'translateZ(10px)', transformStyle: 'preserve-3d' }} className="w-full h-full flex flex-col">
        {children}
      </div>
    </motion.div>
  );
};
