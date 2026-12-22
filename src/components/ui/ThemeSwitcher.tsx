import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import type { ThemeMode } from '../../types';
import { cn } from '../../utils/cn';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './DropdownMenu';

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export interface ThemeSwitcherProps {
  variant?: 'segmented' | 'dropdown';
  className?: string;
  onSelect?: (mode: ThemeMode) => void;
}

export function ThemeSwitcher({ variant = 'segmented', className, onSelect }: ThemeSwitcherProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();

  const handleSelect = (mode: ThemeMode) => {
    setTheme(mode);
    onSelect?.(mode);
  };

  if (variant === 'dropdown') {
    const ActiveIcon = resolvedTheme === 'dark' ? Moon : Sun;
    return (
      <DropdownMenu className={className}>
        <DropdownMenuTrigger>
          {(triggerProps) => (
            <button
              type="button"
              onClick={triggerProps.toggle}
              aria-label="Theme preferences"
              aria-expanded={triggerProps['aria-expanded']}
              aria-haspopup={triggerProps['aria-haspopup']}
              aria-controls={triggerProps['aria-controls']}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-transparent text-ink-secondary hover:border-line hover:bg-hover hover:text-ink transition-colors cursor-pointer"
            >
              <ActiveIcon className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[168px]">
          <DropdownMenuLabel>Appearance</DropdownMenuLabel>
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <DropdownMenuItem
                key={option.value}
                active={theme === option.value}
                icon={<Icon className="h-4 w-4" aria-hidden="true" />}
                onClick={() => handleSelect(option.value)}
              >
                {option.label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className={cn(
        'inline-flex items-center gap-1 rounded-[10px] border border-line bg-subtle p-1',
        className,
      )}
    >
      {THEME_OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => handleSelect(option.value)}
            aria-pressed={active}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[7px] px-3 py-1.5 text-[13px] font-medium whitespace-nowrap cursor-pointer',
              'transition-[background-color,color,box-shadow] duration-150',
              active
                ? 'bg-surface text-ink shadow-surface-xs'
                : 'text-ink-secondary hover:text-ink',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
