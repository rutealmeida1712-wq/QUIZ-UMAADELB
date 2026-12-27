import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Megaphone,
  Pin,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  APP_TIMEZONE_LABEL,
  formatCountdownBR,
  formatDateTimeBR,
  formatPoints,
  formatShortDateBR,
} from '../lib/firebase';
import {
  ASSETS,
  type Announcement,
  type AppRoute,
  type Challenge,
  type LeaderboardEntry,
  type Submission,
} from '../types';

interface HomeViewProps {
  challenges: Challenge[];
  submissions: Submission[];
  leaderboard: LeaderboardEntry[];
  announcements: Announcement[];
  loading: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenChallenge: (challenge: Challenge) => void;
}

function getCountdownParts(targetIso: string, nowMs: number) {
  const diffMs = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    days: pad(days),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
    done: diffMs === 0,
  };
}

export function HomeView({
  challenges,
  submissions,
  leaderboard,
  announcements,
  loading,
  onNavigate,
  onOpenChallenge,
}: HomeViewProps) {
  const { profile, settings, isAdmin } = useAuth();
  const [now, setNow] = useState(() => Date.now());

  const hasActiveWindow = challenges.some((c) => {
    if (c.status !== 'published') return false;
    const start = new Date(c.releaseAt).getTime();
    const end = new Date(c.closeAt).getTime();
    return start > now || (now >= start && now <= end);
  });

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, hasActiveWindow ? 1000 : 15000);
    return () => window.clearInterval(interval);
  }, [hasActiveWindow]);

  const submittedIds = new Set(submissions.map((s) => s.challengeId));
  const openChallenges = challenges.filter(
    (c) =>
      c.status === 'published' &&
      new Date(c.releaseAt).getTime() <= now &&
      new Date(c.closeAt).getTime() >= now
  );
  const upcomingChallenges = challenges
    .filter((c) => c.status === 'published' && new Date(c.releaseAt).getTime() > now)
    .sort((a, b) => new Date(a.releaseAt).getTime() - new Date(b.releaseAt).getTime());
  const featured =
    openChallenges.find((c) => !submittedIds.has(c.id)) ||
    openChallenges[0] ||
    upcomingChallenges[0] ||
    challenges[0];
  const featuredState: 'open' | 'upcoming' | 'closed' | null = featured
    ? now < new Date(featured.releaseAt).getTime()
      ? 'upcoming'
      : now > new Date(featured.closeAt).getTime()
        ? 'closed'
        : 'open'
    : null;

  const myRankIndex = leaderboard.findIndex((e) => e.uid === profile?.uid);
  const myEntry = myRankIndex >= 0 ? leaderboard[myRankIndex] : null;
  const accuracy =
    myEntry && myEntry.totalAnswered > 0
      ? Math.round((myEntry.totalCorrect / myEntry.totalAnswered) * 100)
      : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12 space-y-8">
      {/* Greeting & Verse Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2E6ED] pb-6">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-[#B87314] mb-1">
            {settings.slogan}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0E1726]">
            A paz do Senhor, {profile?.displayName?.split(' ')[0] || 'jovem'}
          </h1>
          <p className="text-sm text-[#5A6577] mt-1">
            {profile?.group || 'Jovens'} · @{profile?.username || 'participante'}
            {isAdmin ? ' · Administrador' : ''}
          </p>
        </div>

        <blockquote className="max-w-md text-sm text-[#0E1726] leading-snug lg:text-right">
          <span className="italic text-[#5A6577]">&ldquo;{settings.verseText}&rdquo;</span>
          <footer className="text-xs font-semibold text-[#B87314] mt-1">
            {settings.verseRef}
          </footer>
        </blockquote>
      </div>

      {/* Blocked Notice */}
      {profile?.blocked && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900">
          Seu acesso aos desafios diários está temporariamente bloqueado pela liderança. Entre em
          contato com a administração da UMAADELB.
        </div>
      )}

      {/* Personal Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Posição no Ranking</p>
          <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
            {myRankIndex >= 0 ? `${myRankIndex + 1}º` : '—'}
          </p>
          <p className="text-xs text-[#5A6577] mt-1 tabular-nums">
            de {leaderboard.length} {leaderboard.length === 1 ? 'participante' : 'participantes'}
          </p>
        </div>
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Pontuação Total</p>
          <p className="font-display text-3xl font-bold text-[#B87314] tabular-nums mt-1">
            {formatPoints(myEntry?.totalPoints)}
          </p>
          <p className="text-xs text-[#5A6577] mt-1">pontos acumulados</p>
        </div>
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Total de Acertos</p>
          <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
            {myEntry?.totalCorrect ?? 0}
          </p>
          <p className="text-xs text-[#5A6577] mt-1 tabular-nums">{accuracy}% de aproveitamento</p>
        </div>
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A6577]">Participação</p>
          <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
            {myEntry?.daysParticipated ?? 0}
          </p>
          <p className="text-xs text-[#5A6577] mt-1">
            {(myEntry?.daysParticipated ?? 0) === 1 ? 'dia ativo' : 'dias ativos'}
          </p>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Featured Daily Challenge */}
        <div className="lg:col-span-7 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#0E1726]">Desafio em Destaque</h2>
            <button
              type="button"
              onClick={() => onNavigate('desafios')}
              className="text-sm font-medium text-[#B87314] hover:text-[#9A5E0D] inline-flex items-center gap-1 cursor-pointer"
            >
              Ver todos
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="bg-white border border-[#E2E6ED] rounded-xl h-80 animate-pulse" />
          ) : featured ? (
            <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
              <div className="relative h-48 sm:h-56 bg-[#0E1726]">
                <img
                  src={ASSETS.dailyBanner}
                  alt="Bíblia aberta para o desafio diário"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0E1726]/90 via-[#0E1726]/35 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <p className="text-xs text-[#D9952C] font-medium">
                    {featured.theme} · {featured.questionCount} perguntas · até {formatPoints(featured.questionCount)} pts
                  </p>
                  <h3 className="font-display text-2xl font-bold mt-1">{featured.title}</h3>
                </div>
              </div>
              {featuredState === 'upcoming' && (() => {
                const cd = getCountdownParts(featured.releaseAt, now);
                return (
                  <div className="bg-[#0E1726] text-white px-5 py-4 border-t border-white/10">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-semibold tracking-[0.12em] text-[#D9952C]">
                          ABERTURA DO QUESTIONÁRIO
                        </p>
                        <p className="text-xs text-slate-300 tabular-nums">
                          {formatDateTimeBR(featured.releaseAt)} · {APP_TIMEZONE_LABEL}
                        </p>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-center shrink-0">
                        {[
                          { value: cd.days, label: 'Dias' },
                          { value: cd.hours, label: 'Horas' },
                          { value: cd.minutes, label: 'Min' },
                          { value: cd.seconds, label: 'Seg' },
                        ].map((unit) => (
                          <div
                            key={unit.label}
                            className="bg-white/10 border border-white/15 rounded-lg px-2.5 py-1.5 min-w-[52px]"
                          >
                            <p className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums leading-none">
                              {unit.value}
                            </p>
                            <p className="text-[10px] text-slate-300 mt-1">{unit.label}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-sm text-[#5A6577] leading-relaxed">
                    {featured.description || 'Responda às perguntas dentro do prazo para somar pontos.'}
                  </p>
                  <div className="text-xs text-[#5A6577] space-y-1 tabular-nums">
                    <p className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#B87314] shrink-0" />
                      {featuredState === 'upcoming' ? (
                        <span>
                          <strong className="text-[#0E1726]">Libera em:</strong>{' '}
                          {formatDateTimeBR(featured.releaseAt)} (em{' '}
                          {formatCountdownBR(featured.releaseAt, now)})
                        </span>
                      ) : (
                        <span>
                          <strong className="text-[#0E1726]">Liberado em:</strong>{' '}
                          {formatDateTimeBR(featured.releaseAt)}
                        </span>
                      )}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <CalendarClock
                        className={`w-3.5 h-3.5 shrink-0 ${
                          featuredState === 'closed' && !submittedIds.has(featured.id)
                            ? 'text-red-700'
                            : 'text-[#B87314]'
                        }`}
                      />
                      {featuredState === 'closed' ? (
                        <span>
                          {submittedIds.has(featured.id)
                            ? `Encerrado em ${formatDateTimeBR(featured.closeAt)}`
                            : 'Bloqueado: prazo de 24h encerrado. Aguarde o próximo dia.'}
                        </span>
                      ) : featuredState === 'upcoming' ? (
                        <span>
                          <strong className="text-[#0E1726]">Bloqueia em:</strong>{' '}
                          {formatDateTimeBR(featured.closeAt)} (prazo de 24h)
                        </span>
                      ) : (
                        <span>
                          <strong className="text-[#0E1726]">Bloqueia em:</strong>{' '}
                          {formatCountdownBR(featured.closeAt, now)} (até{' '}
                          {formatDateTimeBR(featured.closeAt)})
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                {submittedIds.has(featured.id) ? (
                  <button
                    type="button"
                    onClick={() => onOpenChallenge(featured)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F4F5F7] text-[#0E1726] border border-[#E2E6ED] text-sm font-medium hover:bg-[#E9ECEF] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    Ver resultado
                  </button>
                ) : featuredState === 'upcoming' ? (
                  <button
                    type="button"
                    onClick={() => onOpenChallenge(featured)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-amber-50 text-[#9A5E0D] border border-amber-300 text-sm font-semibold hover:bg-amber-100 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    Ver horário
                  </button>
                ) : featuredState === 'closed' ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-red-50 text-red-800 border border-red-200 text-sm font-medium shrink-0 whitespace-nowrap cursor-not-allowed"
                  >
                    Bloqueado
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenChallenge(featured)}
                    disabled={profile?.blocked}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <BookOpen className="w-4 h-4" />
                    Responder agora
                  </button>
                )}
              </div>
              {upcomingChallenges[0] && featured.id !== upcomingChallenges[0].id && (() => {
                const cdNext = getCountdownParts(upcomingChallenges[0].releaseAt, now);
                return (
                  <div className="px-6 py-4 bg-[#0E1726] text-white border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] font-semibold tracking-[0.1em] text-[#D9952C]">
                        ABERTURA DO PRÓXIMO QUESTIONÁRIO
                      </p>
                      <p className="text-xs text-slate-200 tabular-nums">
                        <strong>{upcomingChallenges[0].title}</strong> ({upcomingChallenges[0].questionCount}{' '}
                        perguntas) · {formatDateTimeBR(upcomingChallenges[0].releaseAt)} ({APP_TIMEZONE_LABEL})
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm sm:text-base font-bold text-white bg-white/10 border border-white/15 rounded-lg px-3 py-1.5 tabular-nums">
                        {cdNext.days}d {cdNext.hours}h {cdNext.minutes}m {cdNext.seconds}s
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenChallenge(upcomingChallenges[0])}
                        className="text-xs font-semibold text-[#D9952C] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Ver contagem →
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="bg-white border border-[#E2E6ED] rounded-xl p-10 text-center">
              <BookOpen className="w-8 h-8 text-[#5A6577] mx-auto mb-3" />
              <h3 className="font-display text-lg font-bold text-[#0E1726]">
                Nenhum desafio publicado ainda
              </h3>
              <p className="text-sm text-[#5A6577] mt-1 max-w-sm mx-auto">
                A liderança liberará novos desafios diários em breve.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="mt-5 px-5 py-2.5 rounded-lg bg-[#B87314] text-white text-sm font-medium hover:bg-[#9A5E0D] transition-colors cursor-pointer"
                >
                  Abrir Painel Administrativo
                </button>
              )}
            </div>
          )}

          {/* Announcements */}
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#0E1726] flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#B87314]" />
              Avisos e Comunicados
            </h2>
            {announcements.length === 0 ? (
              <div className="bg-white border border-[#E2E6ED] rounded-xl p-6 text-sm text-[#5A6577]">
                Nenhum comunicado publicado no momento.
              </div>
            ) : (
              <div className="bg-white border border-[#E2E6ED] rounded-xl divide-y divide-[#E2E6ED]">
                {announcements.slice(0, 4).map((av) => (
                  <article key={av.id} className="p-5">
                    <div className="flex items-center gap-2 text-xs text-[#5A6577] mb-1.5">
                      {av.pinned && (
                        <span className="inline-flex items-center gap-1 text-[#B87314] font-semibold">
                          <Pin className="w-3 h-3" /> Fixado
                        </span>
                      )}
                      {av.pinned && <span aria-hidden="true">·</span>}
                      <span>{av.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{av.authorName}</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#0E1726] mb-1">
                      {av.title}
                    </h3>
                    <p className="text-sm text-[#5A6577] leading-relaxed">{av.body}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column — Top 5 Ranking Snapshot */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#0E1726] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#B87314]" />
              Líderes do Ranking
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('ranking')}
              className="text-sm font-medium text-[#B87314] hover:text-[#9A5E0D] inline-flex items-center gap-1 cursor-pointer"
            >
              Classificação
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
            {leaderboard.length === 0 ? (
              <div className="p-6 text-sm text-[#5A6577] text-center">
                O ranking será atualizado assim que os participantes enviarem respostas.
              </div>
            ) : (
              <ul className="divide-y divide-[#E2E6ED]">
                {leaderboard.slice(0, 6).map((entry, idx) => {
                  const isMe = entry.uid === profile?.uid;
                  return (
                    <li
                      key={entry.uid}
                      className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                        isMe ? 'bg-amber-50/60' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums w-6 text-center shrink-0 ${
                            idx === 0
                              ? 'text-[#B87314]'
                              : idx === 1
                                ? 'text-[#1D3557]'
                                : 'text-[#5A6577]'
                          }`}
                        >
                          {idx + 1}º
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0E1726] truncate">
                            {entry.displayName} {isMe ? '(Você)' : ''}
                          </p>
                          <p className="text-xs text-[#5A6577] truncate">
                            {entry.group} · {entry.totalCorrect} acertos · {entry.daysParticipated}d
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#0E1726] tabular-nums shrink-0">
                        {formatPoints(entry.totalPoints)} pts
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Recent Personal Activity */}
          <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-[#0E1726]">
                Suas últimas participações
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('desempenho')}
                className="text-xs font-medium text-[#B87314] hover:underline cursor-pointer"
              >
                Histórico
              </button>
            </div>
            {submissions.length === 0 ? (
              <p className="text-xs text-[#5A6577]">
                Você ainda não respondeu a nenhum desafio.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E6ED]">
                {submissions.slice(0, 3).map((sub) => (
                  <li key={sub.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0E1726] truncate">{sub.challengeTitle}</p>
                      <p className="text-xs text-[#5A6577] tabular-nums">
                        {formatShortDateBR(sub.submittedDate)} · {sub.correctCount}/{sub.totalQuestions}{' '}
                        acertos
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#B87314] tabular-nums shrink-0">
                      +{formatPoints(sub.score)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
