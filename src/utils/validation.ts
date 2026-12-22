import type { PasswordStrengthResult, ValidationErrors } from '../types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return EMAIL_PATTERN.test(trimmed);
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  if (!password) {
    return {
      score: 0,
      level: 'empty',
      label: 'Enter a password',
      checks,
    };
  }

  let points = 0;
  if (checks.minLength) points += 1;
  if (checks.hasLowercase && checks.hasUppercase) points += 1;
  if (checks.hasNumber) points += 1;
  if (checks.hasSymbol) points += 1;
  if (password.length >= 12 && points >= 3) points = 4;

  // Ensure very short passwords never show as good or strong.
  if (password.length < 8) {
    points = Math.min(points, 1);
  }

  const levelMap: Record<number, { level: PasswordStrengthResult['level']; label: string }> = {
    0: { level: 'weak', label: 'Weak' },
    1: { level: 'weak', label: 'Weak' },
    2: { level: 'fair', label: 'Fair' },
    3: { level: 'good', label: 'Good' },
    4: { level: 'strong', label: 'Strong' },
  };

  const mapped = levelMap[points] ?? levelMap[1];

  return {
    score: Math.max(1, Math.min(4, points)),
    level: mapped.level,
    label: mapped.label,
    checks,
  };
}

export interface LoginFormValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

export function validateLoginForm(values: LoginFormValues): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!values.email.trim()) {
    errors.email = 'Please enter your email address.';
  } else if (!isValidEmail(values.email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!values.password) {
    errors.password = 'Please enter your password.';
  } else if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }

  return errors;
}

export interface SignupFormValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}

export function validateSignupForm(values: SignupFormValues): ValidationErrors {
  const errors: ValidationErrors = {};

  const trimmedName = values.fullName.trim();
  if (!trimmedName) {
    errors.fullName = 'Please enter your full name.';
  } else if (trimmedName.length < 2) {
    errors.fullName = 'Name must be at least 2 characters.';
  }

  if (!values.email.trim()) {
    errors.email = 'Please enter your email address.';
  } else if (!isValidEmail(values.email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!values.password) {
    errors.password = 'Please create a password.';
  } else if (values.password.length < 8) {
    errors.password = 'Use at least 8 characters for your password.';
  } else {
    const strength = evaluatePasswordStrength(values.password);
    if (strength.score < 2) {
      errors.password = 'Mix letters, numbers, or symbols for a stronger password.';
    }
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (!values.acceptTerms) {
    errors.acceptTerms = 'Please accept the terms and privacy policy to continue.';
  }

  return errors;
}

export interface ForgotPasswordFormValues {
  email: string;
}

export function validateForgotPasswordForm(values: ForgotPasswordFormValues): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!values.email.trim()) {
    errors.email = 'Please enter your email address.';
  } else if (!isValidEmail(values.email)) {
    errors.email = 'Enter a valid email address.';
  }

  return errors;
}

export function hasValidationErrors(errors: ValidationErrors): boolean {
  return Object.values(errors).some(Boolean);
}
