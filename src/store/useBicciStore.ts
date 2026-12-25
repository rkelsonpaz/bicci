import { useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  BalanceMode,
  BicciState,
  CycleType,
  PointsRateTable,
  ShortcutItem,
  ShortcutType,
  ThemeId,
  TransactionType,
} from '../types/bicci';
import { INITIAL_STATE } from './initialState';
import {
  calculateAccountSummary,
  calculatePointsForAmount,
  calculateSavingsInterest,
  createReversalTransaction,
  DEFAULT_POINTS_RATES,
  formatBRL,
  round2,
} from '../engine/financeEngine';

const STORAGE_KEY = 'bicci_state_v1';

export function useBicciStore(
  familyId?: string,
  childSession?: { authUserId: string; displayName: string } | null
) {
  const [state, setState] = useState<BicciState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved) as BicciState;
    } catch {
      // fallback to initial state
    }
    return INITIAL_STATE;
  });
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'online'>(
    familyId && isSupabaseConfigured ? 'syncing' : 'local'
  );
  const [hydrated, setHydrated] = useState(!familyId || !isSupabaseConfigured);
  const hydratedRef = useRef(false);
  const skipNextPushRef = useRef(false);

  // Carregamento inicial + assinatura Realtime do Supabase
  useEffect(() => {
    if (!familyId || !isSupabaseConfigured || !supabase) {
      setSyncStatus('local');
      hydratedRef.current = false;
      setHydrated(true);
      return;
    }

    let cancelled = false;
    setSyncStatus('syncing');
    setHydrated(false);

    supabase
      .from('families')
      .select('state_json')
      .eq('id', familyId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.state_json) {
          skipNextPushRef.current = true;
          setState(data.state_json as BicciState);
        }
        hydratedRef.current = true;
        setHydrated(true);
        setSyncStatus('online');
      });

    const channel = supabase
      .channel(`bicci-family-${familyId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'families', filter: `id=eq.${familyId}` },
        (payload) => {
          const next = (payload.new as { state_json?: BicciState })?.state_json;
          if (next) {
            skipNextPushRef.current = true;
            setState(next);
          }
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase?.removeChannel(channel);
    };
  }, [familyId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }

    if (!familyId || !isSupabaseConfigured || !supabase || !hydratedRef.current) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    supabase
      .from('families')
      .update({ state_json: state, updated_at: new Date().toISOString() })
      .eq('id', familyId)
      .then(() => {
        setSyncStatus('online');
      });
  }, [state, familyId]);

  const lockedChildId = childSession ? `c_${childSession.authUserId.slice(0, 8)}` : null;

  // Se logou como filho e ainda não existe conta própria dele na família, cria automaticamente
  useEffect(() => {
    if (!hydrated || !childSession || !lockedChildId) return;
    setState((prev) => {
      if (prev.children.some((c) => c.id === lockedChildId)) return prev;
      const newChild = {
        id: lockedChildId,
        displayName: childSession.displayName.trim() || 'Filho',
        age: 10,
        theme: 'florenca' as ThemeId,
        balanceMode: 'full' as BalanceMode,
        baseAllowance: 100,
        cycleType: 'monthly' as CycleType,
        allowNegative: false,
        bonusCap: null,
        savingsInterestRate: 5,
        savingsBalance: 0,
        pointsBalance: 0,
        goals: [],
        transactions: [],
        requests: [],
        challenges: [],
        closedCycles: [],
      };
      return {
        ...prev,
        children: [...prev.children, newChild],
      };
    });
  }, [hydrated, childSession?.authUserId, childSession?.displayName, lockedChildId]);

  const pointsRates: PointsRateTable = {
    ...DEFAULT_POINTS_RATES,
    ...(state.pointsRates ?? {}),
  };

  const updatePointsRates = (patch: Partial<PointsRateTable>) => {
    setState((prev) => ({
      ...prev,
      pointsRates: {
        ...DEFAULT_POINTS_RATES,
        ...(prev.pointsRates ?? {}),
        ...patch,
      },
    }));
  };

  const activeParent = state.parents.find((p) => p.id === state.activeParentId) ?? state.parents[0];
  const activeChild = lockedChildId
    ? (state.children.find((c) => c.id === lockedChildId) ?? state.children[0])
    : (state.children.find((c) => c.id === state.activeChildId) ?? state.children[0]);

  const updateChild = (childId: string, updater: (c: typeof activeChild) => typeof activeChild) => {
    setState((prev) => ({
      ...prev,
      children: prev.children.map((c) => (c.id === childId ? updater(c) : c)),
    }));
  };

  const addNotification = (targetRole: 'parent' | 'child', childId: string, title: string, body: string) => {
    setState((prev) => ({
      ...prev,
      notifications: [
        {
          id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          targetRole,
          childId,
          title,
          body,
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
    }));
  };

  const addTransaction = (
    childId: string,
    type: TransactionType,
    title: string,
    amount: number,
    pointsDelta = 0
  ) => {
    const actor = activeParent.displayName;
    const tx = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      childId,
      type,
      title,
      amount: round2(amount),
      pointsDelta,
      createdBy: actor,
      createdAt: new Date().toISOString(),
    };
    updateChild(childId, (c) => ({
      ...c,
      pointsBalance: Math.max(0, c.pointsBalance + pointsDelta),
      transactions: [tx, ...c.transactions],
    }));
    addNotification(
      'child',
      childId,
      amount >= 0 ? 'Nova movimentação (+)' : 'Nova movimentação (-)',
      `${actor} lançou "${title}" (${amount >= 0 ? '+' : ''}${formatBRL(amount)}${pointsDelta > 0 ? ` e +${pointsDelta} pts` : ''}).`
    );
  };

  const reverseTransaction = (childId: string, txId: string) => {
    const child = state.children.find((c) => c.id === childId);
    const orig = child?.transactions.find((t) => t.id === txId);
    if (!orig || orig.isReversed || orig.type === 'reversal') return;
    const rev = createReversalTransaction(orig, activeParent.displayName);
    updateChild(childId, (c) => ({
      ...c,
      pointsBalance: Math.max(0, c.pointsBalance + rev.pointsDelta),
      transactions: [rev, ...c.transactions.map((t) => (t.id === txId ? { ...t, isReversed: true } : t))],
    }));
    addNotification('child', childId, 'Lançamento estornado', `${activeParent.displayName} estornou "${orig.title}".`);
  };

  const addChildExplanation = (childId: string, txId: string, explanation: string) => {
    updateChild(childId, (c) => ({
      ...c,
      transactions: c.transactions.map((t) => (t.id === txId ? { ...t, childExplanation: explanation } : t)),
    }));
    addNotification('parent', childId, `${activeChild.displayName} comentou uma penalidade`, explanation);
  };

  const requestBonus = (shortcut: ShortcutItem, childNote?: string, evidencePhotoUrl?: string) => {
    const req = {
      id: `req_${Date.now()}`,
      childId: activeChild.id,
      shortcutId: shortcut.id,
      title: shortcut.title,
      requestedAmount: shortcut.amount,
      pointsValue: shortcut.pointsValue,
      status: 'pending' as const,
      childNote,
      evidencePhotoUrl,
      createdAt: new Date().toISOString(),
    };
    updateChild(activeChild.id, (c) => ({ ...c, requests: [req, ...c.requests] }));
    addNotification(
      'parent',
      activeChild.id,
      `Novo pedido de ${activeChild.displayName}`,
      `Pediu +${formatBRL(shortcut.amount)} por "${shortcut.title}".`
    );
  };

  const approveRequestTotal = (childId: string, reqId: string, extraBonus = 0, note?: string) => {
    const child = state.children.find((c) => c.id === childId);
    const req = child?.requests.find((r) => r.id === reqId);
    if (!req) return;
    const totalAmount = round2(req.requestedAmount + Math.max(0, extraBonus));
    updateChild(childId, (c) => ({
      ...c,
      requests: c.requests.map((r) =>
        r.id === reqId
          ? {
              ...r,
              status: 'approved',
              approvedAmount: totalAmount,
              extraBonusAmount: Math.max(0, extraBonus),
              parentReason: note,
              reviewedBy: activeParent.displayName,
              reviewedAt: new Date().toISOString(),
            }
          : r
      ),
    }));
    addTransaction(
      childId,
      'bonus',
      extraBonus > 0 ? `${req.title} (+ bônus extra)` : req.title,
      totalAmount,
      req.pointsValue
    );
  };

  const approveRequestPartial = (childId: string, reqId: string, adjustedAmount: number, reason: string) => {
    const child = state.children.find((c) => c.id === childId);
    const req = child?.requests.find((r) => r.id === reqId);
    if (!req) return;
    const val = round2(Math.max(0, adjustedAmount));
    updateChild(childId, (c) => ({
      ...c,
      requests: c.requests.map((r) =>
        r.id === reqId
          ? {
              ...r,
              status: 'partial',
              approvedAmount: val,
              parentReason: reason || 'Aprovado parcialmente.',
              reviewedBy: activeParent.displayName,
              reviewedAt: new Date().toISOString(),
            }
          : r
      ),
    }));
    addTransaction(childId, 'bonus', `${req.title} (parcial)`, val, Math.round(req.pointsValue / 2));
    addNotification(
      'child',
      childId,
      'Pedido aprovado parcialmente',
      `${activeParent.displayName} ajustou "${req.title}" para +${formatBRL(val)}. Motivo: ${reason || 'Aprovado parcialmente.'}`
    );
  };

  const rejectRequest = (childId: string, reqId: string, reason: string) => {
    const child = state.children.find((c) => c.id === childId);
    const req = child?.requests.find((r) => r.id === reqId);
    if (!req) return;
    const finalReason = reason.trim() || 'Tarefa ainda incompleta.';
    updateChild(childId, (c) => ({
      ...c,
      requests: c.requests.map((r) =>
        r.id === reqId
          ? {
              ...r,
              status: 'rejected',
              parentReason: finalReason,
              reviewedBy: activeParent.displayName,
              reviewedAt: new Date().toISOString(),
            }
          : r
      ),
    }));
    addNotification(
      'child',
      childId,
      'Pedido não aprovado',
      `"${req.title}" foi recusado por ${activeParent.displayName}. Motivo: ${finalReason}`
    );
  };

  const transferToSavings = (childId: string, amount: number, goalId?: string) => {
    const val = round2(Math.max(0, amount));
    if (val <= 0) return 0;
    const earnedPts = calculatePointsForAmount('savings', val, pointsRates);
    updateChild(childId, (c) => ({
      ...c,
      savingsBalance: round2(c.savingsBalance + val),
      goals: c.goals.map((g) => (g.id === goalId ? { ...g, currentAmount: round2(g.currentAmount + val) } : g)),
      transactions: [
        {
          id: `tx_${Date.now()}`,
          childId,
          type: 'savings_transfer',
          title: 'Guardou no Cofrinho',
          amount: -val,
          pointsDelta: earnedPts,
          createdBy: c.displayName,
          createdAt: new Date().toISOString(),
        },
        ...c.transactions,
      ],
      pointsBalance: c.pointsBalance + earnedPts,
    }));
    return earnedPts;
  };

  const redeemPrivilege = (childId: string, privilege: ShortcutItem) => {
    const child = state.children.find((c) => c.id === childId);
    if (!child || child.pointsBalance < privilege.pointsValue) return false;
    updateChild(childId, (c) => ({
      ...c,
      pointsBalance: c.pointsBalance - privilege.pointsValue,
      transactions: [
        {
          id: `tx_${Date.now()}`,
          childId,
          type: 'points_redeem',
          title: `Privilégio: ${privilege.title}`,
          amount: 0,
          pointsDelta: -privilege.pointsValue,
          createdBy: c.displayName,
          createdAt: new Date().toISOString(),
        },
        ...c.transactions,
      ],
    }));
    addNotification(
      'parent',
      childId,
      `${child.displayName} resgatou um privilégio!`,
      `Trocou ${privilege.pointsValue} pts por "${privilege.title}".`
    );
    return true;
  };

  const closeCycle = (childId: string, payoutAction: 'paid' | 'carried_over' | 'moved_to_savings') => {
    const child = state.children.find((c) => c.id === childId);
    if (!child) return;
    const summary = calculateAccountSummary(child);
    const interest = calculateSavingsInterest(child.savingsBalance, child.savingsInterestRate);

    updateChild(childId, (c) => {
      const nextSavings = round2(
        c.savingsBalance + interest + (payoutAction === 'moved_to_savings' ? Math.max(0, summary.balance) : 0)
      );
      return {
        ...c,
        savingsBalance: nextSavings,
        closedCycles: [
          {
            id: `cyc_${Date.now()}`,
            childId,
            closedAt: new Date().toISOString(),
            closingBalance: summary.balance,
            totalBonus: summary.totalBonus,
            totalPenalty: summary.totalPenalty,
            payoutAction,
          },
          ...c.closedCycles,
        ],
        transactions:
          payoutAction === 'carried_over' && summary.balance !== 0
            ? [
                {
                  id: `tx_carry_${Date.now()}`,
                  childId,
                  type: 'bonus',
                  title: 'Saldo acumulado do ciclo anterior',
                  amount: summary.balance,
                  pointsDelta: 0,
                  createdBy: activeParent.displayName,
                  createdAt: new Date().toISOString(),
                },
              ]
            : [],
      };
    });
    addNotification(
      'child',
      childId,
      'Ciclo encerrado!',
      `Fechamento concluído (${formatBRL(summary.balance)}). Rendimento do cofrinho: +${formatBRL(interest)}.`
    );
  };

  const updateChildConfig = (
    childId: string,
    patch: Partial<{
      displayName: string;
      avatarDataUrl: string;
      theme: ThemeId;
      balanceMode: BalanceMode;
      baseAllowance: number;
      cycleType: CycleType;
      allowNegative: boolean;
      bonusCap: number | null;
      savingsInterestRate: number;
    }>
  ) => {
    updateChild(childId, (c) => ({ ...c, ...patch }));
  };

  const updateParentProfile = (parentId: string, patch: Partial<{ displayName: string; avatarDataUrl: string; theme: ThemeId; pin: string }>) => {
    setState((prev) => ({
      ...prev,
      parents: prev.parents.map((p) => (p.id === parentId ? { ...p, ...patch } : p)),
    }));
  };

  const addShortcut = (type: ShortcutType, title: string, amount: number, pointsValue: number) => {
    const cleanAmount = type === 'penalty' ? -Math.abs(amount) : type === 'privilege' ? 0 : Math.abs(amount);
    setState((prev) => ({
      ...prev,
      shortcuts: [
        ...prev.shortcuts,
        {
          id: `s_${Date.now()}`,
          type,
          title,
          amount: round2(cleanAmount),
          pointsValue: Math.max(0, Math.round(pointsValue)),
          active: true,
        },
      ],
    }));
  };

  const updateShortcut = (
    id: string,
    patch: { type: ShortcutType; title: string; amount: number; pointsValue: number }
  ) => {
    const cleanAmount =
      patch.type === 'penalty'
        ? -Math.abs(patch.amount)
        : patch.type === 'privilege'
        ? 0
        : Math.abs(patch.amount);
    setState((prev) => ({
      ...prev,
      shortcuts: prev.shortcuts.map((s) =>
        s.id === id
          ? {
              ...s,
              type: patch.type,
              title: patch.title,
              amount: round2(cleanAmount),
              pointsValue: Math.max(0, Math.round(patch.pointsValue)),
            }
          : s
      ),
    }));
  };

  const cloneShortcut = (id: string) => {
    setState((prev) => {
      const orig = prev.shortcuts.find((s) => s.id === id);
      if (!orig) return prev;
      return {
        ...prev,
        shortcuts: [
          ...prev.shortcuts,
          {
            ...orig,
            id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            title: `${orig.title} (cópia)`,
          },
        ],
      };
    });
  };

  const deleteShortcut = (id: string) => {
    setState((prev) => ({ ...prev, shortcuts: prev.shortcuts.filter((s) => s.id !== id) }));
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = (targetRole: 'parent' | 'child', childId?: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.targetRole === targetRole && (!n.childId || !childId || n.childId === childId)
          ? { ...n, read: true }
          : n
      ),
    }));
  };

  const completeChallenge = (childId: string, challengeId: string) => {
    const child = state.children.find((c) => c.id === childId);
    const ch = child?.challenges.find((item) => item.id === challengeId);
    if (!ch || ch.status !== 'active') return;
    updateChild(childId, (c) => ({
      ...c,
      challenges: c.challenges.map((item) => (item.id === challengeId ? { ...item, status: 'completed' } : item)),
    }));
    addTransaction(childId, 'combo', `Desafio: ${ch.title}`, ch.rewardAmount, ch.rewardPoints);
  };

  const addChallenge = (childId: string, title: string, rewardAmount: number, rewardPoints: number, dueDate: string) => {
    updateChild(childId, (c) => ({
      ...c,
      challenges: [
        {
          id: `ch_${Date.now()}`,
          childId,
          title,
          rewardAmount: round2(rewardAmount),
          rewardPoints: Math.max(0, Math.round(rewardPoints)),
          dueDate,
          status: 'active',
        },
        ...c.challenges,
      ],
    }));
  };

  const setActiveParentId = (id: string) => setState((prev) => ({ ...prev, activeParentId: id }));
  const setActiveChildId = (id: string) => setState((prev) => ({ ...prev, activeChildId: id }));
  const resetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
  };

  return {
    state,
    syncStatus,
    pointsRates,
    updatePointsRates,
    activeParent,
    activeChild,
    setActiveParentId,
    setActiveChildId,
    addTransaction,
    reverseTransaction,
    addChildExplanation,
    requestBonus,
    approveRequestTotal,
    approveRequestPartial,
    rejectRequest,
    transferToSavings,
    redeemPrivilege,
    closeCycle,
    updateChildConfig,
    updateParentProfile,
    addShortcut,
    updateShortcut,
    cloneShortcut,
    deleteShortcut,
    markNotificationRead,
    markAllNotificationsRead,
    completeChallenge,
    addChallenge,
    resetDemo,
  };
}
