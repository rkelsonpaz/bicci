import { describe, expect, it } from 'vitest';
import {
  calculateAccountSummary,
  calculatePartialAmount,
  calculatePointsForAmount,
  calculateSavingsInterest,
  createReversalTransaction,
  DEFAULT_POINTS_RATES,
} from './financeEngine';
import type { ChildAccount } from '../types/bicci';

function makeAccount(overrides: Partial<ChildAccount> = {}): ChildAccount {
  return {
    id: 'c1',
    displayName: 'Lucas',
    age: 10,
    theme: 'florenca',
    balanceMode: 'full',
    baseAllowance: 100,
    cycleType: 'monthly',
    allowNegative: false,
    bonusCap: null,
    savingsInterestRate: 5,
    savingsBalance: 40,
    pointsBalance: 25,
    goals: [],
    transactions: [],
    requests: [],
    challenges: [],
    closedCycles: [],
    ...overrides,
  };
}

describe('Bicci Finance Engine', () => {
  it('calculates full balance mode with bonuses and penalties', () => {
    const acc = makeAccount({
      balanceMode: 'full',
      baseAllowance: 100,
      transactions: [
        { id: '1', childId: 'c1', type: 'bonus', title: 'Lição', amount: 10, pointsDelta: 5, createdBy: 'Pai', createdAt: '2026-12-22T10:00:00Z' },
        { id: '2', childId: 'c1', type: 'penalty', title: 'Tela', amount: -15, pointsDelta: 0, createdBy: 'Mãe', createdAt: '2026-12-22T11:00:00Z' },
      ],
    });
    const res = calculateAccountSummary(acc);
    expect(res.balance).toBe(95);
    expect(res.totalBonus).toBe(10);
    expect(res.totalPenalty).toBe(15);
  });

  it('calculates accumulative mode starting from zero and blocks negative when allowNegative=false', () => {
    const acc = makeAccount({
      balanceMode: 'accumulative',
      baseAllowance: 100,
      allowNegative: false,
      transactions: [
        { id: '1', childId: 'c1', type: 'penalty', title: 'Desobedeceu', amount: -10, pointsDelta: 0, createdBy: 'Pai', createdAt: '2026-12-22T10:00:00Z' },
      ],
    });
    const res = calculateAccountSummary(acc);
    expect(res.rawBalance).toBe(-10);
    expect(res.balance).toBe(0);
  });

  it('applies bonusCap when configured', () => {
    const acc = makeAccount({
      balanceMode: 'accumulative',
      bonusCap: 20,
      transactions: [
        { id: '1', childId: 'c1', type: 'bonus', title: 'B1', amount: 15, pointsDelta: 5, createdBy: 'Pai', createdAt: '2026-12-22T10:00:00Z' },
        { id: '2', childId: 'c1', type: 'combo', title: 'C1', amount: 15, pointsDelta: 10, createdBy: 'Mãe', createdAt: '2026-12-22T11:00:00Z' },
      ],
    });
    const res = calculateAccountSummary(acc);
    expect(res.totalBonus).toBe(20);
    expect(res.balance).toBe(20);
  });

  it('calculates partial approval presets (75%, 50%, 25%, manual)', () => {
    expect(calculatePartialAmount(10, 0.75)).toBe(7.5);
    expect(calculatePartialAmount(10, 0.5)).toBe(5);
    expect(calculatePartialAmount(10, 0.25)).toBe(2.5);
    expect(calculatePartialAmount(10, 'manual', 3.75)).toBe(3.75);
  });

  it('creates an exact reversal transaction and calculates savings interest', () => {
    const orig = { id: 't1', childId: 'c1', type: 'penalty' as const, title: 'Erro', amount: -5, pointsDelta: 0, createdBy: 'Pai', createdAt: '2026-12-22T10:00:00Z' };
    const rev = createReversalTransaction(orig, 'Mãe');
    expect(rev.amount).toBe(5);
    expect(rev.reversedTxId).toBe('t1');
    expect(calculateSavingsInterest(100, 5)).toBe(5);
  });

  it('calculates proportional points across all categories', () => {
    expect(calculatePointsForAmount('bonus', 5, DEFAULT_POINTS_RATES)).toBe(10);
    expect(calculatePointsForAmount('combo', 10, DEFAULT_POINTS_RATES)).toBe(25);
    expect(calculatePointsForAmount('challenge', 15, DEFAULT_POINTS_RATES)).toBe(30);
    expect(calculatePointsForAmount('savings', 10, DEFAULT_POINTS_RATES)).toBe(5);
    expect(calculatePointsForAmount('savings', 40, DEFAULT_POINTS_RATES)).toBe(20);
    expect(calculatePointsForAmount('savings', 1, DEFAULT_POINTS_RATES)).toBe(1);
    expect(calculatePointsForAmount('penalty', -5, DEFAULT_POINTS_RATES)).toBe(-5);
  });
});
