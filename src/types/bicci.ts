export type UserRole = 'parent' | 'child';
export type ThemeId =
  | 'florenca'
  | 'fintech'
  | 'royal'
  | 'areia'
  | 'noite'
  | 'obsidian'
  | 'rosa'
  | 'coral'
  | 'menta'
  | 'grafite';
export type BalanceMode = 'full' | 'accumulative';
export type CycleType = 'weekly' | 'biweekly' | 'monthly';
export type ShortcutType = 'bonus' | 'penalty' | 'combo' | 'privilege';
export type TransactionType =
  | 'bonus'
  | 'penalty'
  | 'combo'
  | 'spend'
  | 'advance'
  | 'savings_transfer'
  | 'interest'
  | 'reversal'
  | 'points_earn'
  | 'points_redeem';

export type RequestStatus = 'pending' | 'approved' | 'partial' | 'rejected';

export interface UserProfile {
  id: string;
  role: UserRole;
  displayName: string;
  avatarDataUrl?: string;
  theme: ThemeId;
  pin?: string;
}

export interface ShortcutItem {
  id: string;
  type: ShortcutType;
  title: string;
  amount: number; // Em R$ (para privilege é 0)
  pointsValue: number; // Pontos ganhos (bonus/combo) ou custo em pontos (privilege)
  active: boolean;
}

export interface Transaction {
  id: string;
  childId: string;
  type: TransactionType;
  title: string;
  amount: number;
  pointsDelta: number;
  createdBy: string;
  createdAt: string; // ISO string com data e hora exata
  reversedTxId?: string;
  isReversed?: boolean;
  childExplanation?: string;
}

export interface BonusRequest {
  id: string;
  childId: string;
  shortcutId?: string;
  title: string;
  requestedAmount: number;
  pointsValue: number;
  approvedAmount?: number;
  extraBonusAmount?: number;
  status: RequestStatus;
  childNote?: string;
  evidencePhotoUrl?: string;
  parentReason?: string;
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
}

export interface Challenge {
  id: string;
  childId: string;
  title: string;
  rewardAmount: number;
  rewardPoints: number;
  dueDate: string;
  status: 'active' | 'completed' | 'expired';
}

export interface NotificationItem {
  id: string;
  targetRole: UserRole;
  childId?: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

export interface CycleSnapshot {
  id: string;
  childId: string;
  closedAt: string;
  closingBalance: number;
  totalBonus: number;
  totalPenalty: number;
  payoutAction: 'paid' | 'carried_over' | 'moved_to_savings';
}

export interface ChildAccount {
  id: string;
  displayName: string;
  age: number;
  avatarDataUrl?: string;
  theme: ThemeId;
  balanceMode: BalanceMode;
  baseAllowance: number;
  cycleType: CycleType;
  allowNegative: boolean;
  bonusCap: number | null;
  savingsInterestRate: number;
  savingsBalance: number;
  pointsBalance: number;
  goals: SavingsGoal[];
  transactions: Transaction[];
  requests: BonusRequest[];
  challenges: Challenge[];
  closedCycles: CycleSnapshot[];
}

export interface PointsRateTable {
  bonusPerBRL: number;     // Ex: 2 pts por R$ 1
  comboPerBRL: number;     // Ex: 2.5 pts por R$ 1
  challengePerBRL: number; // Ex: 2 pts por R$ 1
  savingsPerBRL: number;   // Ex: 0.5 pt por R$ 1 (mín. 1 pt)
  penaltyPerBRL: number;   // Ex: 1 pt descontado por R$ 1
}

export interface BicciState {
  parents: UserProfile[];
  activeParentId: string;
  children: ChildAccount[];
  activeChildId: string;
  shortcuts: ShortcutItem[];
  notifications: NotificationItem[];
  pointsRates?: PointsRateTable;
}
