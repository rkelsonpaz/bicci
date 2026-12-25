import type { ChildAccount, PointsRateTable, Transaction } from '../types/bicci';

export const DEFAULT_POINTS_RATES: PointsRateTable = {
  bonusPerBRL: 2,
  comboPerBRL: 2.5,
  challengePerBRL: 2,
  savingsPerBRL: 0.5,
  penaltyPerBRL: 1,
};

export type PointsCategory = 'bonus' | 'combo' | 'challenge' | 'savings' | 'penalty';

/**
 * Calcula a quantidade de pontos proporcional ao valor em R$ conforme a tabela configurada.
 * Para penalidades, retorna valor negativo (ou 0 se penaltyPerBRL = 0).
 * Para Cofrinho, garante mínimo de 1 pt quando amount > 0 e savingsPerBRL > 0.
 */
export function calculatePointsForAmount(
  category: PointsCategory,
  amount: number,
  rates: PointsRateTable = DEFAULT_POINTS_RATES
): number {
  const abs = Math.abs(amount);
  if (abs <= 0) return 0;
  switch (category) {
    case 'bonus':
      return Math.round(abs * Math.max(0, rates.bonusPerBRL));
    case 'combo':
      return Math.round(abs * Math.max(0, rates.comboPerBRL));
    case 'challenge':
      return Math.round(abs * Math.max(0, rates.challengePerBRL));
    case 'savings': {
      if (rates.savingsPerBRL <= 0) return 0;
      return Math.max(1, Math.round(abs * rates.savingsPerBRL));
    }
    case 'penalty': {
      const pts = Math.round(abs * Math.max(0, rates.penaltyPerBRL));
      return pts === 0 ? 0 : -pts;
    }
  }
}

export interface AccountSummary {
  balance: number;
  rawBalance: number;
  totalBonus: number;
  totalPenalty: number;
  totalSpend: number;
  savingsBalance: number;
  pointsBalance: number;
}

/**
 * Calcula saldo atual e totais do ciclo de forma 100% determinística.
 * Respeita Modo Saldo Cheio vs Acumulativo, teto de bônus e trava de piso (R$ 0,00).
 */
export function calculateAccountSummary(account: ChildAccount): AccountSummary {
  let totalBonus = 0;
  let totalPenalty = 0;
  let totalSpend = 0;
  let netDelta = 0;

  for (const tx of account.transactions) {
    if (tx.type === 'points_earn' || tx.type === 'points_redeem') continue;

    if (tx.type === 'bonus' || tx.type === 'combo') {
      totalBonus += Math.max(0, tx.amount);
    } else if (tx.type === 'penalty') {
      totalPenalty += Math.abs(Math.min(0, tx.amount));
    } else if (tx.type === 'spend' || tx.type === 'advance') {
      totalSpend += Math.abs(Math.min(0, tx.amount));
    }

    netDelta += tx.amount;
  }

  // Aplica teto de bônus se configurado
  let effectiveNet = netDelta;
  if (account.bonusCap !== null && totalBonus > account.bonusCap) {
    const excess = totalBonus - account.bonusCap;
    effectiveNet -= excess;
    totalBonus = account.bonusCap;
  }

  const base = account.balanceMode === 'full' ? account.baseAllowance : 0;
  const rawBalance = round2(base + effectiveNet);
  const balance = !account.allowNegative && rawBalance < 0 ? 0 : rawBalance;

  return {
    balance,
    rawBalance,
    totalBonus: round2(totalBonus),
    totalPenalty: round2(totalPenalty),
    totalSpend: round2(totalSpend),
    savingsBalance: round2(account.savingsBalance),
    pointsBalance: account.pointsBalance,
  };
}

/**
 * Calcula valor parcial com base nos atalhos de 75%, 50%, 25% ou manual.
 */
export function calculatePartialAmount(
  requestedAmount: number,
  factor: 0.75 | 0.5 | 0.25 | 'manual',
  manualValue?: number
): number {
  if (factor === 'manual') {
    return round2(Math.max(0, manualValue ?? 0));
  }
  return round2(requestedAmount * factor);
}

/**
 * Gera lançamento de estorno (mantendo o lançamento original no extrato para auditoria).
 */
export function createReversalTransaction(original: Transaction, actorName: string): Transaction {
  return {
    id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    childId: original.childId,
    type: 'reversal',
    title: `Estorno: ${original.title}`,
    amount: round2(-original.amount),
    pointsDelta: -original.pointsDelta,
    createdBy: actorName,
    createdAt: new Date().toISOString(),
    reversedTxId: original.id,
  };
}

/**
 * Calcula rendimento simulado do Cofrinho no fechamento do ciclo.
 */
export function calculateSavingsInterest(savingsBalance: number, interestRatePercent: number): number {
  if (savingsBalance <= 0 || interestRatePercent <= 0) return 0;
  return round2(savingsBalance * (interestRatePercent / 100));
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatBRL(value: number): string {
  const abs = Math.abs(value).toFixed(2).replace('.', ',');
  return (value < 0 ? '- R$ ' : 'R$ ') + abs;
}

export function formatDateTimeBR(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
