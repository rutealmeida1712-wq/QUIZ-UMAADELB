import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  Send,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  APP_TIMEZONE_LABEL,
  formatCountdownBR,
  formatDateTimeBR,
  formatPoints,
  formatSeconds,
  parseFriendlyError,
} from '../lib/firebase';
import { submitChallengeAnswers } from '../lib/firestoreService';
import {
  calculateQuestionScore,
  QUESTION_TIME_SECONDS,
  type Challenge,
  type Submission,
} from '../types';

interface ChallengesViewProps {
  challenges: Challenge[];
  submissions: Submission[];
  selectedChallenge: Challenge | null;
  onSelectChallenge: (c: Challenge | null) => void;
  onSubmissionComplete: () => Promise<void>;
}

type FilterTab = 'todos' | 'abertos' | 'respondidos' | 'agendados' | 'encerrados';

function getWindowState(c: Challenge, nowMs: number): 'open' | 'upcoming' | 'closed' {
  const start = new Date(c.releaseAt).getTime();
  const end = new Date(c.closeAt).getTime();
  if (nowMs < start) return 'upcoming';
  if (nowMs > end) return 'closed';
  return 'open';
}

function canRevealAnswers(c: Challenge, nowMs: number): boolean {
  if (c.showCorrectAnswers === 'immediate') return true;
  if (c.showCorrectAnswers === 'after_close') {
    return nowMs > new Date(c.closeAt).getTime();
  }
  return false;
}

interface SavedQuizProgress {
  currentIdx: number;
  answers: Record<number, number>;
  answerTimes?: Record<number, number>;
  questionStartedAt: number;
  totalStartedAt: number;
}

function getQuizStorageKey(challengeId: string, uid: string): string {
  return `umaadelb_quiz_${challengeId}_${uid}`;
}

function readQuizProgress(challengeId: string, uid: string): SavedQuizProgress | null {
  try {
    const raw = window.localStorage.getItem(getQuizStorageKey(challengeId, uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedQuizProgress;
    if (
      typeof parsed.currentIdx === 'number' &&
      parsed.answers &&
      typeof parsed.questionStartedAt === 'number' &&
      typeof parsed.totalStartedAt === 'number'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeQuizProgress(challengeId: string, uid: string, progress: SavedQuizProgress): void {
  try {
    window.localStorage.setItem(getQuizStorageKey(challengeId, uid), JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

function clearQuizProgress(challengeId: string, uid: string): void {
  try {
    window.localStorage.removeItem(getQuizStorageKey(challengeId, uid));
  } catch {
    // Ignore storage errors
  }
}

export function ChallengesView({
  challenges,
  submissions,
  selectedChallenge,
  onSelectChallenge,
  onSubmissionComplete,
}: ChallengesViewProps) {
  const { profile, isAdmin } = useAuth();
  const [filter, setFilter] = useState<FilterTab>('todos');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [answerTimes, setAnswerTimes] = useState<Record<number, number>>({});
  const [questionStartedAt, setQuestionStartedAt] = useState<number>(() => Date.now());
  const [totalStartedAt, setTotalStartedAt] = useState<number>(() => Date.now());
  const [timeLeft, setTimeLeft] = useState<number>(QUESTION_TIME_SECONDS);
  const [timedOutNotice, setTimedOutNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [localSubmission, setLocalSubmission] = useState<Submission | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const timeoutAdvanceRef = useRef<number | null>(null);
  const autoSubmittedRef = useRef(false);
  const wasWaitingOpenRef = useRef(false);

  const hasActiveWindow = challenges.some((c) => {
    const start = new Date(c.releaseAt).getTime();
    const end = new Date(c.closeAt).getTime();
    return start > nowMs || (nowMs >= start && nowMs <= end);
  });

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, hasActiveWindow ? 1000 : 15000);
    return () => window.clearInterval(interval);
  }, [hasActiveWindow]);

  const nextUpcomingChallenge =
    challenges
      .filter((c) => new Date(c.releaseAt).getTime() > nowMs)
      .sort((a, b) => new Date(a.releaseAt).getTime() - new Date(b.releaseAt).getTime())[0] ||
    null;

  const submissionMap = new Map(submissions.map((s) => [s.challengeId, s]));

  const activeSubmission = selectedChallenge
    ? localSubmission?.challengeId === selectedChallenge.id
      ? localSubmission
      : submissionMap.get(selectedChallenge.id) || null
    : null;

  const clearPendingAdvance = () => {
    if (timeoutAdvanceRef.current !== null) {
      window.clearTimeout(timeoutAdvanceRef.current);
      timeoutAdvanceRef.current = null;
    }
  };

  // Initialize or restore anti-refresh quiz progress when opening a challenge
  useEffect(() => {
    clearPendingAdvance();
    autoSubmittedRef.current = false;
    setSubmitError(null);
    setLocalSubmission(null);
    setTimedOutNotice(false);

    if (!selectedChallenge || !profile) {
      setCurrentIdx(0);
      setAnswers({});
      setAnswerTimes({});
      setTimeLeft(QUESTION_TIME_SECONDS);
      return;
    }

    if (submissionMap.has(selectedChallenge.id)) {
      return;
    }

    const saved = readQuizProgress(selectedChallenge.id, profile.uid);
    const now = Date.now();
    if (saved) {
      const clampedIdx = Math.min(
        Math.max(0, saved.currentIdx),
        Math.max(0, selectedChallenge.questions.length - 1)
      );
      setCurrentIdx(clampedIdx);
      setAnswers(saved.answers);
      setAnswerTimes(saved.answerTimes || {});
      setQuestionStartedAt(saved.questionStartedAt);
      setTotalStartedAt(saved.totalStartedAt);
      const remaining = Math.max(
        0,
        QUESTION_TIME_SECONDS - Math.floor((now - saved.questionStartedAt) / 1000)
      );
      setTimeLeft(remaining);
    } else {
      const initial: SavedQuizProgress = {
        currentIdx: 0,
        answers: {},
        answerTimes: {},
        questionStartedAt: now,
        totalStartedAt: now,
      };
      setCurrentIdx(0);
      setAnswers({});
      setAnswerTimes({});
      setQuestionStartedAt(now);
      setTotalStartedAt(now);
      setTimeLeft(QUESTION_TIME_SECONDS);
      if (getWindowState(selectedChallenge, now) === 'open') {
        wasWaitingOpenRef.current = false;
        writeQuizProgress(selectedChallenge.id, profile.uid, initial);
      } else if (getWindowState(selectedChallenge, now) === 'upcoming') {
        wasWaitingOpenRef.current = true;
      }
    }
    return () => clearPendingAdvance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChallenge?.id, profile?.uid]);

  // If a participant stays on the waiting screen until releaseAt hits, start Question 1 timer fresh
  useEffect(() => {
    if (!selectedChallenge || !profile || activeSubmission) return;
    if (!wasWaitingOpenRef.current) return;
    if (getWindowState(selectedChallenge, nowMs) === 'open') {
      wasWaitingOpenRef.current = false;
      const startNow = Date.now();
      setCurrentIdx(0);
      setAnswers({});
      setAnswerTimes({});
      setQuestionStartedAt(startNow);
      setTotalStartedAt(startNow);
      setTimeLeft(QUESTION_TIME_SECONDS);
      writeQuizProgress(selectedChallenge.id, profile.uid, {
        currentIdx: 0,
        answers: {},
        answerTimes: {},
        questionStartedAt: startNow,
        totalStartedAt: startNow,
      });
    }
  }, [nowMs, selectedChallenge, profile, activeSubmission]);

  const finishQuizWithAnswers = useCallback(
    async (
      finalAnswersMap: Record<number, number>,
      finalTimesMap: Record<number, number>
    ) => {
      if (!profile || !selectedChallenge || submitting || autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      try {
        const answerList = selectedChallenge.questions.map((_, i) =>
          finalAnswersMap[i] !== undefined ? finalAnswersMap[i] : -1
        );
        const timesList = selectedChallenge.questions.map((_, i) =>
          finalTimesMap[i] !== undefined ? finalTimesMap[i] : QUESTION_TIME_SECONDS
        );
        const totalDuration = Math.max(1, Math.round((Date.now() - totalStartedAt) / 1000));
        const result = await submitChallengeAnswers({
          challenge: selectedChallenge,
          profile,
          answers: answerList,
          answerTimes: timesList,
          durationSeconds: totalDuration,
        });
        clearQuizProgress(selectedChallenge.id, profile.uid);
        setLocalSubmission(result);
        await onSubmissionComplete();
      } catch (err) {
        autoSubmittedRef.current = false;
        setSubmitError(parseFriendlyError(err));
      } finally {
        setSubmitting(false);
      }
    },
    [profile, selectedChallenge, submitting, totalStartedAt, onSubmissionComplete]
  );

  // Per-question 25s countdown timer (stops once current question is locked)
  useEffect(() => {
    if (!selectedChallenge || !profile || activeSubmission) return;
    if (getWindowState(selectedChallenge, Date.now()) !== 'open' || profile.blocked) return;

    const totalQ = selectedChallenge.questions.length;
    const isLocked = answers[currentIdx] !== undefined;
    if (isLocked) return;

    const tick = () => {
      const remaining = Math.max(
        0,
        QUESTION_TIME_SECONDS - Math.floor((Date.now() - questionStartedAt) / 1000)
      );
      setTimeLeft(remaining);

      if (remaining === 0) {
        // Lock current question as timed out (-1)
        const updatedAnswers = { ...answers, [currentIdx]: -1 };
        const updatedTimes = { ...answerTimes, [currentIdx]: QUESTION_TIME_SECONDS };
        setAnswers(updatedAnswers);
        setAnswerTimes(updatedTimes);
        setTimedOutNotice(true);
        writeQuizProgress(selectedChallenge.id, profile.uid, {
          currentIdx,
          answers: updatedAnswers,
          answerTimes: updatedTimes,
          questionStartedAt,
          totalStartedAt,
        });

        clearPendingAdvance();
        timeoutAdvanceRef.current = window.setTimeout(() => {
          setTimedOutNotice(false);
          if (currentIdx < totalQ - 1) {
            const nextIdx = currentIdx + 1;
            const nextStart = Date.now();
            setCurrentIdx(nextIdx);
            setQuestionStartedAt(nextStart);
            setTimeLeft(QUESTION_TIME_SECONDS);
            writeQuizProgress(selectedChallenge.id, profile.uid, {
              currentIdx: nextIdx,
              answers: updatedAnswers,
              answerTimes: updatedTimes,
              questionStartedAt: nextStart,
              totalStartedAt,
            });
          } else {
            finishQuizWithAnswers(updatedAnswers, updatedTimes);
          }
        }, 1200);
      }
    };

    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [
    selectedChallenge,
    profile,
    activeSubmission,
    currentIdx,
    answers,
    answerTimes,
    questionStartedAt,
    totalStartedAt,
    finishQuizWithAnswers,
  ]);

  if (selectedChallenge) {
    const windowState = getWindowState(selectedChallenge, nowMs);
    const totalQ = selectedChallenge.questions.length;
    const revealAllowed = isAdmin || canRevealAnswers(selectedChallenge, nowMs);

    // Review / Result Mode
    if (activeSubmission) {
      const pct =
        activeSubmission.totalQuestions > 0
          ? Math.round((activeSubmission.correctCount / activeSubmission.totalQuestions) * 100)
          : 0;
      return (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12 space-y-6">
          <button
            type="button"
            onClick={() => onSelectChallenge(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6577] hover:text-[#0E1726] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar aos desafios
          </button>

          <div className="bg-[#0E1726] text-white rounded-xl p-6 sm:p-8">
            <p className="text-xs text-[#D9952C] font-medium tracking-[0.14em] mb-2">
              RESULTADO DO DESAFIO
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold mb-6">
              {selectedChallenge.title}
            </h1>
            <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
              <div>
                <p className="text-xs text-slate-300">Pontuação</p>
                <p className="font-display text-2xl sm:text-3xl font-bold text-[#D9952C] tabular-nums mt-0.5">
                  +{formatPoints(activeSubmission.score)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                  de {formatPoints(activeSubmission.totalQuestions)} pts
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-300">Acertos</p>
                <p className="font-display text-2xl sm:text-3xl font-bold tabular-nums mt-0.5">
                  {activeSubmission.correctCount}/{activeSubmission.totalQuestions}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-300">Aproveitamento</p>
                <p className="font-display text-2xl sm:text-3xl font-bold tabular-nums mt-0.5">
                  {pct}%
                </p>
              </div>
            </div>
          </div>

          {/* Next Release Date / Time Card (shown after completing all questions) */}
          {(() => {
            const nextForUser =
              challenges
                .filter(
                  (c) =>
                    c.id !== selectedChallenge.id &&
                    !submissionMap.has(c.id) &&
                    new Date(c.releaseAt).getTime() > nowMs
                )
                .sort(
                  (a, b) => new Date(a.releaseAt).getTime() - new Date(b.releaseAt).getTime()
                )[0] || null;

            return (
              <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#9A5E0D] inline-flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 shrink-0" />
                    Próxima liberação de questões
                  </p>
                  {nextForUser ? (
                    <>
                      <h2 className="font-display text-base sm:text-lg font-bold text-[#0E1726]">
                        {nextForUser.title}{' '}
                        <span className="text-xs font-normal text-[#5A6577]">
                          ({nextForUser.questionCount} questões)
                        </span>
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-amber-950 tabular-nums">
                        <span>
                          <strong>Libera em:</strong> {formatDateTimeBR(nextForUser.releaseAt)}
                        </span>
                        <span>
                          <strong>Bloqueia em:</strong> {formatDateTimeBR(nextForUser.closeAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9A5E0D]">{APP_TIMEZONE_LABEL}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-[#0E1726]">
                        Você concluiu as questões disponíveis por hoje.
                      </p>
                      <p className="text-xs text-amber-950">
                        A data e o horário do próximo simulado serão divulgados em breve pela
                        liderança ({APP_TIMEZONE_LABEL}).
                      </p>
                    </>
                  )}
                </div>

                {nextForUser && (
                  <div className="sm:text-right space-y-2 shrink-0">
                    <div>
                      <p className="text-[11px] text-[#9A5E0D] font-medium">Falta para liberar</p>
                      <p className="font-mono text-xl font-bold text-[#0E1726] tabular-nums">
                        {formatCountdownBR(nextForUser.releaseAt, nowMs)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectChallenge(nextForUser)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E1726] text-white text-xs font-semibold hover:bg-[#1D3557] cursor-pointer"
                    >
                      Aguardar próximo
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {!revealAllowed ? (
            <div className="bg-white border border-[#E2E6ED] rounded-xl p-6 text-center">
              <Lock className="w-7 h-7 text-[#B87314] mx-auto mb-2" />
              <h2 className="font-display text-lg font-bold text-[#0E1726]">
                Gabarito protegido pela liderança
              </h2>
              <p className="text-sm text-[#5A6577] mt-1">
                {selectedChallenge.showCorrectAnswers === 'after_close'
                  ? `As respostas corretas serão liberadas após o encerramento em ${formatDateTimeBR(selectedChallenge.closeAt)}.`
                  : 'O administrador optou por não exibir o gabarito deste desafio.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#0E1726]">
                Conferência das respostas
              </h2>
              {selectedChallenge.questions.map((q, idx) => {
                const picked = activeSubmission.answers[idx];
                const isCorrect = picked === q.correctIndex;
                const qTime = activeSubmission.answerTimes?.[idx];
                const qPts =
                  activeSubmission.questionScores?.[idx] ??
                  (isCorrect
                    ? calculateQuestionScore(true, qTime ?? QUESTION_TIME_SECONDS, QUESTION_TIME_SECONDS)
                    : 0);
                return (
                  <div
                    key={q.id}
                    className="bg-white border border-[#E2E6ED] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs text-[#5A6577] tabular-nums">
                          Questão {idx + 1} · {q.theme} · {q.difficulty} · até 1,00 pt
                          {typeof qTime === 'number' ? ` · ${formatSeconds(qTime)}` : ''}
                        </p>
                        <h3 className="text-sm sm:text-base font-semibold text-[#0E1726]">
                          {q.statement}
                        </h3>
                      </div>
                      {isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0 tabular-nums">
                          <CheckCircle2 className="w-4 h-4" /> +{formatPoints(qPts)} pt
                        </span>
                      ) : picked === -1 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0 tabular-nums">
                          <Clock className="w-4 h-4" /> Esgotado · 0,00 pt
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 shrink-0 tabular-nums">
                          <XCircle className="w-4 h-4" /> 0,00 pt
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 text-sm">
                      {q.options.map((opt, optIdx) => {
                        const isRightOpt = optIdx === q.correctIndex;
                        const isPickedOpt = optIdx === picked;
                        let cls = 'border-[#E2E6ED] bg-[#F9FAFB] text-[#5A6577]';
                        if (isRightOpt) cls = 'border-emerald-300 bg-emerald-50 text-emerald-950 font-medium';
                        else if (isPickedOpt && !isCorrect)
                          cls = 'border-red-300 bg-red-50 text-red-900';
                        return (
                          <div
                            key={optIdx}
                            className={`px-3.5 py-2 rounded-lg border flex items-center justify-between gap-2 ${cls}`}
                          >
                            <span>
                              {String.fromCharCode(65 + optIdx)}. {opt}
                            </span>
                            {isRightOpt && (
                              <span className="text-xs font-semibold text-emerald-800 shrink-0">
                                Correta
                              </span>
                            )}
                            {isPickedOpt && !isRightOpt && (
                              <span className="text-xs font-semibold text-red-800 shrink-0">
                                Sua escolha
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {(selectedChallenge.showExplanation || isAdmin) &&
                      (q.reference || q.explanation) && (
                        <div className="pt-2 border-t border-[#E2E6ED] text-xs text-[#5A6577] leading-relaxed">
                          {q.reference && (
                            <span className="font-semibold text-[#B87314] mr-1.5">
                              {q.reference}:
                            </span>
                          )}
                          {q.explanation}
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

    // Blocked or Not Open Yet Guard
    if (windowState !== 'open' || profile?.blocked) {
      return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <button
            type="button"
            onClick={() => onSelectChallenge(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6577] hover:text-[#0E1726] mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar aos desafios
          </button>
          <div className="bg-white border border-[#E2E6ED] rounded-xl p-8 text-center space-y-3">
            {windowState === 'upcoming' ? (
              <CalendarClock className="w-8 h-8 text-[#B87314] mx-auto" />
            ) : (
              <Lock className="w-8 h-8 text-[#B87314] mx-auto" />
            )}
            <h1 className="font-display text-xl font-bold text-[#0E1726]">
              {windowState === 'closed' && !profile?.blocked
                ? 'Desafio bloqueado — prazo de 24h encerrado'
                : selectedChallenge.title}
            </h1>
            <p className="text-sm text-[#5A6577]">
              {profile?.blocked
                ? 'Sua conta está temporariamente bloqueada para responder desafios.'
                : windowState === 'upcoming'
                  ? `As perguntas deste dia serão liberadas automaticamente em ${formatDateTimeBR(selectedChallenge.releaseAt)} e ficarão disponíveis por até 24 horas.`
                  : `Este desafio (${selectedChallenge.title}) não foi respondido dentro do prazo de 24 horas (encerrado em ${formatDateTimeBR(selectedChallenge.closeAt)}). Aguarde as perguntas do próximo dia.`}
            </p>
            {windowState === 'upcoming' && !profile?.blocked && (
              <div className="pt-3 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-md mx-auto">
                  <div className="rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] p-3">
                    <p className="text-[11px] font-semibold text-[#5A6577]">
                      Liberação das perguntas
                    </p>
                    <p className="text-sm font-bold text-[#0E1726] tabular-nums mt-0.5">
                      {formatDateTimeBR(selectedChallenge.releaseAt)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] p-3">
                    <p className="text-[11px] font-semibold text-[#5A6577]">
                      Bloqueia em (prazo 24h)
                    </p>
                    <p className="text-sm font-bold text-[#0E1726] tabular-nums mt-0.5">
                      {formatDateTimeBR(selectedChallenge.closeAt)}
                    </p>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-[#5A6577] mb-1">
                    {selectedChallenge.questionCount} perguntas · libera em
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-bold text-[#B87314] tabular-nums">
                    {formatCountdownBR(selectedChallenge.releaseAt, nowMs)}
                  </p>
                  <p className="text-xs text-[#5A6577] mt-2">
                    Você pode permanecer nesta tela: o desafio abrirá automaticamente no horário
                    marcado.
                  </p>
                </div>
              </div>
            )}
            {windowState === 'closed' && !profile?.blocked && nextUpcomingChallenge && (
              <div className="pt-3 border-t border-[#E2E6ED] space-y-1">
                <p className="text-xs font-semibold text-[#0E1726]">
                  Próximo desafio: {nextUpcomingChallenge.title}
                </p>
                <p className="text-xs text-[#5A6577] tabular-nums">
                  Libera em {formatDateTimeBR(nextUpcomingChallenge.releaseAt)} (
                  {formatCountdownBR(nextUpcomingChallenge.releaseAt, nowMs)})
                </p>
                <button
                  type="button"
                  onClick={() => onSelectChallenge(nextUpcomingChallenge)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-50 border border-amber-300 text-xs font-semibold text-[#9A5E0D] hover:bg-amber-100 cursor-pointer"
                >
                  Aguardar próximo desafio
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    // Interactive Quiz Player (Single attempt per question, 25s countdown)
    const currentQ = selectedChallenge.questions[currentIdx];
    const progressPct = Math.round(((currentIdx + 1) / totalQ) * 100);
    const currentAnswer = answers[currentIdx];
    const currentTimeTaken = answerTimes[currentIdx];
    const isCurrentLocked = currentAnswer !== undefined;
    const isTimeLow = !isCurrentLocked && timeLeft <= 7;
    const timerBarPct = Math.max(0, Math.min(100, (timeLeft / QUESTION_TIME_SECONDS) * 100));
    const livePotentialPoints = calculateQuestionScore(
      true,
      Math.max(0, QUESTION_TIME_SECONDS - timeLeft),
      QUESTION_TIME_SECONDS
    );

    function handleSelectOption(optIdx: number) {
      if (!profile || !selectedChallenge || isCurrentLocked) return;
      const elapsedSec = Math.round(
        Math.max(0, Math.min(QUESTION_TIME_SECONDS, (Date.now() - questionStartedAt) / 1000)) * 10
      ) / 10;
      const updatedAnswers = { ...answers, [currentIdx]: optIdx };
      const updatedTimes = { ...answerTimes, [currentIdx]: elapsedSec };
      setAnswers(updatedAnswers);
      setAnswerTimes(updatedTimes);
      setTimedOutNotice(false);
      writeQuizProgress(selectedChallenge.id, profile.uid, {
        currentIdx,
        answers: updatedAnswers,
        answerTimes: updatedTimes,
        questionStartedAt,
        totalStartedAt,
      });
    }

    function handleNextQuestion() {
      if (!profile || !selectedChallenge || !isCurrentLocked) return;
      clearPendingAdvance();
      setTimedOutNotice(false);
      const nextIdx = Math.min(totalQ - 1, currentIdx + 1);
      const nextStart = Date.now();
      setCurrentIdx(nextIdx);
      setQuestionStartedAt(nextStart);
      setTimeLeft(QUESTION_TIME_SECONDS);
      writeQuizProgress(selectedChallenge.id, profile.uid, {
        currentIdx: nextIdx,
        answers,
        answerTimes,
        questionStartedAt: nextStart,
        totalStartedAt,
      });
    }

    async function handleFinishQuiz() {
      if (!isCurrentLocked) {
        setSubmitError('Responda ou aguarde o tempo desta questão para finalizar.');
        return;
      }
      clearPendingAdvance();
      await finishQuizWithAnswers(answers, answerTimes);
    }

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectChallenge(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6577] hover:text-[#0E1726] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Sair
          </button>
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums px-3 py-1 rounded-lg border ${
              isCurrentLocked
                ? 'bg-[#F4F5F7] border-[#E2E6ED] text-[#5A6577]'
                : isTimeLow
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'bg-amber-50 border-amber-300 text-[#9A5E0D]'
            }`}
          >
            <Clock className="w-4 h-4" />
            {isCurrentLocked
              ? currentAnswer === -1
                ? 'Esgotado'
                : 'Respondida'
              : `${String(timeLeft).padStart(2, '0')}s`}
          </span>
        </div>

        {/* Header + Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#5A6577]">
            <span className="font-medium text-[#0E1726] truncate pr-2">
              {selectedChallenge.title} · 1 tentativa por questão
            </span>
            <span className="font-semibold text-[#0E1726] tabular-nums shrink-0">
              Questão {currentIdx + 1} de {totalQ}
            </span>
          </div>
          <div className="h-1.5 w-full bg-[#E2E6ED] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1D3557] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Question Card */}
        <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          {/* Per-question 25s shrinking bar */}
          <div className="h-1.5 w-full bg-[#F4F5F7]">
            <div
              className={`h-full transition-all duration-200 ${
                isCurrentLocked
                  ? currentAnswer === -1
                    ? 'bg-amber-500'
                    : 'bg-emerald-600'
                  : isTimeLow
                    ? 'bg-red-600'
                    : 'bg-[#B87314]'
              }`}
              style={{ width: isCurrentLocked ? '100%' : `${timerBarPct}%` }}
            />
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A6577] tabular-nums">
                <span className="font-mono font-bold text-[#B87314] tracking-[0.06em]">
                  QUESTÃO {currentIdx + 1}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentQ.theme} · {currentQ.difficulty} ·{' '}
                  {isCurrentLocked
                    ? typeof currentTimeTaken === 'number' && currentAnswer !== -1
                      ? `respondida em ${formatSeconds(currentTimeTaken)}`
                      : 'até 1,00 pt'
                    : `vale até ${formatPoints(livePotentialPoints)} pt agora (máx. 1,00 pt)`}
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0E1726] leading-snug">
                {currentQ.statement}
              </h2>
            </div>

            <div className="space-y-3">
              {currentQ.options.map((option, optIdx) => {
                const selected = currentAnswer === optIdx;
                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={isCurrentLocked}
                    onClick={() => handleSelectOption(optIdx)}
                    className={`w-full text-left px-4 py-3.5 rounded-lg border text-sm sm:text-base transition-colors flex items-center justify-between gap-3.5 ${
                      isCurrentLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      selected
                        ? 'border-[#B87314] bg-amber-50/80 text-[#0E1726] font-medium'
                        : isCurrentLocked
                          ? 'border-[#E2E6ED] bg-[#F9FAFB] text-[#5A6577] opacity-65'
                          : 'border-[#E2E6ED] bg-[#F9FAFB] text-[#0E1726] hover:border-[#1D3557]'
                    }`}
                  >
                    <span className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                          selected
                            ? 'bg-[#B87314] text-white'
                            : 'bg-white border border-[#E2E6ED] text-[#5A6577]'
                        }`}
                      >
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span className="leading-snug">{option}</span>
                    </span>
                    {selected && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A5E0D] shrink-0">
                        <Lock className="w-3.5 h-3.5" /> Registrada
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {timedOutNotice && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                Tempo esgotado nesta questão.{' '}
                {currentIdx < totalQ - 1
                  ? 'Avançando para a próxima...'
                  : 'Finalizando e enviando suas respostas...'}
              </div>
            )}

            {isCurrentLocked && currentAnswer !== -1 && (
              <p className="text-xs text-[#5A6577] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#B87314] shrink-0" />
                Resposta registrada (não é possível alterar após responder). Avance para continuar.
              </p>
            )}

            {submitError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                {submitError}
              </div>
            )}

            {/* Progress Dots (read-only — no going back) & Forward Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E2E6ED]">
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedChallenge.questions.map((_, idx) => {
                  const ans = answers[idx];
                  const isCur = idx === currentIdx;
                  return (
                    <span
                      key={idx}
                      aria-label={`Questão ${idx + 1}`}
                      className={`w-7 h-7 rounded-md text-xs font-mono font-semibold tabular-nums flex items-center justify-center ${
                        isCur
                          ? 'bg-[#0E1726] text-white'
                          : ans === -1
                            ? 'bg-amber-100 text-amber-800'
                            : ans !== undefined
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-[#F4F5F7] text-[#5A6577]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  );
                })}
              </div>

              {currentIdx < totalQ - 1 ? (
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  disabled={!isCurrentLocked}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Próxima
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishQuiz}
                  disabled={submitting || !isCurrentLocked}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B87314] text-white text-sm font-semibold hover:bg-[#9A5E0D] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Enviando...' : 'Finalizar e enviar'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Challenges Directory View
  const filtered = challenges.filter((c) => {
    const done = submissionMap.has(c.id);
    const state = getWindowState(c, nowMs);
    if (filter === 'abertos') return !done && state === 'open';
    if (filter === 'respondidos') return done;
    if (filter === 'agendados') return state === 'upcoming';
    if (filter === 'encerrados') return state === 'closed' && !done;
    return true;
  });

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    { id: 'abertos', label: 'Abertos' },
    { id: 'respondidos', label: 'Respondidos' },
    { id: 'agendados', label: 'Próximos' },
    { id: 'encerrados', label: 'Bloqueados' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2E6ED] pb-6">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-[#B87314] mb-1">
            ESTUDO DIÁRIO · 10 PERGUNTAS · 24H
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0E1726]">
            Desafios Bíblicos
          </h1>
          <p className="text-sm text-[#5A6577] mt-1">
            Cada desafio libera por até 24 horas ({APP_TIMEZONE_LABEL}). Caso não responda no
            prazo, fica bloqueado e é necessário aguardar o desafio do dia seguinte.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg overflow-x-auto max-w-full">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-[#0E1726] shadow-sm'
                  : 'text-[#5A6577] hover:text-[#0E1726]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {nextUpcomingChallenge && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#9A5E0D] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Próxima liberação de perguntas
            </p>
            <p className="text-sm font-bold text-[#0E1726]">
              {nextUpcomingChallenge.title} ({nextUpcomingChallenge.questionCount} perguntas)
            </p>
            <p className="text-xs text-amber-950 tabular-nums">
              Libera em <strong>{formatDateTimeBR(nextUpcomingChallenge.releaseAt)}</strong> ·
              Encerra em <strong>{formatDateTimeBR(nextUpcomingChallenge.closeAt)}</strong> · falta{' '}
              <strong>{formatCountdownBR(nextUpcomingChallenge.releaseAt, nowMs)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectChallenge(nextUpcomingChallenge)}
            className="px-4 py-2 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-[#9A5E0D] hover:bg-amber-100 shrink-0 self-start sm:self-auto cursor-pointer"
          >
            Ver contagem
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-12 text-center">
          <BookOpen className="w-8 h-8 text-[#5A6577] mx-auto mb-3" />
          <h2 className="font-display text-lg font-bold text-[#0E1726]">
            Nenhum desafio encontrado nesta categoria
          </h2>
          <p className="text-sm text-[#5A6577] mt-1">
            Acompanhe esta página regularmente para novos desafios liberados pela liderança.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((ch) => {
            const sub = submissionMap.get(ch.id);
            const state = getWindowState(ch, nowMs);
            const statusText = sub
              ? 'Respondido'
              : state === 'open'
                ? 'Aberto agora'
                : state === 'upcoming'
                  ? 'Agendado'
                  : 'Bloqueado (24h)';
            const statusColor = sub
              ? 'text-emerald-700'
              : state === 'open'
                ? 'text-[#B87314]'
                : state === 'closed'
                  ? 'text-red-700'
                  : 'text-[#5A6577]';

            return (
              <div
                key={ch.id}
                className="bg-white border border-[#E2E6ED] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#5A6577]">
                      {ch.theme} · {ch.questionCount} perguntas · 25s/questão · até {formatPoints(ch.questionCount)} pts
                    </span>
                    <span className={`font-semibold shrink-0 ${statusColor}`}>{statusText}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#0E1726]">{ch.title}</h2>
                  {ch.description && (
                    <p className="text-sm text-[#5A6577] leading-relaxed">{ch.description}</p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[#E2E6ED]">
                  <div className="text-xs text-[#5A6577] space-y-1 tabular-nums">
                    <p className="inline-flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 text-[#B87314] shrink-0" />
                      <span>
                        <strong className="text-[#0E1726]">
                          {state === 'upcoming' ? 'Libera em:' : 'Liberado em:'}
                        </strong>{' '}
                        {formatDateTimeBR(ch.releaseAt)}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock
                        className={`w-3.5 h-3.5 shrink-0 ${
                          state === 'closed' && !sub ? 'text-red-700' : 'text-[#B87314]'
                        }`}
                      />
                      <span>
                        <strong className="text-[#0E1726]">
                          {state === 'closed' ? 'Encerrado em:' : 'Bloqueia em:'}
                        </strong>{' '}
                        {formatDateTimeBR(ch.closeAt)}
                      </span>
                    </p>
                    {state === 'open' && !sub && (
                      <p className="text-[#9A5E0D] font-semibold tabular-nums">
                        Tempo restante: {formatCountdownBR(ch.closeAt, nowMs)}
                      </p>
                    )}
                    {state === 'upcoming' && !sub && (
                      <p className="text-[#9A5E0D] font-semibold tabular-nums">
                        Falta: {formatCountdownBR(ch.releaseAt, nowMs)}
                      </p>
                    )}
                    {state === 'closed' && !sub && (
                      <p className="text-red-700 font-medium">
                        Prazo de 24h expirado. Aguarde as perguntas do próximo dia.
                      </p>
                    )}
                    {sub && (
                      <p className="font-semibold text-[#0E1726]">
                        Sua nota: {formatPoints(sub.score)} pts ({sub.correctCount}/{sub.totalQuestions} acertos)
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectChallenge(ch)}
                    disabled={!sub && (state === 'closed' || profile?.blocked)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                      sub
                        ? 'bg-[#F4F5F7] text-[#0E1726] border border-[#E2E6ED] hover:bg-[#E9ECEF]'
                        : state === 'open'
                          ? 'bg-[#0E1726] text-white hover:bg-[#1D3557]'
                          : state === 'upcoming'
                            ? 'bg-amber-50 text-[#9A5E0D] border border-amber-300 hover:bg-amber-100'
                            : 'bg-red-50 text-red-800 border border-red-200'
                    }`}
                  >
                    {sub
                      ? 'Ver resultado'
                      : state === 'open'
                        ? 'Responder'
                        : state === 'upcoming'
                          ? 'Ver horário'
                          : 'Bloqueado'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
