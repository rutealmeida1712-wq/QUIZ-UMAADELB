import { useState, type FormEvent } from 'react';
import { Save, X } from 'lucide-react';
import { formatPoints, parseFriendlyError } from '../../lib/firebase';
import { adminUpdateLeaderboardScore } from '../../lib/firestoreService';
import { roundPoints, type UserGroup } from '../../types';

export interface ScoreEditorTarget {
  uid: string;
  displayName: string;
  username: string;
  group: UserGroup;
  photoURL?: string;
  totalPoints: number;
  totalCorrect: number;
  totalAnswered: number;
  daysParticipated: number;
  streak: number;
  hidden: boolean;
}

interface ScoreEditorCardProps {
  target: ScoreEditorTarget;
  onSaved: (message: string) => Promise<void>;
  onCancel: () => void;
}

export function ScoreEditorCard({ target, onSaved, onCancel }: ScoreEditorCardProps) {
  const [pointsText, setPointsText] = useState(() => String(target.totalPoints).replace('.', ','));
  const [totalCorrect, setTotalCorrect] = useState(String(target.totalCorrect));
  const [totalAnswered, setTotalAnswered] = useState(String(target.totalAnswered));
  const [daysParticipated, setDaysParticipated] = useState(String(target.daysParticipated));
  const [streak, setStreak] = useState(String(target.streak));
  const [hidden, setHidden] = useState(target.hidden);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsePointsInput = (raw: string): number => {
    const normalized = raw.trim().replace(',', '.');
    const val = Number(normalized);
    return Number.isFinite(val) ? val : NaN;
  };

  const adjustPoints = (delta: number) => {
    const current = parsePointsInput(pointsText);
    const base = Number.isFinite(current) ? current : 0;
    const next = roundPoints(Math.max(0, Math.min(1000000, base + delta)));
    setPointsText(String(next).replace('.', ','));
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedPoints = parsePointsInput(pointsText);
    if (!Number.isFinite(parsedPoints) || parsedPoints < 0 || parsedPoints > 1000000) {
      setError('Informe uma pontuação válida entre 0 e 1.000.000 (ex.: 8,50).');
      return;
    }

    const parsedCorrect = Math.max(0, Math.min(100000, parseInt(totalCorrect || '0', 10) || 0));
    const parsedAnswered = Math.max(0, Math.min(100000, parseInt(totalAnswered || '0', 10) || 0));
    const parsedDays = Math.max(0, Math.min(10000, parseInt(daysParticipated || '0', 10) || 0));
    const parsedStreak = Math.max(0, Math.min(10000, parseInt(streak || '0', 10) || 0));

    setSaving(true);
    try {
      const rounded = roundPoints(parsedPoints);
      await adminUpdateLeaderboardScore(
        {
          uid: target.uid,
          displayName: target.displayName,
          username: target.username,
          group: target.group,
          photoURL: target.photoURL,
          hidden: target.hidden,
        },
        {
          totalPoints: rounded,
          totalCorrect: parsedCorrect,
          totalAnswered: parsedAnswered,
          daysParticipated: parsedDays,
          streak: parsedStreak,
          hidden,
        }
      );
      await onSaved(
        `Pontuação de "${target.displayName}" atualizada para ${formatPoints(rounded)} pts.`
      );
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  const previewPoints = parsePointsInput(pointsText);
  const delta = Number.isFinite(previewPoints)
    ? roundPoints(previewPoints - target.totalPoints)
    : 0;

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border-2 border-[#B87314]/40 rounded-xl p-5 space-y-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B87314]">
            Editar pontuação
          </p>
          <h3 className="font-display text-lg font-bold text-[#0E1726]">
            {target.displayName}{' '}
            <span className="text-xs font-normal text-[#5A6577]">
              (@{target.username} · {target.group})
            </span>
          </h3>
          <p className="text-xs text-[#5A6577] tabular-nums mt-0.5">
            Pontuação atual: <strong className="text-[#0E1726]">{formatPoints(target.totalPoints)} pts</strong>
            {Number.isFinite(previewPoints) && delta !== 0 && (
              <span className={delta > 0 ? ' text-emerald-700 font-semibold' : ' text-red-700 font-semibold'}>
                {' '}({delta > 0 ? '+' : ''}
                {formatPoints(delta)})
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-lg text-[#5A6577] hover:bg-[#F4F5F7] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <label className="block text-xs font-semibold text-[#0E1726] mb-1">
            Pontos totais
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={pointsText}
            onChange={(e) => setPointsText(e.target.value)}
            placeholder="0,00"
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono font-bold text-[#B87314] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B87314]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0E1726] mb-1">Acertos</label>
          <input
            type="number"
            min={0}
            max={100000}
            value={totalCorrect}
            onChange={(e) => setTotalCorrect(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0E1726] mb-1">Respondidas</label>
          <input
            type="number"
            min={0}
            max={100000}
            value={totalAnswered}
            onChange={(e) => setTotalAnswered(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0E1726] mb-1">Dias</label>
          <input
            type="number"
            min={0}
            max={10000}
            value={daysParticipated}
            onChange={(e) => setDaysParticipated(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0E1726] mb-1">Sequência</label>
          <input
            type="number"
            min={0}
            max={10000}
            value={streak}
            onChange={(e) => setStreak(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-[#5A6577] font-medium">Ajuste rápido:</span>
        {[
          { label: '-1', delta: -1 },
          { label: '-0,5', delta: -0.5 },
          { label: '+0,5', delta: 0.5 },
          { label: '+1', delta: 1 },
          { label: '+5', delta: 5 },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => adjustPoints(item.delta)}
            className="px-2.5 py-1 rounded-md bg-[#F4F5F7] border border-[#E2E6ED] text-[#0E1726] font-mono tabular-nums hover:border-[#B87314] cursor-pointer"
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPointsText('0')}
          className="px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-700 font-medium hover:bg-red-100 cursor-pointer"
        >
          Zerar pontos
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-[#0E1726] cursor-pointer">
          <input
            type="checkbox"
            checked={hidden}
            onChange={(e) => setHidden(e.target.checked)}
            className="accent-[#B87314]"
          />
          Ocultar participante do ranking público
        </label>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-[#E2E6ED] text-sm text-[#5A6577] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#B87314] text-white text-sm font-semibold hover:bg-[#9A5E0D] cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar pontuação'}
          </button>
        </div>
      </div>
    </form>
  );
}
