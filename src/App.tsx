import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Camera,
  CheckCheck,
  ChevronDown,
  Coins,
  Copy,
  Home,
  Lock,
  LogOut,
  MoreVertical,
  Pencil,
  PiggyBank,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  User,
  Wifi,
} from 'lucide-react';
import { useBicciStore } from './store/useBicciStore';
import { useAuthSession } from './hooks/useAuthSession';
import { isSupabaseConfigured } from './lib/supabase';
import { uploadEvidencePhoto } from './lib/storage';
import {
  getNotificationPermission,
  registerServiceWorker,
  requestNotificationPermission,
  showLocalNotification,
} from './lib/notifications';
import { AuthScreen } from './components/AuthScreen';
import { calculateAccountSummary, calculatePointsForAmount, formatBRL, formatDateTimeBR } from './engine/financeEngine';
import type { BalanceMode, BonusRequest, CycleType, ShortcutItem, ShortcutType, ThemeId, UserRole } from './types/bicci';
import { BicciAvatar } from './components/BicciAvatar';
import { ReviewModal } from './components/ReviewModal';
import { StatementList } from './components/StatementList';

type TabId = 'home' | 'manage' | 'savings' | 'alerts' | 'account';
const APP_VERSION = '1.4.1';

const EMPTY_CHILD_PLACEHOLDER = {
  id: '__empty__',
  displayName: 'Sem filhos',
  age: 0,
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

const THEME_OPTIONS: { id: ThemeId; label: string; swatch: string }[] = [
  { id: 'florenca', label: 'Florença (Esmeralda)', swatch: 'linear-gradient(135deg, #064e3b, #fbbf24)' },
  { id: 'fintech', label: 'Fintech Roxo', swatch: 'linear-gradient(135deg, #581c87, #c084fc)' },
  { id: 'royal', label: 'Azul Royal', swatch: 'linear-gradient(135deg, #1e3a8a, #38bdf8)' },
  { id: 'areia', label: 'Areia Renascentista', swatch: 'linear-gradient(135deg, #7c2d12, #fbbf24)' },
  { id: 'noite', label: 'Noite (Escuro)', swatch: 'linear-gradient(135deg, #020617, #38bdf8)' },
  { id: 'obsidian', label: 'Obsidiana (Escuro Ouro)', swatch: 'linear-gradient(135deg, #09090b, #f59e0b)' },
  { id: 'rosa', label: 'Rosa Pink', swatch: 'linear-gradient(135deg, #be185d, #f472b6)' },
  { id: 'coral', label: 'Coral Pôr do Sol', swatch: 'linear-gradient(135deg, #ea580c, #fb923c)' },
  { id: 'menta', label: 'Menta Fresca', swatch: 'linear-gradient(135deg, #0f766e, #2dd4bf)' },
  { id: 'grafite', label: 'Grafite Executivo', swatch: 'linear-gradient(135deg, #334155, #94a3b8)' },
];

export default function App() {
  const auth = useAuthSession();
  const childSession =
    auth.profile?.role === 'child'
      ? { authUserId: auth.profile.authUserId, displayName: auth.profile.displayName }
      : null;
  const store = useBicciStore(auth.profile?.familyId, childSession);
  const { state, activeParent } = store;
  const hasChildren = state.children.length > 0;
  const activeChild = store.activeChild ?? EMPTY_CHILD_PLACEHOLDER;

  // Papel definido exclusivamente pela conta logada (sem chave de troca no topo)
  const role: UserRole = auth.profile?.role ?? 'parent';
  const [tab, setTab] = useState<TabId>('home');
  const [parentUnlocked, setParentUnlocked] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Modal de revisão (Pais)
  const [reviewState, setReviewState] = useState<{ req: BonusRequest; mode: 'approve' | 'partial' | 'reject' } | null>(null);

  // Lançamento avulso (Pais)
  const [avulsoOpen, setAvulsoOpen] = useState(false);
  const [avulsoType, setAvulsoType] = useState<'bonus' | 'penalty' | 'spend' | 'advance'>('bonus');
  const [avulsoTitle, setAvulsoTitle] = useState('');
  const [avulsoAmount, setAvulsoAmount] = useState('');

  // Novo / Editar atalho (Gestão)
  const [editingScId, setEditingScId] = useState<string | null>(null);
  const [newScType, setNewScType] = useState<ShortcutType>('bonus');
  const [newScTitle, setNewScTitle] = useState('');
  const [newScAmount, setNewScAmount] = useState('');
  const [newScPoints, setNewScPoints] = useState('5');

  // Novo desafio (Gestão)
  const [chTitle, setChTitle] = useState('');
  const [chAmount, setChAmount] = useState('15');
  const [chPoints, setChPoints] = useState('20');
  const [chDue, setChDue] = useState('Domingo');

  // Transferência Cofrinho (Filho)
  const [saveAmount, setSaveAmount] = useState('10');
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  // Evidência fotográfica no pedido do filho
  const [pendingShortcut, setPendingShortcut] = useState<ShortcutItem | null>(null);
  const [evidenceNote, setEvidenceNote] = useState('');
  const [evidencePhotoUrl, setEvidencePhotoUrl] = useState<string | undefined>(undefined);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Notificações PWA
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const lastNotifIdRef = useRef<string | null>(null);

  useEffect(() => {
    registerServiceWorker();
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const summary = useMemo(() => calculateAccountSummary(activeChild), [activeChild]);
  const activeTheme: ThemeId = role === 'parent' ? activeParent.theme : activeChild.theme;

  const bonuses = state.shortcuts.filter((s) => s.type === 'bonus' && s.active);
  const penalties = state.shortcuts.filter((s) => s.type === 'penalty' && s.active);
  const combos = state.shortcuts.filter((s) => s.type === 'combo' && s.active);
  const privileges = state.shortcuts.filter((s) => s.type === 'privilege' && s.active);
  const pendingRequests = activeChild.requests.filter((r) => r.status === 'pending');

  const myAlerts = state.notifications.filter(
    (n) => n.targetRole === role && (!n.childId || n.childId === activeChild.id)
  );
  const unreadAlerts = myAlerts.filter((a) => !a.read);

  // Dispara notificação nativa quando chegar um novo alerta via Realtime
  useEffect(() => {
    const latest = myAlerts[0];
    if (!latest) return;
    if (lastNotifIdRef.current === null) {
      lastNotifIdRef.current = latest.id;
      return;
    }
    if (latest.id !== lastNotifIdRef.current) {
      lastNotifIdRef.current = latest.id;
      showLocalNotification(latest.title, latest.body);
    }
  }, [myAlerts]);

  const handlePhotoUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (role === 'parent') {
        store.updateParentProfile(activeParent.id, { avatarDataUrl: dataUrl });
      } else {
        store.updateChildConfig(activeChild.id, { avatarDataUrl: dataUrl });
      }
      notify('Foto de perfil atualizada!');
    };
    reader.readAsDataURL(file);
  };

  const currentAvatar = role === 'parent' ? activeParent.avatarDataUrl : activeChild.avatarDataUrl;
  const currentName = role === 'parent' ? activeParent.displayName : activeChild.displayName;

  if (auth.loading) {
    return (
      <div data-theme="florenca" className="min-h-screen flex items-center justify-center p-6 text-white">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bicci-logo mx-auto flex items-center justify-center text-xl font-black">
            B
          </div>
          <p className="text-xs text-slate-300 font-semibold">Carregando sua conta Bicci...</p>
        </div>
      </div>
    );
  }

  if (isSupabaseConfigured && !auth.profile) {
    return (
      <AuthScreen
        error={auth.error}
        onClearError={() => auth.setError(null)}
        onSignIn={auth.signIn}
        onRegisterFamily={auth.registerParentFamily}
        onJoinFamily={auth.joinFamilyWithCode}
      />
    );
  }

  return (
    <div data-theme={activeTheme} className="min-h-screen flex flex-col items-center py-3 px-3">
      {/* Mockup Mobile-First */}
      <div className="w-full max-w-[420px] h-[780px] bicci-phone-bg rounded-[32px] border-[6px] border-slate-800 shadow-2xl overflow-hidden flex flex-col relative">
        {/* Bloqueio por PIN no Módulo Pais */}
        {role === 'parent' && !parentUnlocked && (
          <div className="absolute inset-0 z-40 bg-slate-900/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-white">
            <div className="w-14 h-14 rounded-2xl bicci-logo flex items-center justify-center mb-3">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-extrabold mb-1">Acesso dos Pais</h2>
            <p className="text-xs text-slate-300 mb-4 text-center">
              Digite o PIN de 4 dígitos ({activeParent.displayName}). Padrão: 1234
            </p>
            <input
              type="password"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              className="w-36 text-center text-2xl tracking-[0.5em] font-bold bg-white/10 border border-white/25 rounded-xl py-2 mb-3 text-white"
            />
            <button
              onClick={() => {
                if (pinInput === (activeParent.pin || '1234')) {
                  setParentUnlocked(true);
                } else {
                  notify('PIN incorreto.');
                }
              }}
              className="px-6 py-2.5 rounded-xl bg-amber-400 text-slate-900 font-extrabold text-xs"
            >
              Desbloquear
            </button>
          </div>
        )}

        {/* Cabeçalho */}
        <header className="bicci-header text-white px-4 pt-3 pb-5 rounded-b-3xl shrink-0">
          <div className="text-center text-base font-black tracking-tight mb-2">Bicci</div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              {currentAvatar ? (
                <img src={currentAvatar} alt={currentName} className="w-9 h-9 rounded-xl object-cover border border-white/30" />
              ) : (
                <div className="w-9 h-9 rounded-xl bicci-logo flex items-center justify-center font-black text-base">B</div>
              )}
              <div className="text-xs font-bold leading-tight">
                {role === 'parent' ? activeParent.displayName : activeChild.displayName}
              </div>
            </div>

            {role === 'parent' && hasChildren && (
              <select
                value={activeChild.id}
                onChange={(e) => store.setActiveChildId(e.target.value)}
                className="bg-white/15 border border-white/25 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white"
              >
                {state.children.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-900">
                    {c.displayName}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Saldo APENAS na aba Início */}
          {tab === 'home' && hasChildren && (
            <div>
              <div className="flex items-center justify-between text-[11px] opacity-85">
                <span>Saldo da Conta</span>
                <span className="bg-white/15 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  {activeChild.balanceMode === 'full' ? 'Saldo Cheio' : 'Acumulativo'} •{' '}
                  {activeChild.cycleType === 'weekly' ? 'Semanal' : activeChild.cycleType === 'biweekly' ? 'Quinzenal' : 'Mensal'}
                </span>
              </div>
              <div className="text-3xl font-black tracking-tight my-1">{formatBRL(summary.balance)}</div>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <div className="bg-white/10 rounded-xl p-2">
                  <div className="text-[10px] opacity-80">Bonificações</div>
                  <div className="text-xs font-extrabold text-emerald-300">+ {formatBRL(summary.totalBonus)}</div>
                </div>
                <div className="bg-white/10 rounded-xl p-2">
                  <div className="text-[10px] opacity-80">Penalidades</div>
                  <div className="text-xs font-extrabold text-red-300">- {formatBRL(summary.totalPenalty)}</div>
                </div>
                <div className="bg-white/10 rounded-xl p-2">
                  <div className="text-[10px] opacity-80">Pontos</div>
                  <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 shrink-0" /> {summary.pointsBalance} pts
                  </div>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Conteúdo rolável */}
        <main className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* ================= MÓDULO PAIS ================= */}
          {role === 'parent' && tab === 'home' && !hasChildren && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center space-y-2.5">
              <div className="text-sm font-extrabold text-slate-800">Nenhum filho conectado ainda</div>
              <p className="text-xs text-slate-500">
                Compartilhe o <strong>Código da Família</strong> (na aba <strong>Conta</strong>) para seus filhos
                entrarem pelo celular deles. Assim que entrarem, o painel aparecerá aqui automaticamente.
              </p>
              <button
                onClick={() => setTab('account')}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Ver Código da Família
              </button>
            </div>
          )}

          {role === 'parent' && tab === 'home' && hasChildren && (
            <>
              <div className="bg-white border border-slate-200 border-l-4 border-l-amber-500 rounded-xl p-3 grid grid-cols-2 divide-x divide-slate-200 text-xs">
                <div className="pr-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Solicitações</div>
                  <div className="font-bold text-slate-800 mt-0.5">
                    {pendingRequests.length
                      ? `${pendingRequests.length} pendente(s)`
                      : 'Nenhuma pendente'}
                  </div>
                </div>
                <div className="pl-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Cofrinho</div>
                  <div className="font-extrabold text-emerald-700 mt-0.5">{formatBRL(summary.savingsBalance)}</div>
                </div>
              </div>

              {pendingRequests.length > 0 && (
                <div className="bg-white border border-amber-300 rounded-2xl p-3.5 space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                    Fila de Aprovação ({pendingRequests.length})
                  </div>
                  {pendingRequests.map((req) => (
                    <div key={req.id} className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex justify-between items-center gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{req.title}</div>
                        <div className="text-[10.5px] text-slate-500">
                          +{formatBRL(req.requestedAmount)} • +{req.pointsValue} pts • {formatDateTimeBR(req.createdAt)}
                        </div>
                        {req.childNote && <div className="text-[11px] text-slate-600 mt-0.5">“{req.childNote}”</div>}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          title="Aprovar total (+ bônus extra)"
                          onClick={() => setReviewState({ req, mode: 'approve' })}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                        >
                          ✓
                        </button>
                        <button
                          title="Aprovar parcial (75%, 50%, 25%, manual)"
                          onClick={() => setReviewState({ req, mode: 'partial' })}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-800 border border-amber-400 text-xs font-bold"
                        >
                          ½
                        </button>
                        <button
                          title="Recusar com motivo"
                          onClick={() => setReviewState({ req, mode: 'reject' })}
                          className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Bonificações */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Bonificações</span>
                  <button
                    onClick={() => setAvulsoOpen(!avulsoOpen)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" /> Avulso
                  </button>
                </div>

                {avulsoOpen && (
                  <div className="mb-3 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={avulsoType}
                        onChange={(e) => setAvulsoType(e.target.value as 'bonus' | 'penalty' | 'spend' | 'advance')}
                        className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white font-semibold"
                      >
                        <option value="bonus">Bonificação (+)</option>
                        <option value="penalty">Penalidade (-)</option>
                        <option value="spend">Gasto / Resgate (-)</option>
                        <option value="advance">Adiantamento / Vale (-)</option>
                      </select>
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Valor R$"
                        value={avulsoAmount}
                        onChange={(e) => setAvulsoAmount(e.target.value)}
                        className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        placeholder="Descrição do lançamento..."
                        value={avulsoTitle}
                        onChange={(e) => setAvulsoTitle(e.target.value)}
                        className="flex-1 border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                      />
                      <button
                        onClick={() => {
                          const val = Number(avulsoAmount);
                          if (!avulsoTitle.trim() || !val) return notify('Preencha descrição e valor.');
                          const signed = avulsoType === 'bonus' ? Math.abs(val) : -Math.abs(val);
                          const pts =
                            avulsoType === 'bonus'
                              ? calculatePointsForAmount('bonus', val, store.pointsRates)
                              : avulsoType === 'penalty'
                              ? calculatePointsForAmount('penalty', val, store.pointsRates)
                              : 0;
                          store.addTransaction(activeChild.id, avulsoType, avulsoTitle.trim(), signed, pts);
                          setAvulsoTitle('');
                          setAvulsoAmount('');
                          setAvulsoOpen(false);
                          notify('Lançamento registrado!');
                        }}
                        className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg text-xs font-bold"
                      >
                        Lançar
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {bonuses.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        store.addTransaction(activeChild.id, 'bonus', s.title, s.amount, s.pointsValue);
                        notify(`+${formatBRL(s.amount)} (${s.title})`);
                      }}
                      className="text-left p-2.5 rounded-xl border border-slate-200 border-l-4 border-l-emerald-600 bg-white active:scale-95 transition"
                    >
                      <div className="text-xs font-bold text-slate-800">{s.title}</div>
                      <div className="text-[11px] font-bold flex items-center gap-1">
                        <span className="text-emerald-600">+ {formatBRL(s.amount)}</span>
                        {s.pointsValue > 0 && (
                          <>
                            <span className="text-slate-300">•</span>
                            <span className="text-amber-600">+{s.pointsValue} pts</span>
                          </>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Penalidades */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">Penalidades</div>
                <div className="grid grid-cols-2 gap-2">
                  {penalties.map((s) => {
                    const penaltyPts =
                      s.pointsValue > 0
                        ? -s.pointsValue
                        : calculatePointsForAmount('penalty', s.amount, store.pointsRates);
                    return (
                      <button
                        key={s.id}
                        onClick={() => {
                          store.addTransaction(activeChild.id, 'penalty', s.title, s.amount, penaltyPts);
                          notify(`${formatBRL(s.amount)}${penaltyPts < 0 ? ` (${penaltyPts} pts)` : ''} — ${s.title}`);
                        }}
                        className="text-left p-2.5 rounded-xl border border-slate-200 border-l-4 border-l-red-600 bg-white active:scale-95 transition"
                      >
                        <div className="text-xs font-bold text-slate-800">{s.title}</div>
                        <div className="text-[11px] font-bold flex items-center gap-1">
                          <span className="text-red-600">{formatBRL(s.amount)}</span>
                          {penaltyPts < 0 && (
                            <>
                              <span className="text-slate-300">•</span>
                              <span className="text-amber-600">{penaltyPts} pts</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Combos */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">Combos</div>
                <div className="grid grid-cols-2 gap-2">
                  {combos.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        store.addTransaction(activeChild.id, 'combo', s.title, s.amount, s.pointsValue);
                        notify(`⚡ ${s.title} (+${formatBRL(s.amount)})`);
                      }}
                      className="text-left p-2.5 rounded-xl border border-amber-300 border-l-4 border-l-amber-500 bg-amber-50 active:scale-95 transition"
                    >
                      <div className="text-xs font-bold text-slate-900">⚡ {s.title}</div>
                      <div className="text-[11px] font-bold flex items-center gap-1">
                        <span className="text-emerald-600">+ {formatBRL(s.amount)}</span>
                        {s.pointsValue > 0 && (
                          <>
                            <span className="text-slate-400">•</span>
                            <span className="text-amber-600">+{s.pointsValue} pts</span>
                          </>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <StatementList
                transactions={activeChild.transactions}
                role="parent"
                onReverse={(txId) => {
                  store.reverseTransaction(activeChild.id, txId);
                  notify('Lançamento estornado.');
                }}
                onExplain={() => {}}
              />
            </>
          )}

          {role === 'parent' && tab === 'manage' && (
            <>
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Regras da Conta — {activeChild.displayName}
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Modo do Saldo</span>
                  <select
                    value={activeChild.balanceMode}
                    onChange={(e) => store.updateChildConfig(activeChild.id, { balanceMode: e.target.value as BalanceMode })}
                    className="border border-slate-300 rounded-lg px-2 py-1 font-semibold bg-slate-50"
                  >
                    <option value="full">Saldo Cheio (Desconto)</option>
                    <option value="accumulative">Acumulativo (Do Zero)</option>
                  </select>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Mesada Base (R$)</span>
                  <input
                    type="number"
                    value={activeChild.baseAllowance}
                    onChange={(e) => store.updateChildConfig(activeChild.id, { baseAllowance: Number(e.target.value) || 0 })}
                    className="w-24 border border-slate-300 rounded-lg px-2 py-1 font-semibold bg-slate-50 text-right"
                  />
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Ciclo</span>
                  <select
                    value={activeChild.cycleType}
                    onChange={(e) => store.updateChildConfig(activeChild.id, { cycleType: e.target.value as CycleType })}
                    className="border border-slate-300 rounded-lg px-2 py-1 font-semibold bg-slate-50"
                  >
                    <option value="weekly">Semanal</option>
                    <option value="biweekly">Quinzenal</option>
                    <option value="monthly">Mensal</option>
                  </select>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Saldo Negativo</span>
                  <select
                    value={String(activeChild.allowNegative)}
                    onChange={(e) => store.updateChildConfig(activeChild.id, { allowNegative: e.target.value === 'true' })}
                    className="border border-slate-300 rounded-lg px-2 py-1 font-semibold bg-slate-50"
                  >
                    <option value="false">Bloquear (trava em R$ 0)</option>
                    <option value="true">Permitir (gera dívida)</option>
                  </select>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Juros Cofrinho (% ciclo)</span>
                  <input
                    type="number"
                    value={activeChild.savingsInterestRate}
                    onChange={(e) => store.updateChildConfig(activeChild.id, { savingsInterestRate: Number(e.target.value) || 0 })}
                    className="w-20 border border-slate-300 rounded-lg px-2 py-1 font-semibold bg-slate-50 text-right"
                  />
                </div>
                <div className="pt-2 border-t border-slate-100 flex gap-2">
                  <button
                    onClick={() => {
                      store.closeCycle(activeChild.id, 'paid');
                      notify('Ciclo fechado (pago em dinheiro/Pix)!');
                    }}
                    className="flex-1 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                  >
                    Fechar Ciclo (Pagar)
                  </button>
                  <button
                    onClick={() => {
                      store.closeCycle(activeChild.id, 'moved_to_savings');
                      notify('Saldo transferido para o Cofrinho!');
                    }}
                    className="flex-1 py-2 rounded-xl bg-amber-500 text-slate-900 text-xs font-bold"
                  >
                    Fechar → Cofrinho
                  </button>
                </div>
              </div>

              {/* Tabela de Pontos (por R$ 1,00) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-amber-600" /> Tabela de Pontos (por R$ 1)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="flex justify-between items-center bg-emerald-50/60 border border-emerald-200 rounded-xl px-2.5 py-1.5">
                    <span className="font-semibold text-emerald-900">Bonificações</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={store.pointsRates.bonusPerBRL}
                      onChange={(e) => store.updatePointsRates({ bonusPerBRL: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-14 text-right font-bold bg-white border border-emerald-300 rounded-lg px-1.5 py-0.5"
                    />
                  </label>
                  <label className="flex justify-between items-center bg-amber-50/70 border border-amber-200 rounded-xl px-2.5 py-1.5">
                    <span className="font-semibold text-amber-900">Combos</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={store.pointsRates.comboPerBRL}
                      onChange={(e) => store.updatePointsRates({ comboPerBRL: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-14 text-right font-bold bg-white border border-amber-300 rounded-lg px-1.5 py-0.5"
                    />
                  </label>
                  <label className="flex justify-between items-center bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                    <span className="font-semibold text-slate-800">Desafios</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={store.pointsRates.challengePerBRL}
                      onChange={(e) => store.updatePointsRates({ challengePerBRL: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-14 text-right font-bold bg-white border border-slate-300 rounded-lg px-1.5 py-0.5"
                    />
                  </label>
                  <label className="flex justify-between items-center bg-sky-50/60 border border-sky-200 rounded-xl px-2.5 py-1.5">
                    <span className="font-semibold text-sky-900">Cofrinho</span>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      value={store.pointsRates.savingsPerBRL}
                      onChange={(e) => store.updatePointsRates({ savingsPerBRL: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-14 text-right font-bold bg-white border border-sky-300 rounded-lg px-1.5 py-0.5"
                    />
                  </label>
                  <label className="col-span-2 flex justify-between items-center bg-red-50/60 border border-red-200 rounded-xl px-2.5 py-1.5">
                    <span className="font-semibold text-red-900">Penalidades (desconto por R$ 1)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={store.pointsRates.penaltyPerBRL}
                      onChange={(e) => store.updatePointsRates({ penaltyPerBRL: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-16 text-right font-bold bg-white border border-red-300 rounded-lg px-1.5 py-0.5"
                    />
                  </label>
                </div>
              </div>

              {/* Catálogo de Ações */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Catálogo de Ações
                </div>
                <div className="max-h-96 overflow-y-auto space-y-2.5 pr-0.5">
                  {(
                    [
                      {
                        key: 'bonuses',
                        label: 'Bonificações',
                        boxClass: 'bg-emerald-50/45 border-emerald-200',
                        titleClass: 'text-emerald-800',
                        itemClass: 'bg-white border-emerald-200/80 border-l-4 border-l-emerald-500',
                        items: state.shortcuts.filter((s) => s.type === 'bonus'),
                      },
                      {
                        key: 'penalties',
                        label: 'Penalidades',
                        boxClass: 'bg-red-50/45 border-red-200',
                        titleClass: 'text-red-800',
                        itemClass: 'bg-white border-red-200/80 border-l-4 border-l-red-500',
                        items: state.shortcuts.filter((s) => s.type === 'penalty'),
                      },
                      {
                        key: 'combos',
                        label: 'Combos',
                        boxClass: 'bg-amber-50/55 border-amber-200',
                        titleClass: 'text-amber-800',
                        itemClass: 'bg-white border-amber-300 border-l-4 border-l-amber-500',
                        items: state.shortcuts.filter((s) => s.type === 'combo'),
                      },
                      {
                        key: 'privileges',
                        label: 'Privilégios • Loja de Pontos',
                        boxClass: 'bg-violet-50/45 border-violet-200',
                        titleClass: 'text-violet-800',
                        itemClass: 'bg-white border-violet-200/80 border-l-4 border-l-violet-500',
                        items: state.shortcuts.filter((s) => s.type === 'privilege'),
                      },
                    ] as const
                  ).map((group) => (
                    <div key={group.key} className={`rounded-xl border p-2.5 space-y-1.5 ${group.boxClass}`}>
                      <div className={`flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider px-0.5 ${group.titleClass}`}>
                        <span className="inline-flex items-center gap-1">
                          {group.key === 'privileges' && <Coins className="w-3.5 h-3.5 text-amber-600" />}
                          {group.label}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-white/80 text-[10px] font-bold">
                          {group.items.length}
                        </span>
                      </div>
                      {group.items.length === 0 ? (
                        <div className="text-[11px] text-slate-400 italic px-2 py-1">Nenhum item cadastrado.</div>
                      ) : (
                        group.items.map((s) => (
                          <div
                            key={s.id}
                            className={`flex justify-between items-center border rounded-xl px-2.5 py-1.5 text-xs shadow-sm ${
                              editingScId === s.id ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-400' : group.itemClass
                            }`}
                          >
                            <span className="min-w-0 truncate pr-2">
                              <strong>{s.title}</strong>{' '}
                              <span className="font-semibold">
                                (
                                {s.type === 'privilege' ? (
                                  <span className="text-amber-600">{s.pointsValue} pts</span>
                                ) : (
                                  <>
                                    <span className={s.amount < 0 ? 'text-red-600' : 'text-emerald-600'}>
                                      {s.amount > 0 ? `+${formatBRL(s.amount)}` : formatBRL(s.amount)}
                                    </span>
                                    {s.pointsValue > 0 && (
                                      <>
                                        <span className="text-slate-400"> / </span>
                                        <span className="text-amber-600">+{s.pointsValue} pts</span>
                                      </>
                                    )}
                                  </>
                                )}
                                )
                              </span>
                            </span>
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                onClick={() => setOpenActionMenuId((prev) => (prev === s.id ? null : s.id))}
                                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                                title="Opções"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>
                              {openActionMenuId === s.id && (
                                <div className="absolute right-0 top-7 z-30 w-28 bg-white border border-slate-200 rounded-xl shadow-lg py-1 text-xs font-semibold">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingScId(s.id);
                                      setNewScType(s.type);
                                      setNewScTitle(s.title);
                                      setNewScAmount(String(Math.abs(s.amount)));
                                      setNewScPoints(String(s.pointsValue));
                                      setOpenActionMenuId(null);
                                    }}
                                    className="w-full px-2.5 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                                  >
                                    <Pencil className="w-3.5 h-3.5" /> Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      store.cloneShortcut(s.id);
                                      setOpenActionMenuId(null);
                                      notify(`"${s.title}" clonado!`);
                                    }}
                                    className="w-full px-2.5 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-blue-600"
                                  >
                                    <Copy className="w-3.5 h-3.5" /> Clonar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (editingScId === s.id) setEditingScId(null);
                                      store.deleteShortcut(s.id);
                                      setOpenActionMenuId(null);
                                      notify('Ação removida.');
                                    }}
                                    className="w-full px-2.5 py-1.5 text-left hover:bg-red-50 flex items-center gap-2 text-red-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> Excluir
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100">
                  <select
                    value={newScType}
                    onChange={(e) => setNewScType(e.target.value as ShortcutType)}
                    className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-slate-50 font-semibold"
                  >
                    <option value="bonus">Bonificação</option>
                    <option value="penalty">Penalidade</option>
                    <option value="combo">Combo</option>
                    <option value="privilege">Privilégio (Pontos)</option>
                  </select>
                  <input
                    placeholder="Nome"
                    value={newScTitle}
                    onChange={(e) => setNewScTitle(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                  />
                  {newScType !== 'privilege' && (
                    <input
                      type="number"
                      placeholder="Valor R$"
                      value={newScAmount}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setNewScAmount(raw);
                        const num = Number(raw);
                        if (num > 0) {
                          const cat = newScType === 'combo' ? 'combo' : newScType === 'penalty' ? 'penalty' : 'bonus';
                          setNewScPoints(String(Math.abs(calculatePointsForAmount(cat, num, store.pointsRates))));
                        }
                      }}
                      className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                    />
                  )}
                  <input
                    type="number"
                    placeholder="Pontos"
                    value={newScPoints}
                    onChange={(e) => setNewScPoints(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                  />
                </div>
                <div className="flex gap-1.5">
                  {editingScId && (
                    <button
                      onClick={() => {
                        setEditingScId(null);
                        setNewScTitle('');
                        setNewScAmount('');
                        setNewScPoints('5');
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold"
                    >
                      Cancelar
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (!newScTitle.trim()) return notify('Informe o nome.');
                      if (editingScId) {
                        store.updateShortcut(editingScId, {
                          type: newScType,
                          title: newScTitle.trim(),
                          amount: Number(newScAmount) || 0,
                          pointsValue: Number(newScPoints) || 0,
                        });
                        setEditingScId(null);
                        notify('Ação atualizada!');
                      } else {
                        store.addShortcut(newScType, newScTitle.trim(), Number(newScAmount) || 0, Number(newScPoints) || 0);
                        notify('Ação criada!');
                      }
                      setNewScTitle('');
                      setNewScAmount('');
                      setNewScPoints('5');
                    }}
                    className="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    {editingScId ? 'Salvar Alteração' : '+ Adicionar Ação'}
                  </button>
                </div>
              </div>

              {/* Desafios */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Missões & Desafios
                </div>
                {activeChild.challenges.map((ch) => (
                  <div key={ch.id} className="flex justify-between items-center bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs">
                    <div>
                      <strong>{ch.title}</strong>
                      <div className="text-[10.5px] font-semibold text-slate-500">
                        <span className="text-emerald-600">+{formatBRL(ch.rewardAmount)}</span> •{' '}
                        <span className="text-amber-600">+{ch.rewardPoints} pts</span> • Prazo: {ch.dueDate}
                      </div>
                    </div>
                    {ch.status === 'active' ? (
                      <button
                        onClick={() => {
                          store.completeChallenge(activeChild.id, ch.id);
                          notify('Desafio concluído!');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                      >
                        Concluir
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-700">✅ Feito</span>
                    )}
                  </div>
                ))}
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <input
                    placeholder="Novo desafio"
                    value={chTitle}
                    onChange={(e) => setChTitle(e.target.value)}
                    className="col-span-3 border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                  />
                  <input type="number" value={chAmount} onChange={(e) => setChAmount(e.target.value)} placeholder="R$" className="border border-slate-300 rounded-lg px-2 py-1 text-xs" />
                  <input type="number" value={chPoints} onChange={(e) => setChPoints(e.target.value)} placeholder="Pts" className="border border-slate-300 rounded-lg px-2 py-1 text-xs" />
                  <input value={chDue} onChange={(e) => setChDue(e.target.value)} placeholder="Prazo" className="border border-slate-300 rounded-lg px-2 py-1 text-xs" />
                </div>
                <button
                  onClick={() => {
                    if (!chTitle.trim()) return;
                    store.addChallenge(activeChild.id, chTitle.trim(), Number(chAmount) || 0, Number(chPoints) || 0, chDue);
                    setChTitle('');
                    notify('Desafio lançado!');
                  }}
                  className="w-full py-1.5 rounded-xl bg-amber-500 text-slate-900 text-xs font-bold"
                >
                  + Lançar Desafio
                </button>
              </div>
            </>
          )}

          {/* ================= MÓDULO FILHO ================= */}
          {role === 'child' && tab === 'home' && (
            <>
              <BicciAvatar child={activeChild} />

              <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Solicitar Bonificação</span>
                  <span className="text-[10.5px] font-semibold text-slate-400">Vai p/ aprovação</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {bonuses.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        setPendingShortcut(s);
                        setEvidenceNote('');
                        setEvidencePhotoUrl(undefined);
                      }}
                      className="text-left p-2.5 rounded-xl border border-slate-200 border-l-4 border-l-emerald-600 bg-white active:scale-95 transition"
                    >
                      <div className="text-xs font-bold text-slate-800">🙋 {s.title}</div>
                      <div className="text-[11px] font-bold flex items-center gap-1">
                        <span className="text-emerald-600">+{formatBRL(s.amount)}</span>
                        {s.pointsValue > 0 && (
                          <>
                            <span className="text-slate-300">•</span>
                            <span className="text-amber-600">+{s.pointsValue} pts</span>
                          </>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {activeChild.requests.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Meus Pedidos</div>
                  {activeChild.requests.slice(0, 5).map((r) => (
                    <div
                      key={r.id}
                      className={`p-2.5 rounded-xl border text-xs ${
                        r.status === 'rejected'
                          ? 'bg-red-50 border-red-200'
                          : r.status === 'pending'
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      <div className="flex justify-between font-bold">
                        <span>{r.title}</span>
                        <span>
                          {r.status === 'pending' && '⏳ Aguardando'}
                          {r.status === 'approved' && `✅ +${formatBRL(r.approvedAmount ?? r.requestedAmount)}`}
                          {r.status === 'partial' && `⚡ Parcial +${formatBRL(r.approvedAmount ?? 0)}`}
                          {r.status === 'rejected' && '❌ Não aprovado'}
                        </span>
                      </div>
                      {r.parentReason && (
                        <div className="mt-1 text-[11px] bg-white/80 rounded-lg px-2 py-1 text-slate-700">
                          💬 {r.reviewedBy}: {r.parentReason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <StatementList
                transactions={activeChild.transactions}
                role="child"
                onReverse={() => {}}
                onExplain={(txId, text) => {
                  store.addChildExplanation(activeChild.id, txId, text);
                  notify('Explicação enviada para os pais!');
                }}
              />
            </>
          )}

          {role === 'child' && tab === 'savings' && (
            <>
              <BicciAvatar
                child={activeChild}
                customMessage={`Você tem ${formatBRL(summary.savingsBalance)} no Cofrinho (rende +${activeChild.savingsInterestRate}%) e ${summary.pointsBalance} pontos para a Loja de Privilégios!`}
              />

              {/* Cofrinho e Metas */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Meu Cofrinho</span>
                  <span className="text-sm font-black text-emerald-700">{formatBRL(summary.savingsBalance)}</span>
                </div>
                {activeChild.goals.map((g) => {
                  const pct = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
                  return (
                    <div key={g.id} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>🎯 {g.title}</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-emerald-500 to-amber-400" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>Guardado: {formatBRL(g.currentAmount)}</span>
                        <span>Meta: {formatBRL(g.targetAmount)}</span>
                      </div>
                    </div>
                  );
                })}
                <div className="flex gap-2 pt-1">
                  <input
                    type="number"
                    value={saveAmount}
                    onChange={(e) => setSaveAmount(e.target.value)}
                    className="w-24 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold"
                  />
                  <button
                    onClick={() => {
                      const val = Number(saveAmount);
                      if (val <= 0 || val > summary.balance) return notify('Saldo insuficiente na conta.');
                      const pts = store.transferToSavings(activeChild.id, val, activeChild.goals[0]?.id);
                      notify(`Guardou ${formatBRL(val)}${pts > 0 ? ` (+${pts} pts)` : ''}!`);
                    }}
                    className="flex-1 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                  >
                    Guardar no Cofrinho (+{calculatePointsForAmount('savings', Number(saveAmount) || 0, store.pointsRates)} pts)
                  </button>
                </div>
              </div>

              {/* Loja de Privilégios via Pontos */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Loja de Privilégios (Pontos)
                  </span>
                  <span className="text-xs font-extrabold text-amber-600 inline-flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5" /> {summary.pointsBalance} pts
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">Troque seus pontos sem gastar o dinheiro da mesada!</p>
                {privileges.map((p) => (
                  <div key={p.id} className="flex justify-between items-center bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" /> {p.title}
                      </div>
                      <div className="text-[11px] font-bold text-amber-700 inline-flex items-center gap-1">
                        <Coins className="w-3 h-3" /> {p.pointsValue} pontos
                      </div>
                    </div>
                    <button
                      disabled={summary.pointsBalance < p.pointsValue}
                      onClick={() => {
                        const ok = store.redeemPrivilege(activeChild.id, p);
                        notify(ok ? `Privilégio "${p.title}" resgatado!` : 'Pontos insuficientes.');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        summary.pointsBalance >= p.pointsValue
                          ? 'bg-amber-500 text-slate-900'
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      Trocar
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ================= ALERTAS (AMBOS) ================= */}
          {tab === 'alerts' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Alertas & Lembretes ({unreadAlerts.length} novos)
                </div>
                <div className="flex items-center gap-1.5">
                  {unreadAlerts.length > 0 && (
                    <button
                      onClick={() => {
                        store.markAllNotificationsRead(role, activeChild.id);
                        notify('Alertas marcados como lidos.');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[10.5px] font-bold"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Ler todos
                    </button>
                  )}
                  {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
                    <button
                      onClick={async () => {
                        const res = await requestNotificationPermission();
                        setNotifPermission(res);
                        notify(
                          res === 'granted'
                            ? 'Notificações ativadas neste celular!'
                            : 'Permissão de notificação não concedida.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[10.5px] font-bold"
                    >
                      <BellRing className="w-3.5 h-3.5" /> Ativar Push
                    </button>
                  )}
                </div>
              </div>
              {unreadAlerts.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">Nenhum alerta pendente no momento.</p>
              ) : (
                unreadAlerts.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      store.markNotificationRead(a.id);
                      if (role === 'parent' && a.title.toLowerCase().includes('pedido')) {
                        setTab('home');
                      }
                    }}
                    className="w-full text-left p-2.5 rounded-xl border text-xs transition bg-amber-50/70 border-amber-300 shadow-sm active:scale-[0.99]"
                  >
                    <div className="flex justify-between font-bold text-slate-800 gap-2">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                        {a.title}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatDateTimeBR(a.createdAt)}</span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{a.body}</p>
                  </button>
                ))
              )}
            </div>
          )}

          {/* ================= CONTA & PERFIL (AMBOS) ================= */}
          {tab === 'account' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Perfil & Configurações
              </div>

              <div className="flex items-center gap-3">
                {currentAvatar ? (
                  <img src={currentAvatar} alt={currentName} className="w-14 h-14 rounded-2xl object-cover border border-slate-300" />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bicci-logo flex items-center justify-center font-black text-xl">
                    {currentName.charAt(0)}
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer">
                  <Camera className="w-4 h-4" /> Alterar foto
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoUpload(e.target.files?.[0])} />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nome de exibição</label>
                <input
                  value={currentName}
                  onChange={(e) =>
                    role === 'parent'
                      ? store.updateParentProfile(activeParent.id, { displayName: e.target.value })
                      : store.updateChildConfig(activeChild.id, { displayName: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>

              {role === 'parent' && (
                <>
                  <div className="flex justify-between items-center text-xs">
                    <span>Responsável ativo</span>
                    <select
                      value={activeParent.id}
                      onChange={(e) => store.setActiveParentId(e.target.value)}
                      className="border border-slate-300 rounded-lg px-2 py-1 font-semibold bg-slate-50"
                    >
                      {state.parents.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span>PIN dos Pais (4 dígitos)</span>
                    <input
                      maxLength={4}
                      value={activeParent.pin || ''}
                      onChange={(e) => store.updateParentProfile(activeParent.id, { pin: e.target.value })}
                      className="w-20 text-center border border-slate-300 rounded-lg px-2 py-1 font-bold bg-slate-50"
                    />
                  </div>
                </>
              )}

              <div className="relative text-xs">
                <div className="flex justify-between items-center gap-2">
                  <span>Tema individual</span>
                  <button
                    type="button"
                    onClick={() => setThemeMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-2 border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold bg-slate-50 text-slate-800"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                      style={{
                        background: (THEME_OPTIONS.find((t) => t.id === activeTheme) ?? THEME_OPTIONS[0]).swatch,
                      }}
                    />
                    <span>{(THEME_OPTIONS.find((t) => t.id === activeTheme) ?? THEME_OPTIONS[0]).label}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                  </button>
                </div>
                {themeMenuOpen && (
                  <div className="mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 grid grid-cols-1 gap-1 max-h-56 overflow-y-auto">
                    {THEME_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          if (role === 'parent') store.updateParentProfile(activeParent.id, { theme: t.id });
                          else store.updateChildConfig(activeChild.id, { theme: t.id });
                          setThemeMenuOpen(false);
                          notify(`Tema "${t.label}" aplicado!`);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left text-xs font-semibold transition ${
                          activeTheme === t.id ? 'bg-amber-50 text-slate-900 ring-1 ring-amber-400' : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                          style={{ background: t.swatch }}
                        />
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {auth.profile && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">{auth.profile.familyName}</span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                      <Wifi className="w-3 h-3" />
                      {store.syncStatus === 'online' ? 'Tempo Real' : 'Sincronizando...'}
                    </span>
                  </div>
                  {role === 'parent' && auth.profile.inviteCode && (
                    <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                      <div>
                        <div className="text-[10px] text-slate-500">Código da Família (para filhos/cônjuge)</div>
                        <div className="font-mono font-extrabold text-sm tracking-wider text-slate-900">
                          {auth.profile.inviteCode}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(auth.profile!.inviteCode);
                          notify('Código copiado!');
                        }}
                        className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                        title="Copiar código"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                <span className="text-[11px] text-slate-400">
                  Bicci v{APP_VERSION} ({store.syncStatus === 'online' ? 'Nuvem' : 'Local'})
                </span>
                <div className="flex items-center gap-3">
                  {role === 'parent' && (
                    <button onClick={store.resetDemo} className="text-[11px] font-bold text-amber-700">
                      Resetar demo
                    </button>
                  )}
                  {auth.profile && (
                    <button
                      onClick={auth.signOut}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sair
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Bottom Navigation Bar */}
        <nav className="grid grid-cols-4 bg-white border-t border-slate-200 py-2 px-1 shrink-0">
          <button
            onClick={() => setTab('home')}
            className={`flex flex-col items-center gap-0.5 text-[10.5px] font-bold ${
              tab === 'home' ? 'bicci-nav-active' : 'text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" /> Início
          </button>

          {role === 'parent' ? (
            <button
              onClick={() => setTab('manage')}
              className={`flex flex-col items-center gap-0.5 text-[10.5px] font-bold ${
                tab === 'manage' ? 'bicci-nav-active' : 'text-slate-400'
              }`}
            >
              <Settings className="w-5 h-5" /> Gestão
            </button>
          ) : (
            <button
              onClick={() => setTab('savings')}
              className={`flex flex-col items-center gap-0.5 text-[10.5px] font-bold ${
                tab === 'savings' ? 'bicci-nav-active' : 'text-slate-400'
              }`}
            >
              <PiggyBank className="w-5 h-5" /> Cofrinho
            </button>
          )}

          <button
            onClick={() => setTab('alerts')}
            className={`relative flex flex-col items-center gap-0.5 text-[10.5px] font-bold ${
              tab === 'alerts' ? 'bicci-nav-active' : 'text-slate-400'
            }`}
          >
            <Bell className="w-5 h-5" /> Alertas
            {unreadAlerts.length > 0 && (
              <span className="absolute -top-0.5 right-5 bg-red-600 text-white text-[9px] font-extrabold rounded-full min-w-[15px] h-[15px] flex items-center justify-center px-1">
                {unreadAlerts.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setTab('account')}
            className={`flex flex-col items-center gap-0.5 text-[10.5px] font-bold ${
              tab === 'account' ? 'bicci-nav-active' : 'text-slate-400'
            }`}
          >
            <User className="w-5 h-5" /> Conta
          </button>
        </nav>
      </div>

      {/* Modal de Solicitação com Foto de Evidência (Filho) */}
      {pendingShortcut && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-4 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">Solicitar Bonificação</h3>
            <p className="text-xs text-slate-600">
              <strong>{pendingShortcut.title}</strong> (+{formatBRL(pendingShortcut.amount)} • +
              {pendingShortcut.pointsValue} pts)
            </p>

            {evidencePhotoUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-slate-200">
                <img src={evidencePhotoUrl} alt="Evidência" className="w-full max-h-44 object-cover" />
                <button
                  onClick={() => setEvidencePhotoUrl(undefined)}
                  className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-slate-900/75 text-white text-[10px] font-bold"
                >
                  Remover
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer">
                <Camera className="w-4 h-4" />
                {uploadingPhoto ? 'Enviando foto...' : 'Anexar foto de prova (opcional)'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploadingPhoto}
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploadingPhoto(true);
                    try {
                      const url = await uploadEvidencePhoto(file, auth.profile?.familyId);
                      setEvidencePhotoUrl(url);
                    } catch {
                      notify('Não foi possível processar a foto.');
                    } finally {
                      setUploadingPhoto(false);
                    }
                  }}
                />
              </label>
            )}

            <textarea
              placeholder="Recado para os pais (opcional)..."
              value={evidenceNote}
              onChange={(e) => setEvidenceNote(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs h-16 resize-none"
            />

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPendingShortcut(null)}
                className="px-3 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700"
              >
                Cancelar
              </button>
              <button
                disabled={uploadingPhoto}
                onClick={() => {
                  store.requestBonus(pendingShortcut, evidenceNote.trim() || undefined, evidencePhotoUrl);
                  setPendingShortcut(null);
                  notify('Solicitação enviada para os pais!');
                }}
                className="px-3 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white disabled:opacity-60"
              >
                Enviar pedido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Revisão dos Pais */}
      {reviewState && (
        <ReviewModal
          request={reviewState.req}
          mode={reviewState.mode}
          onClose={() => setReviewState(null)}
          onConfirmApprove={(extra, note) => {
            store.approveRequestTotal(activeChild.id, reviewState.req.id, extra, note);
            setReviewState(null);
            notify(extra > 0 ? `Aprovado com +${formatBRL(extra)} extra!` : 'Pedido aprovado!');
          }}
          onConfirmPartial={(val, reason) => {
            store.approveRequestPartial(activeChild.id, reviewState.req.id, val, reason);
            setReviewState(null);
            notify(`Aprovado parcial: ${formatBRL(val)}`);
          }}
          onConfirmReject={(reason) => {
            store.rejectRequest(activeChild.id, reviewState.req.id, reason);
            setReviewState(null);
            notify('Recusa enviada com motivo.');
          }}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xl z-50">
          {toast}
        </div>
      )}
    </div>
  );
}
