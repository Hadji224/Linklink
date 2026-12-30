import { describe, expect, it } from 'vitest';
import { isTransientDbError } from '../src/dberrors.js';

describe('pannes passagères de la base (503, jamais une déconnexion)', () => {
  it('reconnaît le réveil de Neon, les connexions coupées et les délais dépassés', () => {
    expect(isTransientDbError(new Error('timeout exceeded when trying to connect'))).toBe(true);
    expect(isTransientDbError(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(isTransientDbError(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe(true);
    expect(isTransientDbError(Object.assign(new Error('x'), { code: '57P01' }))).toBe(true);
    expect(isTransientDbError(Object.assign(new Error('x'), { code: '08006' }))).toBe(true);
  });
  it('ne confond pas une vraie erreur de programme avec une panne', () => {
    expect(isTransientDbError(new Error('column "x" does not exist'))).toBe(false);
    expect(isTransientDbError(Object.assign(new Error('duplicate key'), { code: '23505' }))).toBe(false);
    expect(isTransientDbError(null)).toBe(false);
  });
});
