import { useState } from 'react';
import type { BonusRequest } from '../types/bicci';
import { calculatePartialAmount, formatBRL } from '../engine/financeEngine';

interface Props {
  request: BonusRequest;
  mode: 'approve' | 'partial' | 'reject';
  onClose: () => void;
  onConfirmApprove: (extraBonus: number, note: string) => void;
  onConfirmPartial: (amount: number, reason: string) => void;
  onConfirmReject: (reason: string) => void;
}

export function ReviewModal({
  request,
  mode,
  onClose,
  onConfirmApprove,
  onConfirmPartial,
  onConfirmReject,
}: Props) {
  const [extraBonus, setExtraBonus] = useState('0');
  const [partialFactor, setPartialFactor] = useState<0.75 | 0.5 | 0.25 | 'manual'>(0.5);
  const [manualValue, setManualValue] = useState(String(calculatePartialAmount(request.requestedAmount, 0.5)));
  const [reason, setReason] = useState('');

  const computedPartial = calculatePartialAmount(request.requestedAmount, partialFactor, Number(manualValue));

  const handleFactorClick = (f: 0.75 | 0.5 | 0.25 | 'manual') => {
    setPartialFactor(f);
    if (f !== 'manual') {
      setManualValue(String(calculatePartialAmount(request.requestedAmount, f)));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-4 shadow-2xl space-y-3">
        {request.evidencePhotoUrl && (
          <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
            <img
              src={request.evidencePhotoUrl}
              alt={`Evidência: ${request.title}`}
              className="w-full max-h-48 object-cover"
            />
          </div>
        )}

        {mode === 'approve' && (
          <>
            <h3 className="text-base font-bold text-slate-900">Aprovar Bonificação</h3>
            <p className="text-xs text-slate-600">
              Pedido: <strong>{request.title}</strong> ({formatBRL(request.requestedAmount)} + {request.pointsValue} pts)
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Adicionar bônus extra (opcional, R$):
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={extraBonus}
                onChange={(e) => setExtraBonus(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold"
              />
            </div>
            <textarea
              placeholder="Mensagem de incentivo (opcional)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs h-16 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="px-3 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700">
                Cancelar
              </button>
              <button
                onClick={() => onConfirmApprove(Number(extraBonus) || 0, reason)}
                className="px-3 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white"
              >
                Aprovar {formatBRL(request.requestedAmount + (Number(extraBonus) || 0))}
              </button>
            </div>
          </>
        )}

        {mode === 'partial' && (
          <>
            <h3 className="text-base font-bold text-slate-900">Aprovar Parcial</h3>
            <p className="text-xs text-slate-600">
              Original: <strong>{request.title}</strong> ({formatBRL(request.requestedAmount)})
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {([0.75, 0.5, 0.25, 'manual'] as const).map((f) => (
                <button
                  key={String(f)}
                  onClick={() => handleFactorClick(f)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    partialFactor === f
                      ? 'bg-amber-500 text-white border-amber-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {f === 'manual' ? 'Manual' : `${Math.round(f * 100)}%`}
                </button>
              ))}
            </div>
            {partialFactor === 'manual' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Valor manual (R$):</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={manualValue}
                  onChange={(e) => setManualValue(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold"
                />
              </div>
            )}
            <textarea
              placeholder="Explique o motivo do ajuste para a criança..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs h-16 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="px-3 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700">
                Cancelar
              </button>
              <button
                onClick={() => onConfirmPartial(computedPartial, reason)}
                className="px-3 py-2 text-xs font-bold rounded-xl bg-amber-600 text-white"
              >
                Aprovar {formatBRL(computedPartial)}
              </button>
            </div>
          </>
        )}

        {mode === 'reject' && (
          <>
            <h3 className="text-base font-bold text-slate-900">Motivo da Recusa</h3>
            <p className="text-xs text-slate-600">Essa explicação será enviada para a criança:</p>
            <textarea
              placeholder="Ex.: Faltou guardar os livros na escrivaninha."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs h-20 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="px-3 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700">
                Cancelar
              </button>
              <button
                onClick={() => onConfirmReject(reason)}
                className="px-3 py-2 text-xs font-bold rounded-xl bg-red-600 text-white"
              >
                Enviar recusa
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
