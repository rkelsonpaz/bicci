import type { ChildAccount } from '../types/bicci';

interface Props {
  child: ChildAccount;
  customMessage?: string;
}

export function BicciAvatar({ child, customMessage }: Props) {
  const getAutoMessage = () => {
    const lastRejected = child.requests.find((r) => r.status === 'rejected');
    if (lastRejected) {
      return `Oi ${child.displayName}! Seu pedido "${lastRejected.title}" não foi aprovado desta vez (${lastRejected.parentReason}). Capricha e tenta de novo!`;
    }
    const lastPartial = child.requests.find((r) => r.status === 'partial');
    if (lastPartial) {
      return `Boa, ${child.displayName}! Você ganhou parcial em "${lastPartial.title}" (${lastPartial.parentReason}). Na próxima dá para fechar 100%!`;
    }
    const pendingCount = child.requests.filter((r) => r.status === 'pending').length;
    if (pendingCount > 0) {
      return `Você tem ${pendingCount} pedido(s) aguardando aprovação! Enquanto isso, você já tem ${child.pointsBalance} pontos para a Loja de Privilégios.`;
    }
    return `Olá ${child.displayName}! Eu sou o Bicci. Guardar no Cofrinho rende +${child.savingsInterestRate}% no fechamento do ciclo!`;
  };

  return (
    <div className="bg-white border border-amber-300 rounded-2xl p-3 flex items-center gap-3 shadow-sm">
      <div className="w-12 h-12 rounded-full bg-amber-100 border-2 border-amber-500 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 64 64" className="w-10 h-10" aria-label="Avatar Bicci">
          <circle cx="32" cy="36" r="18" fill="#fde68a" stroke="#92400e" strokeWidth="2.5" />
          <path d="M14 26 C18 12, 46 12, 50 26 Z" fill="#064e3b" stroke="#022c22" strokeWidth="2" />
          <circle cx="32" cy="14" r="4" fill="#fbbf24" />
          <circle cx="26" cy="34" r="2.5" fill="#0f172a" />
          <circle cx="38" cy="34" r="2.5" fill="#0f172a" />
          <path d="M25 42 Q32 48 39 42" fill="none" stroke="#92400e" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>
      <p className="text-xs leading-relaxed text-slate-700">
        <strong className="text-emerald-900">Bicci: </strong>
        {customMessage ?? getAutoMessage()}
      </p>
    </div>
  );
}
