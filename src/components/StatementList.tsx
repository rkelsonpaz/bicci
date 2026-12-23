import { useState } from 'react';
import { RotateCcw, MessageSquare } from 'lucide-react';
import type { Transaction, UserRole } from '../types/bicci';
import { formatBRL, formatDateTimeBR } from '../engine/financeEngine';

interface Props {
  transactions: Transaction[];
  role: UserRole;
  onReverse: (txId: string) => void;
  onExplain: (txId: string, text: string) => void;
}

export function StatementList({ transactions, role, onReverse, onExplain }: Props) {
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const [text, setText] = useState('');

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
      <div className="flex justify-between items-center mb-2.5">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Extrato</span>
        <span className="text-[11px] font-semibold text-slate-400">{transactions.length} movimentações</span>
      </div>

      {transactions.length === 0 ? (
        <p className="text-xs text-slate-400 text-center py-4">Nenhuma movimentação neste ciclo.</p>
      ) : (
        <div className="space-y-2">
          {transactions.map((t) => {
            const isPointsOnly = t.type === 'points_redeem' || t.type === 'points_earn';
            return (
              <div
                key={t.id}
                className={`p-2.5 rounded-xl border ${
                  t.isReversed ? 'bg-slate-100 border-slate-200 opacity-65' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {t.title} {t.isReversed && <span className="text-[10px] text-slate-500">(Estornado)</span>}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {t.createdBy} • {formatDateTimeBR(t.createdAt)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {!isPointsOnly && (
                      <div className={`text-xs font-extrabold ${t.amount >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {t.amount >= 0 ? '+' : ''}
                        {formatBRL(t.amount)}
                      </div>
                    )}
                    {t.pointsDelta !== 0 && (
                      <div className={`text-[10.5px] font-bold ${t.pointsDelta > 0 ? 'text-amber-600' : 'text-purple-600'}`}>
                        {t.pointsDelta > 0 ? '+' : ''}
                        {t.pointsDelta} pts
                      </div>
                    )}
                  </div>
                </div>

                {t.childExplanation && (
                  <div className="mt-1.5 text-[11px] bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-600">
                    💬 <strong>Explicação:</strong> {t.childExplanation}
                  </div>
                )}

                <div className="mt-1.5 flex justify-end gap-2">
                  {role === 'parent' && !t.isReversed && t.type !== 'reversal' && (
                    <button
                      onClick={() => onReverse(t.id)}
                      className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-500 hover:text-red-600"
                    >
                      <RotateCcw className="w-3 h-3" /> Estornar
                    </button>
                  )}
                  {role === 'child' && t.type === 'penalty' && !t.childExplanation && (
                    <button
                      onClick={() => setExplainingId(t.id)}
                      className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700"
                    >
                      <MessageSquare className="w-3 h-3" /> Explicar / Conversar
                    </button>
                  )}
                </div>

                {explainingId === t.id && (
                  <div className="mt-2 flex gap-1.5">
                    <input
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Escreva sua explicação com respeito..."
                      className="flex-1 text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white"
                    />
                    <button
                      onClick={() => {
                        if (text.trim()) {
                          onExplain(t.id, text.trim());
                          setText('');
                          setExplainingId(null);
                        }
                      }}
                      className="px-2.5 py-1 text-xs font-bold bg-emerald-700 text-white rounded-lg"
                    >
                      Enviar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
