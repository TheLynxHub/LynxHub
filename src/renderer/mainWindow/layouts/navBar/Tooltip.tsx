import {AnimatePresence, motion} from 'framer-motion';
import {ReactNode, RefObject, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

type PortalTooltipContentProps = {
  content: string;
  position: {top: number; left: number};
  isDark: boolean;
  isRtl: boolean;
  tooltipRef: RefObject<HTMLDivElement | null>;
};

/**
 * Portal component for rendering the tooltip content outside the DOM hierarchy.
 */
const PortalTooltipContent = ({content, position, isDark, isRtl, tooltipRef}: PortalTooltipContentProps) => {
  const textColor = isDark ? '#e5e7eb' : '#1f2937';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)';
  const bgColor = isDark ? '#2d2d32' : '#ffffff';
  const offsetX = isRtl ? 10 : -10;

  return createPortal(
    <motion.div
      style={{
        top: position.top,
        left: position.left,
        position: 'fixed',
        zIndex: 9999,
        pointerEvents: 'none',
      }}
      ref={tooltipRef}
      animate={{opacity: 1, x: 0}}
      transition={{duration: 0.2}}
      exit={{opacity: 0, x: offsetX}}
      initial={{opacity: 0, x: offsetX}}>
      <div
        style={{
          backgroundColor: bgColor,
          color: textColor,
          border: `1px solid ${borderColor}`,
        }}
        className="px-3 py-2 rounded-xl shadow-xl whitespace-nowrap text-sm font-medium relative">
        {content}
        <div
          className={
            `absolute ${isRtl ? 'left-full' : 'right-full'} ` + 'top-1/2 -translate-y-1/2 border-8 border-transparent'
          }
          style={isRtl ? {borderLeftColor: bgColor} : {borderRightColor: bgColor}}
        />
      </div>
    </motion.div>,
    document.body,
  );
};

export type TooltipProps = {
  children: ReactNode;
  content: string;
  isDark: boolean;
};

/**
 * Tooltip component that renders content in a portal on hover.
 */
const Tooltip = ({children, content, isDark}: TooltipProps) => {
  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [position, setPosition] = useState({top: 0, left: 0});
  const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

  useLayoutEffect(() => {
    if (isHovered && triggerRef.current && tooltipRef.current) {
      const triggerRect = triggerRef.current.getBoundingClientRect();
      const tooltipRect = tooltipRef.current.getBoundingClientRect();
      const top = triggerRect.top + triggerRect.height / 2 - tooltipRect.height / 2;
      const left = isRtl ? triggerRect.left - tooltipRect.width - 12 : triggerRect.right + 12;
      setPosition({top, left});
    }
  }, [isHovered, isRtl]);

  return (
    <>
      <div ref={triggerRef} onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
        {children}
      </div>

      <AnimatePresence>
        {isHovered && (
          <PortalTooltipContent
            isRtl={isRtl}
            isDark={isDark}
            content={content}
            position={position}
            tooltipRef={tooltipRef}
          />
        )}
      </AnimatePresence>
    </>
  );
};

export default Tooltip;
