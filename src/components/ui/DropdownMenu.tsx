import React, { useEffect, useId, useRef, useState } from 'react';
import { cn } from '../../utils/cn';

interface DropdownContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
  close: (restoreFocus?: boolean) => void;
  menuId: string;
}

const DropdownContext = React.createContext<DropdownContextValue | undefined>(undefined);

function useDropdownContext() {
  const ctx = React.useContext(DropdownContext);
  if (!ctx) {
    throw new Error('DropdownMenu subcomponents must be rendered inside DropdownMenu.');
  }
  return ctx;
}

export interface DropdownMenuProps {
  children: React.ReactNode;
  className?: string;
}

export function DropdownMenu({ children, className }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const restoreTriggerFocus = () => {
    const trigger = containerRef.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]');
    trigger?.focus();
  };

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(restoreTriggerFocus);
    }
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const menuEl = document.getElementById(menuId);
      const items = menuEl
        ? Array.from(menuEl.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'))
        : [];

      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => {
          const trigger = containerRef.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]');
          trigger?.focus();
        });
        return;
      }

      if (event.key === 'Tab') {
        setOpen(false);
        return;
      }

      if (items.length === 0) return;
      const activeIdx = items.indexOf(document.activeElement as HTMLElement);

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIdx = activeIdx >= 0 ? (activeIdx + 1) % items.length : 0;
        items[nextIdx]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const nextIdx = activeIdx > 0 ? activeIdx - 1 : items.length - 1;
        items[nextIdx]?.focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        items[items.length - 1]?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, menuId]);

  return (
    <DropdownContext.Provider value={{ open, setOpen, close, menuId }}>
      <div ref={containerRef} className={cn('relative inline-flex', className)}>
        {children}
      </div>
    </DropdownContext.Provider>
  );
}

export interface DropdownMenuTriggerProps {
  children: (props: {
    open: boolean;
    toggle: () => void;
    'aria-expanded': boolean;
    'aria-haspopup': 'menu';
    'aria-controls': string;
  }) => React.ReactNode;
}

export function DropdownMenuTrigger({ children }: DropdownMenuTriggerProps) {
  const { open, setOpen, menuId } = useDropdownContext();
  return (
    <>
      {children({
        open,
        toggle: () => setOpen(!open),
        'aria-expanded': open,
        'aria-haspopup': 'menu',
        'aria-controls': menuId,
      })}
    </>
  );
}

export interface DropdownMenuContentProps {
  align?: 'start' | 'end';
  side?: 'bottom' | 'top';
  className?: string;
  children: React.ReactNode;
}

export function DropdownMenuContent({
  align = 'end',
  side = 'bottom',
  className,
  children,
}: DropdownMenuContentProps) {
  const { open, menuId } = useDropdownContext();
  if (!open) return null;

  return (
    <div
      id={menuId}
      role="menu"
      className={cn(
        'absolute z-50 min-w-[220px] rounded-[12px] border border-line bg-elevated p-1.5 shadow-surface-md',
        'animate-scale-in',
        side === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2',
        align === 'end' ? 'right-0' : 'left-0',
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface DropdownMenuItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  active?: boolean;
  danger?: boolean;
  keepOpen?: boolean;
}

export function DropdownMenuItem({
  className,
  icon,
  active = false,
  danger = false,
  keepOpen = false,
  onClick,
  children,
  ...props
}: DropdownMenuItemProps) {
  const { close } = useDropdownContext();

  return (
    <button
      type="button"
      role="menuitem"
      onClick={(event) => {
        onClick?.(event);
        if (!keepOpen) close();
      }}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium cursor-pointer',
        'transition-colors duration-150',
        danger
          ? 'text-danger-fg hover:bg-danger-soft'
          : active
            ? 'bg-primary-soft text-primary-soft-fg'
            : 'text-ink hover:bg-hover',
        'disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {icon && <span className="shrink-0 opacity-80">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </button>
  );
}

export function DropdownMenuLabel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary', className)}>
      {children}
    </div>
  );
}

export function DropdownMenuSeparator() {
  return <div role="separator" className="my-1.5 h-px bg-line" />;
}
