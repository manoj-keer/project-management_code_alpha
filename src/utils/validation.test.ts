import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  hasValidationErrors,
  isValidEmail,
  validateForgotPasswordForm,
  validateLoginForm,
  validateSignupForm,
} from './validation';

test('isValidEmail accepts standard emails and rejects invalid formats', () => {
  assert.equal(isValidEmail('alex@company.com'), true);
  assert.equal(isValidEmail('team.lead+ops@startup.io'), true);
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('missing@domain'), false);
  assert.equal(isValidEmail('spaces in@email.com'), false);
});

test('evaluatePasswordStrength scores passwords accurately', () => {
  assert.equal(evaluatePasswordStrength('').level, 'empty');
  assert.equal(evaluatePasswordStrength('abc').level, 'weak');
  assert.equal(evaluatePasswordStrength('1234567').level, 'weak');
  assert.equal(evaluatePasswordStrength('abcdefgh').level, 'weak');
  assert.equal(evaluatePasswordStrength('Abcdefgh').level, 'fair');
  assert.equal(evaluatePasswordStrength('Abcdefg1').level, 'good');
  assert.equal(evaluatePasswordStrength('Abcdefg1!xyz').level, 'strong');
});

test('validateLoginForm enforces email and password requirements', () => {
  const emptyErrors = validateLoginForm({ email: '', password: '', rememberMe: false });
  assert.equal(hasValidationErrors(emptyErrors), true);
  assert.ok(emptyErrors.email);
  assert.ok(emptyErrors.password);

  const validErrors = validateLoginForm({
    email: 'member@taskora.app',
    password: 'StrongPassword1!',
    rememberMe: true,
  });
  assert.equal(hasValidationErrors(validErrors), false);
});

test('validateSignupForm validates name, email, strength, confirmation, and terms', () => {
  const invalidErrors = validateSignupForm({
    fullName: 'A',
    email: 'bad',
    password: 'password',
    confirmPassword: 'different',
    acceptTerms: false,
  });
  assert.ok(invalidErrors.fullName);
  assert.ok(invalidErrors.email);
  assert.ok(invalidErrors.password);
  assert.ok(invalidErrors.confirmPassword);
  assert.ok(invalidErrors.acceptTerms);

  const validErrors = validateSignupForm({
    fullName: 'Jordan Lee',
    email: 'jordan@taskora.app',
    password: 'Taskora!2026',
    confirmPassword: 'Taskora!2026',
    acceptTerms: true,
  });
  assert.equal(hasValidationErrors(validErrors), false);
});

test('validateForgotPasswordForm validates email input', () => {
  assert.ok(validateForgotPasswordForm({ email: '' }).email);
  assert.ok(validateForgotPasswordForm({ email: 'nope' }).email);
  assert.equal(hasValidationErrors(validateForgotPasswordForm({ email: 'you@team.co' })), false);
});
