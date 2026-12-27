import { useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, Clock, Lock, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  APP_TIMEZONE_LABEL,
  formatCountdownBR,
  formatDateTimeBR,
  getAcrePresetLocalValue,
  parseAcreLocalToIso,
  parseFriendlyError,
  toLocalInputValue,
} from '../../lib/firebase';
import {
  adminDeleteAllChallengesAndScores,
  removeChallenge,
  saveChallenge,
  saveQuestion,
  updateChallengeStatus,
} from '../../lib/firestoreService';
import {
  BIBLE_THEMES,
  DAILY_QUESTION_COUNT,
  DAILY_WINDOW_HOURS,
  DAILY_WINDOW_MS,
  type AppSettings,
  type Challenge,
  type ChallengeStatus,
  type DifficultyLevel,
  type Question,
  type ShowAnswersPolicy,
} from '../../types';

interface ChallengesPanelProps {
  challenges: Challenge[];
  questions: Question[];
  settings: AppSettings;
  onChanged: () => Promise<void>;
}

const emptyQuickQuestion = (theme: string) => ({
  statement: '',
  options: ['', '', '', ''] as [string, string, string, string],
  correctIndex: 0,
  theme,
  difficulty: 'Fácil' as DifficultyLevel,
  reference: '',
  explanation: '',
});

export function ChallengesPanel({
  challenges,
  questions,
  settings,
  onChanged,
}: ChallengesPanelProps) {
  const { isAdmin } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [theme, setTheme] = useState<string>(BIBLE_THEMES[0]);
  const [status, setStatus] = useState<ChallengeStatus>('published');
  const [releaseLocal, setReleaseLocal] = useState('');
  const [closeLocal, setCloseLocal] = useState('');
  const [showCorrectAnswers, setShowCorrectAnswers] = useState<ShowAnswersPolicy>(
    settings.defaultShowAnswers
  );
  const [showExplanation, setShowExplanation] = useState(true);
  const [selectedQIds, setSelectedQIds] = useState<string[]>([]);
  const [extraQuestions, setExtraQuestions] = useState<Question[]>([]);
  const [showQuickQ, setShowQuickQ] = useState(false);
  const [quickQ, setQuickQ] = useState(() => emptyQuickQuestion(BIBLE_THEMES[0]));
  const [addingQuickQ, setAddingQuickQ] = useState(false);
  const [quickQError, setQuickQError] = useState<string | null>(null);
  const [quickQSuccess, setQuickQSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteChallenge, setConfirmDeleteChallenge] = useState<Challenge | null>(null);
  const [deleteChallengeSubs, setDeleteChallengeSubs] = useState(true);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deleteBankToo, setDeleteBankToo] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 5000);
  };

  const hasActiveWindow = challenges.some((c) => {
    if (c.status !== 'published') return false;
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

  // Merge server questions with any questions just created inline during this session
  const mergedQuestionMap = new Map<string, Question>();
  questions.forEach((q) => mergedQuestionMap.set(q.id, q));
  extraQuestions.forEach((q) => {
    if (!mergedQuestionMap.has(q.id)) mergedQuestionMap.set(q.id, q);
  });
  const allAvailableQuestions = Array.from(mergedQuestionMap.values());

  function openNew() {
    const startLocal = getAcrePresetLocalValue('tomorrow08');
    const startIso = parseAcreLocalToIso(startLocal);
    const defaultEnd = new Date(new Date(startIso).getTime() + DAILY_WINDOW_MS);

    setEditingId(null);
    setTitle('');
    setDescription('');
    setTheme(BIBLE_THEMES[0]);
    setStatus('published');
    setReleaseLocal(startLocal);
    setCloseLocal(toLocalInputValue(defaultEnd.toISOString()));
    setShowCorrectAnswers(settings.defaultShowAnswers);
    setShowExplanation(true);
    setSelectedQIds([]);
    setQuickQ(emptyQuickQuestion(BIBLE_THEMES[0]));
    setShowQuickQ(allAvailableQuestions.length === 0);
    setQuickQError(null);
    setQuickQSuccess(null);
    setError(null);
    setShowForm(true);
  }

  function openEdit(c: Challenge) {
    setEditingId(c.id);
    setTitle(c.title);
    setDescription(c.description || '');
    setTheme(c.theme);
    setStatus(c.status);
    setReleaseLocal(toLocalInputValue(c.releaseAt));
    setCloseLocal(toLocalInputValue(c.closeAt));
    setShowCorrectAnswers(c.showCorrectAnswers);
    setShowExplanation(c.showExplanation);
    setSelectedQIds(c.questions.map((q) => q.id));
    setQuickQ(emptyQuickQuestion(c.theme));
    setShowQuickQ(false);
    setQuickQError(null);
    setQuickQSuccess(null);
    setError(null);
    setShowForm(true);
  }

  function applyReleasePreset(mode: 'now' | 'today19' | 'tomorrow08' | 'tomorrow19') {
    const startLocal = getAcrePresetLocalValue(mode);
    const startIso = parseAcreLocalToIso(startLocal);
    const end = new Date(new Date(startIso).getTime() + DAILY_WINDOW_MS);
    setReleaseLocal(startLocal);
    setCloseLocal(toLocalInputValue(end.toISOString()));
  }

  function applyDurationPreset(hours: number) {
    const baseIso = parseAcreLocalToIso(releaseLocal);
    if (!baseIso) return;
    const end = new Date(new Date(baseIso).getTime() + hours * 60 * 60 * 1000);
    setCloseLocal(toLocalInputValue(end.toISOString()));
  }

  function toggleQuestion(id: string) {
    setSelectedQIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= DAILY_QUESTION_COUNT
          ? prev
          : [...prev, id]
    );
  }

  async function handleAddQuickQuestion() {
    setQuickQError(null);
    setQuickQSuccess(null);
    if (selectedQIds.length >= DAILY_QUESTION_COUNT) {
      setQuickQError(`Cada desafio diário possui ${DAILY_QUESTION_COUNT} perguntas.`);
      return;
    }
    if (quickQ.statement.trim().length < 5) {
      setQuickQError('Digite o enunciado da pergunta.');
      return;
    }
    if (quickQ.options.some((o) => o.trim().length === 0)) {
      setQuickQError('Preencha todas as 4 alternativas (A, B, C e D).');
      return;
    }
    setAddingQuickQ(true);
    try {
      const payload = {
        statement: quickQ.statement.trim(),
        options: quickQ.options.map((o) => o.trim()) as [string, string, string, string],
        correctIndex: quickQ.correctIndex,
        theme: quickQ.theme || theme,
        difficulty: quickQ.difficulty,
        points: 1,
        reference: quickQ.reference.trim(),
        explanation: quickQ.explanation.trim(),
        active: true,
      };
      const newId = await saveQuestion(payload);
      const created: Question = {
        id: newId,
        ...payload,
        createdBy: 'me',
      };
      setExtraQuestions((prev) => [...prev, created]);
      setSelectedQIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
      setQuickQ(emptyQuickQuestion(quickQ.theme || theme));
      setQuickQSuccess('Pergunta salva no banco e já incluída neste desafio.');
      setTimeout(() => setQuickQSuccess(null), 3500);
    } catch (err) {
      setQuickQError(parseFriendlyError(err));
    } finally {
      setAddingQuickQ(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError('Informe um título para o desafio.');
      return;
    }
    const releaseIso = parseAcreLocalToIso(releaseLocal);
    const closeIso = parseAcreLocalToIso(closeLocal);
    if (!releaseIso || !closeIso) {
      setError('Informe datas e horários válidos para liberação e encerramento.');
      return;
    }
    if (new Date(closeIso).getTime() <= new Date(releaseIso).getTime()) {
      setError('A data de encerramento deve ser posterior à data de liberação.');
      return;
    }

    const editingChallenge = editingId ? challenges.find((c) => c.id === editingId) : null;
    const oldSnapMap = new Map(editingChallenge?.questions.map((q) => [q.id, q]) || []);

    const chosen = selectedQIds
      .map((id) => mergedQuestionMap.get(id) || oldSnapMap.get(id))
      .filter((x): x is Question => Boolean(x))
      .map((q) => ({
        id: q.id,
        statement: q.statement,
        options: q.options,
        correctIndex: q.correctIndex,
        theme: q.theme,
        difficulty: q.difficulty,
        points: 1,
        reference: q.reference || '',
        explanation: q.explanation || '',
      }));

    if (chosen.length === 0) {
      setError('Adicione ou selecione pelo menos 1 pergunta para este desafio.');
      return;
    }

    setSaving(true);
    try {
      await saveChallenge(
        {
          title,
          description,
          theme,
          status,
          releaseAt: releaseIso,
          closeAt: closeIso,
          showCorrectAnswers,
          showExplanation,
          questions: chosen,
        },
        editingId || undefined
      );
      setShowForm(false);
      setExtraQuestions([]);
      await onChanged();
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(c: Challenge, next: ChallengeStatus) {
    try {
      await updateChallengeStatus(c.id, next);
      await onChanged();
    } catch (err) {
      setError(parseFriendlyError(err));
    }
  }

  async function handleConfirmDeleteChallenge() {
    if (!isAdmin || !confirmDeleteChallenge) return;
    setDeleting(true);
    setError(null);
    try {
      const { deletedSubmissions } = await removeChallenge(confirmDeleteChallenge.id, {
        deleteSubmissionsAndRecalculate: deleteChallengeSubs,
      });
      const deletedTitle = confirmDeleteChallenge.title;
      setConfirmDeleteChallenge(null);
      await onChanged();
      flash(
        deleteChallengeSubs
          ? `Questionário "${deletedTitle}" excluído (${deletedSubmissions} resposta(s) removida(s) e pontuações recalculadas).`
          : `Questionário "${deletedTitle}" excluído.`
      );
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setDeleting(false);
    }
  }

  async function handleConfirmDeleteAll() {
    if (!isAdmin) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await adminDeleteAllChallengesAndScores({
        deleteQuestionsBank: deleteBankToo,
      });
      setConfirmDeleteAll(false);
      setDeleteBankToo(false);
      await onChanged();
      flash(
        `Limpeza concluída: ${res.deletedChallenges} questionário(s), ${res.deletedSubmissions} resposta(s)` +
          (res.deletedQuestions > 0 ? `, ${res.deletedQuestions} pergunta(s) do banco` : '') +
          ` excluído(s) e ${res.resetLeaderboards} pontuação(ões) zerada(s).`
      );
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setDeleting(false);
    }
  }

  const getDisplayStatus = (c: Challenge): { label: string; color: string; sub?: string } => {
    if (c.status === 'draft') {
      return { label: 'Rascunho (oculto)', color: 'text-[#5A6577]' };
    }
    if (c.status === 'blocked') {
      return { label: 'Bloqueado', color: 'text-red-700' };
    }
    const startMs = new Date(c.releaseAt).getTime();
    const endMs = new Date(c.closeAt).getTime();
    if (nowMs < startMs) {
      return {
        label: 'Agendado',
        color: 'text-[#B87314]',
        sub: `libera em ${formatCountdownBR(c.releaseAt, nowMs)}`,
      };
    }
    if (nowMs > endMs) {
      return {
        label: 'Bloqueado (prazo 24h encerrado)',
        color: 'text-[#5A6577]',
      };
    }
    return {
      label: 'Aberto agora',
      color: 'text-emerald-700',
      sub: `bloqueia em ${formatCountdownBR(c.closeAt, nowMs)}`,
    };
  };

  const releaseIsoPreview = parseAcreLocalToIso(releaseLocal);
  const closeIsoPreview = parseAcreLocalToIso(closeLocal);
  const releaseMs = releaseIsoPreview ? new Date(releaseIsoPreview).getTime() : NaN;
  const closeMs = closeIsoPreview ? new Date(closeIsoPreview).getTime() : NaN;
  const scheduleValid =
    Number.isFinite(releaseMs) && Number.isFinite(closeMs) && closeMs > releaseMs;
  const isFutureSchedule = scheduleValid && releaseMs > nowMs;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0E1726]">
            Desafios Programados ({challenges.length})
          </h2>
          <p className="text-sm text-[#5A6577]">
            Programe {DAILY_QUESTION_COUNT} perguntas por dia. Cada desafio fica liberado por até{' '}
            {DAILY_WINDOW_HOURS}h e bloqueia automaticamente se não for respondido.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setConfirmDeleteChallenge(null);
                setDeleteBankToo(false);
                setConfirmDeleteAll(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm font-medium hover:bg-red-100 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Excluir tudo e zerar pontos
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Agendar desafio
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && !showForm && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {confirmDeleteChallenge && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-red-900">
                Confirmar exclusão do questionário
              </h3>
              <p className="text-sm text-red-800 mt-0.5">
                Tem certeza que deseja excluir permanentemente{' '}
                <strong>{confirmDeleteChallenge.title}</strong>?
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmDeleteChallenge(null)}
              className="p-1 text-red-700 hover:bg-red-100 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-red-900 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={deleteChallengeSubs}
              onChange={(e) => setDeleteChallengeSubs(e.target.checked)}
              className="accent-red-700"
            />
            Excluir também as respostas deste questionário e recalcular as pontuações
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteChallenge(null)}
              disabled={deleting}
              className="px-4 py-1.5 rounded-lg border border-red-200 bg-white text-sm text-[#5A6577] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteChallenge}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? 'Excluindo...' : 'Excluir questionário'}
            </button>
          </div>
        </div>
      )}

      {confirmDeleteAll && (
        <div className="bg-red-50 border-2 border-red-300 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-red-950">
                Excluir todos os questionários e zerar todas as pontuações
              </h3>
              <p className="text-sm text-red-900 mt-0.5">
                Esta ação apaga permanentemente todos os <strong>{challenges.length}</strong>{' '}
                questionário(s), todas as respostas enviadas e zera a pontuação de todos os
                participantes no ranking. Os usuários cadastrados serão mantidos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmDeleteAll(false)}
              className="p-1 text-red-700 hover:bg-red-100 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-red-950 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={deleteBankToo}
              onChange={(e) => setDeleteBankToo(e.target.checked)}
              className="accent-red-700"
            />
            Excluir também todas as {questions.length} pergunta(s) do banco de perguntas
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteAll(false)}
              disabled={deleting}
              className="px-4 py-1.5 rounded-lg border border-red-200 bg-white text-sm text-[#5A6577] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteAll}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? 'Excluindo tudo...' : 'Excluir tudo e zerar pontuações'}
            </button>
          </div>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-[#0E1726]">
              {editingId ? 'Editar desafio agendado' : 'Programar novo desafio'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1.5 rounded-lg text-[#5A6577] hover:bg-[#F4F5F7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Título do desafio
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={120}
                placeholder="Ex.: Desafio Diário – Evangelho de João"
                className="w-full px-3.5 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Tema principal
              </label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              >
                {BIBLE_THEMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0E1726] mb-1">
              Descrição (opcional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={400}
              placeholder="Orientações breves para os jovens antes de iniciar."
              className="w-full px-3.5 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
            />
          </div>

          {/* Scheduling Box */}
          <div className="rounded-xl border border-[#E2E6ED] bg-[#F9FAFB] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#B87314]" />
                <p className="text-sm font-bold text-[#0E1726]">
                  Programação de data e horário
                </p>
              </div>
              <span className="text-xs font-semibold text-[#9A5E0D]">
                {APP_TIMEZONE_LABEL}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                  Liberar em (data e hora - AC)
                </label>
                <input
                  type="datetime-local"
                  value={releaseLocal}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setReleaseLocal(nextVal);
                    const startIso = parseAcreLocalToIso(nextVal);
                    if (startIso) {
                      setCloseLocal(
                        toLocalInputValue(
                          new Date(new Date(startIso).getTime() + DAILY_WINDOW_MS).toISOString()
                        )
                      );
                    }
                  }}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                  Encerrar em (data e hora)
                </label>
                <input
                  type="datetime-local"
                  value={closeLocal}
                  onChange={(e) => setCloseLocal(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                  Visibilidade
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ChallengeStatus)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-sm"
                >
                  <option value="published">Programado / Publicado</option>
                  <option value="draft">Rascunho (só admin)</option>
                  <option value="blocked">Bloqueado</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                  Exibição do gabarito
                </label>
                <select
                  value={showCorrectAnswers}
                  onChange={(e) => setShowCorrectAnswers(e.target.value as ShowAnswersPolicy)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-sm"
                >
                  <option value="immediate">Imediato</option>
                  <option value="after_close">Após encerrar</option>
                  <option value="never">Oculto</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#5A6577] font-medium">Atalho liberar:</span>
                {[
                  { id: 'now' as const, label: 'Agora' },
                  { id: 'today19' as const, label: 'Hoje 19h' },
                  { id: 'tomorrow08' as const, label: 'Amanhã 08h' },
                  { id: 'tomorrow19' as const, label: 'Amanhã 19h' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyReleasePreset(p.id)}
                    className="px-2.5 py-1 rounded-md bg-white border border-[#E2E6ED] text-[#0E1726] hover:border-[#B87314] cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#5A6577] font-medium">Prazo:</span>
                {[
                  { h: 12, label: '12h' },
                  { h: DAILY_WINDOW_HOURS, label: '24h (padrão diário)' },
                ].map((d) => (
                  <button
                    key={d.h}
                    type="button"
                    onClick={() => applyDurationPreset(d.h)}
                    className={`px-2.5 py-1 rounded-md border cursor-pointer tabular-nums ${
                      d.h === DAILY_WINDOW_HOURS
                        ? 'bg-amber-50 border-amber-300 text-[#9A5E0D] font-semibold'
                        : 'bg-white border-[#E2E6ED] text-[#0E1726] hover:border-[#B87314]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {scheduleValid && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                  status === 'published'
                    ? isFutureSchedule
                      ? 'bg-amber-50 border-amber-200 text-amber-950'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-white border-[#E2E6ED] text-[#5A6577]'
                }`}
              >
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="tabular-nums leading-relaxed">
                  {status === 'published' ? (
                    isFutureSchedule ? (
                      <>
                        <strong>Agendamento automático:</strong> ficará visível como{' '}
                        <strong>Agendado</strong> e será liberado automaticamente em{' '}
                        <strong>{formatDateTimeBR(new Date(releaseMs).toISOString())}</strong>{' '}
                        (em {formatCountdownBR(new Date(releaseMs).toISOString(), nowMs)}),
                        encerrando em{' '}
                        <strong>{formatDateTimeBR(new Date(closeMs).toISOString())}</strong>.
                      </>
                    ) : (
                      <>
                        <strong>Liberação imediata:</strong> ficará disponível assim que salvo,
                        encerrando em{' '}
                        <strong>{formatDateTimeBR(new Date(closeMs).toISOString())}</strong>.
                      </>
                    )
                  ) : (
                    <>
                      Salvo como <strong>{status === 'draft' ? 'Rascunho' : 'Bloqueado'}</strong>:
                      os participantes não verão este desafio até você liberá-lo.
                    </>
                  )}
                </span>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-sm text-[#0E1726]">
              <input
                type="checkbox"
                checked={showExplanation}
                onChange={(e) => setShowExplanation(e.target.checked)}
                className="accent-[#B87314]"
              />
              Exibir referência bíblica e explicação junto ao gabarito
            </label>
          </div>

          {/* Questions Selection + Inline Quick Creation */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#0E1726] tabular-nums">
                  Perguntas do desafio ({selectedQIds.length}/{DAILY_QUESTION_COUNT} selecionadas)
                </p>
                {selectedQIds.length < DAILY_QUESTION_COUNT && (
                  <p className="text-xs text-[#9A5E0D]">
                    Faltam {DAILY_QUESTION_COUNT - selectedQIds.length} questão(ões) para completar
                    as {DAILY_QUESTION_COUNT} questões do simulado.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setQuickQ((prev) => ({ ...prev, theme: prev.theme || theme }));
                  setShowQuickQ((v) => !v);
                  setQuickQError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B87314] text-[#9A5E0D] bg-amber-50/70 hover:bg-amber-100 text-xs font-semibold cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                {showQuickQ ? 'Ocultar cadastro rápido' : 'Inserir nova pergunta agora'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from({ length: DAILY_QUESTION_COUNT }, (_, idx) => {
                const filled = Boolean(selectedQIds[idx]);
                return (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold tabular-nums border ${
                      filled
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-[#F9FAFB] border-dashed border-[#CBD2DC] text-[#5A6577]'
                    }`}
                  >
                    Questão {idx + 1}
                  </span>
                );
              })}
            </div>

            {showQuickQ && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-4 space-y-4">
                <p className="text-xs font-semibold text-[#9A5E0D]">
                  Cadastre a pergunta abaixo: ela será salva no Banco e já marcada para este desafio.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Enunciado da pergunta
                  </label>
                  <textarea
                    value={quickQ.statement}
                    onChange={(e) => setQuickQ({ ...quickQ, statement: e.target.value })}
                    rows={2}
                    maxLength={600}
                    placeholder="Ex.: Quem foi o profeta que enfrentou os profetas de Baal no Monte Carmelo?"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {quickQ.options.map((opt, idx) => (
                    <div key={idx}>
                      <label className="flex items-center justify-between text-xs font-semibold text-[#0E1726] mb-1">
                        <span>Alternativa {String.fromCharCode(65 + idx)}</span>
                        <span className="inline-flex items-center gap-1 font-normal text-[#5A6577]">
                          <input
                            type="radio"
                            name="quickCorrectIndex"
                            checked={quickQ.correctIndex === idx}
                            onChange={() => setQuickQ({ ...quickQ, correctIndex: idx })}
                            className="accent-[#B87314]"
                          />
                          Correta
                        </span>
                      </label>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const next = [...quickQ.options] as [string, string, string, string];
                          next[idx] = e.target.value;
                          setQuickQ({ ...quickQ, options: next });
                        }}
                        maxLength={220}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-sm"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1726] mb-1">Tema</label>
                    <select
                      value={quickQ.theme}
                      onChange={(e) => setQuickQ({ ...quickQ, theme: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs"
                    >
                      {BIBLE_THEMES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                      Dificuldade
                    </label>
                    <select
                      value={quickQ.difficulty}
                      onChange={(e) =>
                        setQuickQ({ ...quickQ, difficulty: e.target.value as DifficultyLevel })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs"
                    >
                      <option value="Fácil">Fácil</option>
                      <option value="Médio">Médio</option>
                      <option value="Difícil">Difícil</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                      Referência bíblica
                    </label>
                    <input
                      type="text"
                      value={quickQ.reference}
                      onChange={(e) => setQuickQ({ ...quickQ, reference: e.target.value })}
                      placeholder="Ex.: 1 Reis 18:36"
                      maxLength={120}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Explicação após resposta (opcional)
                  </label>
                  <input
                    type="text"
                    value={quickQ.explanation}
                    onChange={(e) => setQuickQ({ ...quickQ, explanation: e.target.value })}
                    placeholder="Comentário bíblico breve exibido na conferência."
                    maxLength={600}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs"
                  />
                </div>

                {quickQError && (
                  <p className="text-xs text-red-700 font-medium">{quickQError}</p>
                )}
                {quickQSuccess && (
                  <p className="text-xs text-emerald-700 font-medium">{quickQSuccess}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={addingQuickQ}
                    onClick={handleAddQuickQuestion}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E1726] text-white text-xs font-semibold hover:bg-[#1D3557] cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingQuickQ ? 'Adicionando...' : 'Adicionar pergunta ao desafio'}
                  </button>
                </div>
              </div>
            )}

            {allAvailableQuestions.length === 0 ? (
              <div className="p-5 rounded-lg border border-dashed border-[#CBD2DC] bg-[#F9FAFB] text-center text-xs text-[#5A6577]">
                Nenhuma pergunta no banco ainda. Use o botão &ldquo;Inserir nova pergunta agora&rdquo; acima para adicionar.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto border border-[#E2E6ED] rounded-lg divide-y divide-[#E2E6ED] bg-[#F9FAFB]">
                {allAvailableQuestions.map((q) => {
                  const checked = selectedQIds.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`flex items-start gap-3 p-3 text-sm cursor-pointer ${
                        checked ? 'bg-amber-50/70' : 'hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleQuestion(q.id)}
                        className="mt-1 accent-[#B87314]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs text-[#5A6577]">
                          {q.theme} · {q.difficulty} · até 1,00 pt
                          {q.reference ? ` · ${q.reference}` : ''}
                        </p>
                        <p className="font-medium text-[#0E1726] leading-snug">{q.statement}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-[#E2E6ED] text-sm font-medium text-[#5A6577] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#B87314] text-white text-sm font-semibold hover:bg-[#9A5E0D] cursor-pointer disabled:opacity-60"
            >
              {saving
                ? 'Salvando...'
                : editingId
                  ? 'Salvar alterações'
                  : isFutureSchedule && status === 'published'
                    ? 'Programar desafio'
                    : 'Salvar desafio'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="bg-white border border-[#E2E6ED] rounded-xl divide-y divide-[#E2E6ED]">
        {challenges.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5A6577]">
            Nenhum desafio programado ainda. Clique em &ldquo;Agendar desafio&rdquo; para inserir
            perguntas e escolher a data e hora de liberação.
          </div>
        ) : (
          challenges.map((c) => {
            const st = getDisplayStatus(c);
            return (
              <div
                key={c.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6577]">
                    <span className={`font-semibold ${st.color}`}>
                      {st.label}
                      {st.sub ? ` (${st.sub})` : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{c.theme}</span>
                    <span aria-hidden="true">·</span>
                    <span>{c.questionCount} perguntas</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">até {c.questionCount},00 pts</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#0E1726]">{c.title}</h3>
                  <p className="text-xs text-[#5A6577] tabular-nums">
                    {formatDateTimeBR(c.releaseAt)} até {formatDateTimeBR(c.closeAt)}
                  </p>
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {Array.from({ length: DAILY_QUESTION_COUNT }, (_, idx) => {
                      const filled = Boolean(c.questions[idx]);
                      return (
                        <span
                          key={idx}
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold tabular-nums border ${
                            filled
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-[#F9FAFB] border-dashed border-[#CBD2DC] text-[#5A6577]'
                          }`}
                        >
                          Q{idx + 1}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {c.status !== 'published' ? (
                    <button
                      type="button"
                      onClick={() => handleStatus(c, 'published')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Liberar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStatus(c, 'blocked')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-medium hover:bg-amber-100 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" /> Bloquear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    title="Editar desafio e horários"
                    className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-[#0E1726] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setConfirmDeleteAll(false);
                      setDeleteChallengeSubs(true);
                      setConfirmDeleteChallenge(c);
                    }}
                    title="Excluir questionário e recalcular pontuações"
                    className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
