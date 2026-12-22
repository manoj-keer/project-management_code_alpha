import React, { useState } from 'react';
import { User } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface AvatarProps {
  src?: string;
  alt?: string;
  initials?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeClasses = {
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-[13px]',
  lg: 'h-11 w-11 text-[15px]',
};

const iconSizes = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
};

export function Avatar({ src, alt = 'Account avatar', initials, size = 'md', className }: AvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-subtle font-medium text-ink-secondary select-none',
        sizeClasses[size],
        className,
      )}
    >
      {src && !imageFailed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : initials ? (
        <span aria-hidden="true">{initials.slice(0, 2).toUpperCase()}</span>
      ) : (
        <User className={iconSizes[size]} aria-hidden="true" />
      )}
    </span>
  );
}

export interface AvatarGroupProps {
  children: React.ReactNode;
  max?: number;
  className?: string;
}

export function AvatarGroup({ children, max = 4, className }: AvatarGroupProps) {
  const items = React.Children.toArray(children);
  const visible = items.slice(0, max);
  const overflowCount = items.length - visible.length;

  return (
    <div className={cn('flex items-center -space-x-2', className)}>
      {visible.map((child, index) => (
        <div key={index} className="ring-2 ring-surface rounded-full">
          {child}
        </div>
      ))}
      {overflowCount > 0 && (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-subtle text-[12px] font-medium text-ink-secondary ring-2 ring-surface tabular-nums">
          +{overflowCount}
        </span>
      )}
    </div>
  );
}
