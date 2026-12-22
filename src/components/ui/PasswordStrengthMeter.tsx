import { useMemo } from 'react';
import { Check, X } from 'lucide-react';
import type { PasswordStrengthLevel } from '../../types';
import { cn } from '../../utils/cn';
import { evaluatePasswordStrength } from '../../utils/validation';

const STRENGTH_BAR_CLASSES: Record<PasswordStrengthLevel, string> = {
  empty: 'bg-subtle',
  weak: 'bg-danger',
  fair: 'bg-warning',
  good: 'bg-primary',
  strong: 'bg-success',
};

const STRENGTH_TEXT_CLASSES: Record<PasswordStrengthLevel, string> = {
  empty: 'text-ink-secondary',
  weak: 'text-danger-fg',
  fair: 'text-warning-fg',
  good: 'text-primary',
  strong: 'text-success-fg',
};

export interface PasswordStrengthMeterProps {
  password: string;
  id?: string;
  showChecklist?: boolean;
}

export function PasswordStrengthMeter({
  password,
  id = 'password-strength',
  showChecklist = true,
}: PasswordStrengthMeterProps) {
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  if (!password) return null;

  const requirements = [
    { label: 'At least 8 characters', met: strength.checks.minLength },
    {
      label: 'Uppercase and lowercase letters',
      met: strength.checks.hasUppercase && strength.checks.hasLowercase,
    },
    { label: 'At least one number', met: strength.checks.hasNumber },
    { label: 'At least one symbol', met: strength.checks.hasSymbol },
  ];

  return (
    <div id={id} className="space-y-2 pt-0.5" aria-live="polite">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-ink-secondary">Password strength</span>
        <span className={cn('font-medium', STRENGTH_TEXT_CLASSES[strength.level])}>
          {strength.label}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={cn(
              'h-1.5 rounded-full transition-colors duration-200',
              segment <= strength.score ? STRENGTH_BAR_CLASSES[strength.level] : 'bg-subtle',
            )}
          />
        ))}
      </div>
      {showChecklist && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 pt-0.5">
          {requirements.map((req) => (
            <li
              key={req.label}
              className={cn(
                'flex items-center gap-1.5 text-[12px]',
                req.met ? 'text-success-fg' : 'text-ink-secondary',
              )}
            >
              {req.met ? (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <X className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
              )}
              <span>{req.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
