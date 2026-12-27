import { useMemo } from 'react';
import { BarChart3, CheckCircle2, Clock } from 'lucide-react';
import { formatPoints, formatShortDateBR } from '../lib/firebase';
import { roundPoints, type Challenge, type Submission } from '../types';

interface PerformanceViewProps {
  challenges: Challenge[];
  submissions: Submission[];
  onReviewChallenge: (challenge: Challenge) => void;
}

export function PerformanceView({
  challenges,
  submissions,
  onReviewChallenge,
}: PerformanceViewProps) {
  const challengeMap = useMemo(
    () => new Map(challenges.map((c) => [c.id, c])),
    [challenges]
  );

  const summary = useMemo(() => {
    const totalSubs = submissions.length;
    const totalPoints = roundPoints(submissions.reduce((a, s) => a + s.score, 0));
    const totalCorrect = submissions.reduce((a, s) => a + s.correctCount, 0);
    const totalQuestions = submissions.reduce((a, s) => a + s.totalQuestions, 0);
    const accuracy = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

    const byTheme = new Map<string, { correct: number; total: number }>();
    submissions.forEach((sub) => {
      const ch = challengeMap.get(sub.challengeId);
      if (!ch) return;
      ch.questions.forEach((q, idx) => {
        const entry = byTheme.get(q.theme) ?? { correct: 0, total: 0 };
        entry.total++;
        if (sub.answers[idx] === q.correctIndex) entry.correct++;
        byTheme.set(q.theme, entry);
      });
    });

    const themes = Array.from(byTheme.entries())
      .map(([theme, st]) => ({
        theme,
        correct: st.correct,
        total: st.total,
        pct: Math.round((st.correct / st.total) * 100),
      }))
      .sort((a, b) => b.pct - a.pct);

    return { totalSubs, totalPoints, totalCorrect, totalQuestions, accuracy, themes };
  }, [submissions, challengeMap]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12 space-y-8">
      <div className="border-b border-[#E2E6ED] pb-6">
        <p className="text-xs font-medium tracking-[0.14em] text-[#B87314] mb-1">
          ACOMPANHAMENTO PESSOAL
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0E1726]">
          Meu Desempenho
        </h1>
        <p className="text-sm text-[#5A6577] mt-1">
          Histórico de participação, evolução de acertos e revisão das suas respostas.
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Desafios concluídos</p>
          <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
            {summary.totalSubs}
          </p>
        </div>
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Pontos conquistados</p>
          <p className="font-display text-3xl font-bold text-[#B87314] tabular-nums mt-1">
            {formatPoints(summary.totalPoints)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Acertos / Perguntas</p>
          <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
            {summary.totalCorrect}/{summary.totalQuestions}
          </p>
        </div>
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Taxa de acerto</p>
          <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
            {summary.accuracy}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Accuracy by Theme */}
        <div className="lg:col-span-5 bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-[#0E1726] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#B87314]" />
            Desempenho por tema
          </h2>
          {summary.themes.length === 0 ? (
            <p className="text-sm text-[#5A6577]">
              Responda ao seu primeiro desafio para visualizar suas estatísticas por tema bíblico.
            </p>
          ) : (
            <div className="space-y-4">
              {summary.themes.map((t) => (
                <div key={t.theme} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#0E1726]">{t.theme}</span>
                    <span className="font-mono text-[#5A6577] tabular-nums">
                      {t.correct}/{t.total} ({t.pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-[#F4F5F7] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1D3557] rounded-full transition-all duration-300"
                      style={{ width: `${t.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submission History */}
        <div className="lg:col-span-7 bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          <div className="p-6 border-b border-[#E2E6ED]">
            <h2 className="font-display text-lg font-bold text-[#0E1726]">
              Histórico de participação
            </h2>
          </div>
          {submissions.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5A6577]">
              Nenhuma participação registrada ainda.
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E6ED]">
              {submissions.map((sub) => {
                const ch = challengeMap.get(sub.challengeId);
                return (
                  <li
                    key={sub.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="font-semibold text-[#0E1726] truncate">{sub.challengeTitle}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6577] tabular-nums">
                        <span>{formatShortDateBR(sub.submittedDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          {sub.correctCount}/{sub.totalQuestions} acertos
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {sub.durationSeconds}s
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono text-sm font-bold text-[#B87314] tabular-nums">
                        +{formatPoints(sub.score)} pts
                      </span>
                      {ch && (
                        <button
                          type="button"
                          onClick={() => onReviewChallenge(ch)}
                          className="px-3 py-1.5 rounded-lg border border-[#E2E6ED] text-xs font-medium text-[#0E1726] hover:bg-[#F4F5F7] transition-colors cursor-pointer"
                        >
                          Revisar
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
