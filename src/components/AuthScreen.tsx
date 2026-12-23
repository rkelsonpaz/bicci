import { useState } from 'react';
import { KeyRound, ShieldCheck, Sparkles, UserPlus, Users } from 'lucide-react';
import type { UserRole } from '../types/bicci';

type AuthMode = 'login' | 'create_family' | 'join_family';

interface AuthScreenProps {
  error: string | null;
  onClearError: () => void;
  onSignIn: (identifier: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  onRegisterFamily: (params: {
    familyName: string;
    displayName: string;
    identifier: string;
    password: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  onJoinFamily: (params: {
    inviteCode: string;
    role: UserRole;
    displayName: string;
    identifier: string;
    password: string;
  }) => Promise<{ ok: boolean; message?: string }>;
}

export function AuthScreen({
  error,
  onClearError,
  onSignIn,
  onRegisterFamily,
  onJoinFamily,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [joinRole, setJoinRole] = useState<UserRole>('child');

  const switchMode = (next: AuthMode) => {
    setMode(next);
    onClearError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await onSignIn(identifier, password);
      } else if (mode === 'create_family') {
        await onRegisterFamily({ familyName, displayName, identifier, password });
      } else {
        await onJoinFamily({ inviteCode, role: joinRole, displayName, identifier, password });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-theme="florenca"
      className="min-h-screen flex flex-col items-center justify-center py-6 px-4"
    >
      <div className="w-full max-w-[400px] bicci-phone-bg rounded-[32px] border-[6px] border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Cabeçalho Bicci */}
        <div className="bicci-hero text-white px-6 pt-8 pb-6 text-center">
          <div className="w-14 h-14 rounded-2xl bicci-logo mx-auto flex items-center justify-center text-2xl font-black mb-3 shadow-lg">
            B
          </div>
          <h1 className="text-2xl font-black tracking-tight">Bicci</h1>
          <p className="text-xs text-white/80 mt-1">
            Mesada familiar e educação financeira em tempo real
          </p>
        </div>

        {/* Seletor de fluxo */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 gap-1 bg-slate-200/80 p-1 rounded-xl text-[11px] font-bold">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 rounded-lg flex items-center justify-center gap-1 transition ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Entrar
            </button>
            <button
              type="button"
              onClick={() => switchMode('create_family')}
              className={`py-2 rounded-lg flex items-center justify-center gap-1 transition ${
                mode === 'create_family' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Criar Família
            </button>
            <button
              type="button"
              onClick={() => switchMode('join_family')}
              className={`py-2 rounded-lg flex items-center justify-center gap-1 transition ${
                mode === 'join_family' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Com Código
            </button>
          </div>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          {mode === 'login' && (
            <div className="text-xs text-slate-500 bg-slate-100 rounded-xl p-3 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                O app abre automaticamente o <strong>Módulo Pais</strong> ou{' '}
                <strong>Módulo Filho</strong> conforme a conta logada.
              </span>
            </div>
          )}

          {mode === 'create_family' && (
            <>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Nome da Família</label>
                <input
                  required
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="Ex: Família Paz"
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Seu nome (Pai / Mãe)</label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ex: Kelson"
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            </>
          )}

          {mode === 'join_family' && (
            <>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Código da Família</label>
                <input
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="Ex: BICCI-7X9K"
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono uppercase tracking-wider"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Quem vai usar esta conta?</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setJoinRole('child')}
                    className={`py-2 rounded-xl text-xs font-bold border ${
                      joinRole === 'child'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    👦 Filho(a)
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinRole('parent')}
                    className={`py-2 rounded-xl text-xs font-bold border ${
                      joinRole === 'parent'
                        ? 'bg-amber-50 border-amber-500 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    👨‍👩‍👧‍👦 Pai / Mãe
                  </button>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Seu nome</label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={joinRole === 'child' ? 'Ex: Lucas' : 'Ex: Flávia'}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="text-[11px] font-bold text-slate-600">
              E-mail ou nome de usuário
            </label>
            <input
              required
              autoCapitalize="none"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={mode === 'join_family' && joinRole === 'child' ? 'Ex: lucas ou lucas@email.com' : 'Ex: kelson@email.com'}
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600">Senha (mín. 6 caracteres)</label>
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bicci-accent-btn font-extrabold text-sm shadow-md disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            {busy
              ? 'Conectando...'
              : mode === 'login'
                ? 'Entrar no Bicci'
                : mode === 'create_family'
                  ? 'Criar minha Família'
                  : 'Entrar na Família'}
          </button>
        </form>
      </div>
    </div>
  );
}
