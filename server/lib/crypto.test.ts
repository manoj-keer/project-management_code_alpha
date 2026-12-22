import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateSecureToken,
  hashPassword,
  hashToken,
  normalizeEmail,
  safeEqualString,
  verifyPassword,
} from './crypto.ts';

describe('crypto helpers', () => {
  it('hashes and verifies matching passwords with unique salts', async () => {
    const hashA = await hashPassword('CorrectHorseBattery9!');
    const hashB = await hashPassword('CorrectHorseBattery9!');

    assert.notEqual(hashA, hashB);
    assert.ok(hashA.startsWith('scrypt$'));
    assert.equal(await verifyPassword('CorrectHorseBattery9!', hashA), true);
    assert.equal(await verifyPassword('WrongPassword1!', hashA), false);
    assert.equal(await verifyPassword('', hashA), false);
  });

  it('rejects malformed stored hashes safely', async () => {
    assert.equal(await verifyPassword('Password1!', 'plain-text'), false);
    assert.equal(await verifyPassword('Password1!', 'bcrypt$salt$hash'), false);
    assert.equal(await verifyPassword('Password1!', ''), false);
  });

  it('generates high-entropy hex tokens and deterministic SHA-256 digests', () => {
    const t1 = generateSecureToken(32);
    const t2 = generateSecureToken(32);
    assert.equal(t1.length, 64);
    assert.notEqual(t1, t2);

    const h1 = hashToken(t1);
    const h2 = hashToken(t1);
    assert.equal(h1.length, 64);
    assert.equal(h1, h2);
    assert.notEqual(h1, hashToken(t2));
  });

  it('compares strings in constant time and normalizes email', () => {
    assert.equal(safeEqualString('abc', 'abc'), true);
    assert.equal(safeEqualString('abc', 'abd'), false);
    assert.equal(safeEqualString('abc', 'ab'), false);
    assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com');
  });
});
