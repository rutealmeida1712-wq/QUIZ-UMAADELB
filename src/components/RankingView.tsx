import { useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatPoints } from '../lib/firebase';
import { ASSETS, type LeaderboardEntry, type UserGroup } from '../types';

interface RankingViewProps {
  leaderboard: LeaderboardEntry[];
  loading: boolean;
}

type SortKey = 'pontos' | 'acertos' | 'participacao';
type GroupFilter = 'Todos' | UserGroup;

export function RankingView({ leaderboard, loading }: RankingViewProps) {
  const { profile } = useAuth();
  const [sortBy, setSortBy] = useState<SortKey>('pontos');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('Todos');

  const ranked = useMemo(() => {
    const filtered =
      groupFilter === 'Todos'
        ? leaderboard
        : leaderboard.filter((e) => e.group === groupFilter);

    return [...filtered].sort((a, b) => {
      if (sortBy === 'acertos') {
        return b.totalCorrect - a.totalCorrect || b.totalPoints - a.totalPoints;
      }
      if (sortBy === 'participacao') {
        return b.daysParticipated - a.daysParticipated || b.totalPoints - a.totalPoints;
      }
      return b.totalPoints - a.totalPoints || b.totalCorrect - a.totalCorrect;
    });
  }, [leaderboard, sortBy, groupFilter]);

  const myPos = ranked.findIndex((e) => e.uid === profile?.uid);
  const top3 = ranked.slice(0, 3);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12 space-y-6">
      {/* Header Banner */}
      <div className="relative rounded-xl overflow-hidden bg-[#0E1726] text-white min-h-[168px] flex items-end">
        <img
          src={ASSETS.rankingBanner}
          alt="Auditório iluminado simbolizando união da UMAADELB"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E1726]/95 via-[#0E1726]/55 to-transparent" />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-[0.14em] text-[#D9952C] mb-1">
              CLASSIFICAÇÃO GERAL
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">Ranking UMAADELB</h1>
            <p className="text-sm text-slate-300 mt-1">
              Atualizado automaticamente a cada desafio concluído.
            </p>
          </div>
          {myPos >= 0 && (
            <div className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-lg px-4 py-2.5 text-right shrink-0">
              <p className="text-[11px] text-slate-200">Sua posição atual</p>
              <p className="font-display text-2xl font-bold text-[#D9952C] tabular-nums">
                {myPos + 1}º lugar
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Filters & Sort */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg overflow-x-auto max-w-full">
          {(['Todos', 'Jovens', 'Adolescentes', 'Liderança'] as GroupFilter[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroupFilter(g)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                groupFilter === g
                  ? 'bg-white text-[#0E1726] shadow-sm'
                  : 'text-[#5A6577] hover:text-[#0E1726]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg overflow-x-auto max-w-full">
          {(
            [
              { id: 'pontos', label: 'Pontos' },
              { id: 'acertos', label: 'Acertos' },
              { id: 'participacao', label: 'Participação' },
            ] as { id: SortKey; label: string }[]
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSortBy(s.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                sortBy === s.id
                  ? 'bg-[#0E1726] text-white'
                  : 'text-[#5A6577] hover:text-[#0E1726]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {top3.map((entry, idx) => {
            const isFirst = idx === 0;
            const accuracy =
              entry.totalAnswered > 0
                ? Math.round((entry.totalCorrect / entry.totalAnswered) * 100)
                : 0;
            return (
              <div
                key={entry.uid}
                className={`rounded-xl p-5 border flex flex-col justify-between gap-4 ${
                  isFirst
                    ? 'bg-[#0E1726] text-white border-[#0E1726]'
                    : 'bg-white text-[#0E1726] border-[#E2E6ED]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      isFirst ? 'text-[#D9952C]' : 'text-[#5A6577]'
                    }`}
                  >
                    {idx + 1}º LUGAR
                  </span>
                  <Award
                    className={`w-5 h-5 ${
                      isFirst ? 'text-[#D9952C]' : idx === 1 ? 'text-[#1D3557]' : 'text-[#B87314]'
                    }`}
                  />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold truncate">{entry.displayName}</h2>
                  <p className={`text-xs mt-0.5 ${isFirst ? 'text-slate-300' : 'text-[#5A6577]'}`}>
                    {entry.group} · @{entry.username}
                  </p>
                </div>
                <div
                  className={`flex items-center justify-between pt-3 border-t text-xs tabular-nums ${
                    isFirst ? 'border-white/15 text-slate-200' : 'border-[#E2E6ED] text-[#5A6577]'
                  }`}
                >
                  <span>
                    {entry.totalCorrect} acertos ({accuracy}%) · {entry.daysParticipated}d
                  </span>
                  <span
                    className={`font-mono text-sm font-bold ${
                      isFirst ? 'text-[#D9952C]' : 'text-[#0E1726]'
                    }`}
                  >
                    {formatPoints(entry.totalPoints)} pts
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Table */}
      <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#5A6577]">Carregando classificação...</div>
        ) : ranked.length === 0 ? (
          <div className="p-12 text-center">
            <Award className="w-8 h-8 text-[#5A6577] mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold text-[#0E1726]">
              Nenhum participante encontrado neste filtro
            </h2>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F8F9FA] border-b border-[#E2E6ED] text-xs font-semibold text-[#5A6577]">
                <tr>
                  <th className="py-3 px-4 text-left w-16">Pos.</th>
                  <th className="py-3 px-4 text-left">Participante</th>
                  <th className="py-3 px-4 text-left hidden sm:table-cell">Grupo</th>
                  <th className="py-3 px-4 text-right">Acertos</th>
                  <th className="py-3 px-4 text-right hidden md:table-cell">Aproveit.</th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">Dias</th>
                  <th className="py-3 px-4 text-right">Pontos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6ED]">
                {ranked.map((entry, idx) => {
                  const isMe = entry.uid === profile?.uid;
                  const accuracy =
                    entry.totalAnswered > 0
                      ? Math.round((entry.totalCorrect / entry.totalAnswered) * 100)
                      : 0;
                  return (
                    <tr
                      key={entry.uid}
                      className={isMe ? 'bg-amber-50/60' : 'hover:bg-[#F9FAFB] transition-colors'}
                    >
                      <td className="py-3 px-4 font-mono font-semibold tabular-nums text-[#0E1726]">
                        {idx + 1}º
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0E1726]">
                          {entry.displayName} {isMe ? '(Você)' : ''}
                        </p>
                        <p className="text-xs text-[#5A6577]">@{entry.username}</p>
                      </td>
                      <td className="py-3 px-4 text-[#5A6577] hidden sm:table-cell">
                        {entry.group}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0E1726]">
                        {entry.totalCorrect}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5A6577] hidden md:table-cell">
                        {accuracy}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5A6577] hidden sm:table-cell">
                        {entry.daysParticipated}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#B87314]">
                        {formatPoints(entry.totalPoints)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
