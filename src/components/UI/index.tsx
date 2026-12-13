import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  fullWidth = false,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses = 'font-semibold rounded-lg transition-colors duration-150 flex items-center justify-center gap-2';
  
  const variantClasses = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white disabled:bg-gray-600',
    secondary: 'bg-gray-700 hover:bg-gray-600 text-white disabled:bg-gray-800',
    danger: 'bg-red-600 hover:bg-red-700 text-white disabled:bg-gray-600',
    success: 'bg-green-600 hover:bg-green-700 text-white disabled:bg-gray-600',
    ghost: 'bg-transparent hover:bg-gray-800 text-white disabled:text-gray-600',
  };

  const sizeClasses = {
    sm: 'px-3 py-2 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  return (
    <button
      {...props}
      disabled={disabled || isLoading}
      className={`
        ${baseClasses}
        ${variantClasses[variant]}
        ${sizeClasses[size]}
        ${fullWidth ? 'w-full' : ''}
        ${className}
      `}
    >
      {isLoading && <span className="animate-spin">⟳</span>}
      {children}
    </button>
  );
};

interface BadgeProps {
  variant?: 'default' | 'success' | 'danger' | 'warning' | 'info';
  size?: 'sm' | 'md';
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ variant = 'default', size = 'sm', className = '', style = {}, children }) => {
  const variantClasses = {
    default: 'bg-gray-700 text-gray-100',
    success: 'bg-green-700 text-green-100',
    danger: 'bg-red-700 text-red-100',
    warning: 'bg-yellow-700 text-yellow-100',
    info: 'bg-blue-700 text-blue-100',
  };

  const explicitStyles: React.CSSProperties = size === 'sm' 
    ? { padding: '4px 8px', fontSize: '12px', lineHeight: '1' }
    : { padding: '6px 12px', fontSize: '14px', lineHeight: '1' };

  return (
    <span 
      className={`font-semibold rounded-full inline-block ${variantClasses[variant]} ${className}`}
      style={{ ...explicitStyles, ...style }}
    >
      {children}
    </span>
  );
};

interface StatusIndicatorProps {
  status: 'active' | 'inactive' | 'warning' | 'error' | 'pending';
  label?: string;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status, label }) => {
  const statusClasses = {
    active: 'bg-green-500',
    inactive: 'bg-gray-500',
    warning: 'bg-yellow-500',
    error: 'bg-red-500',
    pending: 'bg-blue-500',
  };

  const statusLabels = {
    active: 'Active',
    inactive: 'Inactive',
    warning: 'Warning',
    error: 'Error',
    pending: 'Pending',
  };

  return (
    <div className="flex items-center gap-2">
      <div className={`w-3 h-3 rounded-full ${statusClasses[status]} ${
        status === 'active' ? 'animate-pulse' : ''
      }`}></div>
      <span className="text-sm text-gray-300">{label || statusLabels[status]}</span>
    </div>
  );
};

interface AlertProps {
  variant?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  onClose?: () => void;
}

export const Alert: React.FC<AlertProps> = ({ variant = 'info', title, children, onClose }) => {
  const variantClasses = {
    info: 'bg-blue-950 border-blue-700 text-blue-100',
    success: 'bg-green-950 border-green-700 text-green-100',
    warning: 'bg-yellow-950 border-yellow-700 text-yellow-100',
    error: 'bg-red-950 border-red-700 text-red-100',
  };

  const icons = {
    info: 'ℹ',
    success: '✓',
    warning: '⚠',
    error: '✕',
  };

  return (
    <div className={`border rounded-lg p-4 ${variantClasses[variant]} border-opacity-30`}>
      <div className="flex items-start gap-3">
        <span className="text-lg mt-0.5">{icons[variant]}</span>
        <div className="flex-1">
          {title && <h4 className="font-semibold mb-1">{title}</h4>}
          <p className="text-sm">{children}</p>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-lg leading-none opacity-70 hover:opacity-100">
            ✕
          </button>
        )}
      </div>
    </div>
  );
};

interface TabProps {
  tabs: Array<{ id: string; label: string; icon?: string }>;
  activeTab: string;
  onChange: (tabId: string) => void;
}

export const Tabs: React.FC<TabProps> = ({ tabs, activeTab, onChange }) => {
  return (
    <div className="flex gap-6 border-b border-gray-700">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`pb-4 font-medium transition-colors ${
            activeTab === tab.id
              ? 'text-white border-b-2 border-blue-600'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          {tab.icon && <span className="mr-2">{tab.icon}</span>}
          {tab.label}
        </button>
      ))}
    </div>
  );
};

interface ImageLightboxProps {
  src: string;
  alt?: string;
  caption?: string;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 6;

/**
 * Full-screen image viewer with pinch/scroll zoom, drag-to-pan and a close
 * button. Rendered through a portal so it always sits above modals and
 * transformed ancestors.
 */
export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, alt = 'Evidence photo', caption, onClose }) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);

  const clamp = (value: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));

  const zoomBy = (factor: number) => {
    setScale((current) => {
      const next = clamp(current * factor);
      if (next === MIN_SCALE) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const reset = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const controlClass =
    'flex h-11 w-11 items-center justify-center rounded-lg border border-slate-600/60 bg-slate-800/70 text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-[140] flex flex-col bg-slate-950/95 backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 px-4 py-3">
        <span className="truncate text-sm font-semibold text-white">{caption ?? alt}</span>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => zoomBy(0.8)} disabled={scale <= MIN_SCALE} aria-label="Zoom out" className={controlClass}>
            <ZoomOut size={18} aria-hidden="true" />
          </button>
          <span className="w-12 text-center font-mono text-xs text-slate-300">{Math.round(scale * 100)}%</span>
          <button type="button" onClick={() => zoomBy(1.25)} disabled={scale >= MAX_SCALE} aria-label="Zoom in" className={controlClass}>
            <ZoomIn size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={reset} aria-label="Reset zoom" className={controlClass}>
            <RotateCcw size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={onClose} aria-label="Close image" className={controlClass}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden touch-none"
        style={{ cursor: scale > 1 ? 'grab' : 'default' }}
        onWheel={(event) => zoomBy(event.deltaY < 0 ? 1.2 : 0.83)}
        onDoubleClick={() => (scale > 1 ? reset() : setScale(2))}
        onPointerDown={(event) => {
          if (scale <= 1) return;
          dragOrigin.current = { x: event.clientX - offset.x, y: event.clientY - offset.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!dragOrigin.current) return;
          setOffset({ x: event.clientX - dragOrigin.current.x, y: event.clientY - dragOrigin.current.y });
        }}
        onPointerUp={(event) => {
          if (!dragOrigin.current) return;
          dragOrigin.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onPointerLeave={() => { dragOrigin.current = null; }}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="max-h-full max-w-full select-none object-contain"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transition: 'transform 120ms ease-out',
          }}
        />
      </div>
    </div>,
    document.body,
  );
};
