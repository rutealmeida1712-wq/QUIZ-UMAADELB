import { useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, Clock, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  APP_TIMEZONE_LABEL,
  formatCountdownBR,
  formatDateTimeBR,
  getAcrePresetLocalValue,
  parseAcreLocalToIso,
  parseFriendlyError,
  toLocalInputValue,
} from '../../lib/firebase';
import { removeQuestion, saveChallenge, saveQuestion } from '../../lib/firestoreService';
import {
  BIBLE_THEMES,
  DAILY_QUESTION_COUNT,
  DAILY_WINDOW_MS,
  type AppSettings,
  type Challenge,
  type DifficultyLevel,
  type Question,
} from '../../types';

interface QuestionsPanelProps {
  questions: Question[];
  challenges: Challenge[];
  settings: AppSettings;
  onChanged: () => Promise<void>;
}

const emptyForm = (pts: number) => ({
  statement: '',
  options: ['', '', '', ''] as [string, string, string, string],
  correctIndex: 0,
  theme: BIBLE_THEMES[0] as string,
  difficulty: 'Fácil' as DifficultyLevel,
  points: pts,
  reference: '',
  explanation: '',
  releaseLocal: '',
  closeLocal: '',
  active: true,
});

export function QuestionsPanel({
  questions,
  challenges,
  settings,
  onChanged,
}: QuestionsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [themeFilter, setThemeFilter] = useState('Todos');
  const [form, setForm] = useState(() => emptyForm(settings.easyPoints));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [targetChallengeId, setTargetChallengeId] = useState<string>('');
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'simulado' | 'banco'>('simulado');
  const [activeSlotLabel, setActiveSlotLabel] = useState<string | null>(null);
  const [schedChallengeId, setSchedChallengeId] = useState<string | null>(null);
  const [schedReleaseLocal, setSchedReleaseLocal] = useState('');
  const [schedCloseLocal, setSchedCloseLocal] = useState('');
  const [savingSched, setSavingSched] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Map each question ID to the latest/active challenge that uses it (preferring published)
  const questionChallengeMap = new Map<string, Challenge>();
  challenges.forEach((c) => {
    c.questions.forEach((cq) => {
      const prev = questionChallengeMap.get(cq.id);
      const cScore = c.status === 'published' ? 2 : c.status === 'draft' ? 1 : 0;
      const pScore = prev
        ? prev.status === 'published'
          ? 2
          : prev.status === 'draft'
            ? 1
            : 0
        : -1;
      if (
        !prev ||
        cScore > pScore ||
        (cScore === pScore &&
          new Date(c.releaseAt).getTime() > new Date(prev.releaseAt).getTime())
      ) {
        questionChallengeMap.set(cq.id, c);
      }
    });
  });

  const publishedQuestionIds = new Set<string>();
  challenges.forEach((c) => {
    if (c.status === 'published') {
      c.questions.forEach((cq) => publishedQuestionIds.add(cq.id));
    }
  });
  const unlinkedQuestions = questions.filter((q) => !publishedQuestionIds.has(q.id));
  const openSlotChallenges = challenges
    .filter((c) => c.status !== 'blocked' && c.questions.length < DAILY_QUESTION_COUNT)
    .sort((a, b) => (a.status === 'published' ? -1 : 1) - (b.status === 'published' ? -1 : 1));

  const hasActiveClock =
    questions.some((q) => {
      const linked = questionChallengeMap.get(q.id);
      const release = linked?.releaseAt || q.releaseAt;
      const close = linked?.closeAt || q.closeAt;
      if (!release) return false;
      const rMs = new Date(release).getTime();
      const cMs = close ? new Date(close).getTime() : rMs + DAILY_WINDOW_MS;
      return rMs > nowMs || (nowMs >= rMs && nowMs <= cMs);
    }) || false;

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, hasActiveClock ? 1000 : 15000);
    return () => window.clearInterval(interval);
  }, [hasActiveClock]);

  function openNew(presetChallengeId?: string, slotNumber?: number) {
    const chosenId = presetChallengeId || openSlotChallenges[0]?.id || 'new';
    const targetCh = challenges.find((c) => c.id === chosenId);
    const nextForm = emptyForm(1);
    if (targetCh?.releaseAt) {
      nextForm.releaseLocal = toLocalInputValue(targetCh.releaseAt);
      nextForm.closeLocal = targetCh.closeAt ? toLocalInputValue(targetCh.closeAt) : '';
      nextForm.theme = targetCh.theme;
    }
    setEditingId(null);
    setForm(nextForm);
    setTargetChallengeId(chosenId);
    setActiveSlotLabel(
      slotNumber && targetCh
        ? `Questão ${slotNumber} de ${DAILY_QUESTION_COUNT} — ${targetCh.title}`
        : slotNumber
          ? `Questão ${slotNumber} de ${DAILY_QUESTION_COUNT}`
          : null
    );
    setError(null);
    setShowForm(true);
  }

  function openEdit(q: Question, presetChallengeId?: string, slotNumber?: number) {
    const linked =
      (presetChallengeId ? challenges.find((c) => c.id === presetChallengeId) : undefined) ||
      questionChallengeMap.get(q.id);
    const rel = q.releaseAt || linked?.releaseAt || '';
    const cls = q.closeAt || linked?.closeAt || '';
    setEditingId(q.id);
    setForm({
      statement: q.statement,
      options: [...q.options] as [string, string, string, string],
      correctIndex: q.correctIndex,
      theme: q.theme,
      difficulty: q.difficulty,
      points: 1,
      reference: q.reference || '',
      explanation: q.explanation || '',
      releaseLocal: rel ? toLocalInputValue(rel) : '',
      closeLocal: cls ? toLocalInputValue(cls) : '',
      active: q.active,
    });
    setTargetChallengeId(linked ? linked.id : '');
    setActiveSlotLabel(
      slotNumber && linked
        ? `Questão ${slotNumber} de ${DAILY_QUESTION_COUNT} — ${linked.title}`
        : null
    );
    setError(null);
    setShowForm(true);
  }

  function handleDifficultyChange(diff: DifficultyLevel) {
    setForm((prev) => ({ ...prev, difficulty: diff, points: 1 }));
  }

  function applyReleasePreset(mode: 'now' | 'today19' | 'tomorrow08' | 'tomorrow19' | 'clear') {
    if (mode === 'clear') {
      setForm((prev) => ({ ...prev, releaseLocal: '', closeLocal: '' }));
      return;
    }
    const startLocal = getAcrePresetLocalValue(mode);
    const startIso = parseAcreLocalToIso(startLocal);
    const end = new Date(new Date(startIso).getTime() + DAILY_WINDOW_MS);
    setForm((prev) => ({
      ...prev,
      releaseLocal: startLocal,
      closeLocal: toLocalInputValue(end.toISOString()),
    }));
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.statement.trim().length < 5) {
      setError('Digite o enunciado da pergunta.');
      return;
    }
    if (form.options.some((o) => o.trim().length === 0)) {
      setError('Preencha todas as 4 alternativas.');
      return;
    }

    let releaseIso = '';
    let closeIso = '';
    if (form.releaseLocal) {
      releaseIso = parseAcreLocalToIso(form.releaseLocal);
      if (!releaseIso) {
        setError('Data/horário de liberação inválido.');
        return;
      }
      if (form.closeLocal) {
        closeIso = parseAcreLocalToIso(form.closeLocal);
        if (!closeIso || new Date(closeIso).getTime() <= new Date(releaseIso).getTime()) {
          setError('A data de encerramento deve ser posterior à liberação.');
          return;
        }
      } else {
        closeIso = new Date(new Date(releaseIso).getTime() + DAILY_WINDOW_MS).toISOString();
      }
    }

    setSaving(true);
    try {
      const savedId = await saveQuestion(
        {
          statement: form.statement,
          options: form.options,
          correctIndex: form.correctIndex,
          theme: form.theme,
          difficulty: form.difficulty,
          points: 1,
          reference: form.reference,
          explanation: form.explanation,
          releaseAt: releaseIso,
          closeAt: closeIso,
          active: form.active,
        },
        editingId || undefined
      );

      // If admin selected a challenge (or "new"), publish/attach immediately so users see it!
      if (targetChallengeId) {
        const snapshot = {
          id: savedId,
          statement: form.statement.trim(),
          options: form.options.map((o) => o.trim()) as [string, string, string, string],
          correctIndex: form.correctIndex,
          theme: form.theme,
          difficulty: form.difficulty,
          points: 1,
          reference: form.reference.trim(),
          explanation: form.explanation.trim(),
        };
        const nowIso = new Date().toISOString();
        const defaultCloseIso = new Date(Date.now() + DAILY_WINDOW_MS).toISOString();
        if (targetChallengeId === 'new') {
          await saveChallenge({
            title: `Desafio Diário – ${form.theme}`,
            description: 'Responda dentro de 24 horas. Cada questão vale até 1,00 ponto.',
            theme: form.theme,
            status: 'published',
            releaseAt: releaseIso || nowIso,
            closeAt: closeIso || defaultCloseIso,
            showCorrectAnswers: settings.defaultShowAnswers,
            showExplanation: true,
            questions: [snapshot],
          });
          setNotice('Pergunta salva e publicada em um novo desafio visível para os usuários.');
        } else {
          const target = challenges.find((c) => c.id === targetChallengeId);
          if (target) {
            const existsIdx = target.questions.findIndex((cq) => cq.id === savedId);
            const nextQuestions =
              existsIdx >= 0
                ? target.questions.map((cq, i) => (i === existsIdx ? snapshot : cq))
                : target.questions.length < DAILY_QUESTION_COUNT
                  ? [...target.questions, snapshot]
                  : target.questions;
            await saveChallenge(
              {
                title: target.title,
                description: target.description || '',
                theme: target.theme,
                status: target.status === 'draft' ? 'published' : target.status,
                releaseAt: target.releaseAt,
                closeAt: target.closeAt,
                showCorrectAnswers: target.showCorrectAnswers,
                showExplanation: target.showExplanation,
                questions: nextQuestions,
              },
              target.id
            );
            setNotice(`Pergunta salva e vinculada ao desafio "${target.title}".`);
          }
        }
        window.setTimeout(() => setNotice(null), 5000);
      }

      setShowForm(false);
      setEditingId(null);
      setActiveSlotLabel(null);
      await onChanged();
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishUnlinked() {
    if (unlinkedQuestions.length === 0) return;
    setPublishing(true);
    setError(null);
    try {
      const batchQs = unlinkedQuestions.slice(0, DAILY_QUESTION_COUNT);
      const scheduled = batchQs.find((q) => q.releaseAt);
      const nowIso = new Date().toISOString();
      const releaseAt = scheduled?.releaseAt || nowIso;
      const closeAt =
        scheduled?.closeAt ||
        new Date(new Date(releaseAt).getTime() + DAILY_WINDOW_MS).toISOString();
      const dayLabel = formatDateTimeBR(releaseAt).split(',')[0] || 'Hoje';

      await saveChallenge({
        title: `Desafio Diário (${dayLabel})`,
        description:
          'Responda dentro do prazo de 24 horas. Cada questão vale até 1,00 ponto conforme a rapidez.',
        theme: batchQs[0].theme,
        status: 'published',
        releaseAt,
        closeAt,
        showCorrectAnswers: settings.defaultShowAnswers,
        showExplanation: true,
        questions: batchQs.map((q) => ({
          id: q.id,
          statement: q.statement,
          options: q.options,
          correctIndex: q.correctIndex,
          theme: q.theme,
          difficulty: q.difficulty,
          points: 1,
          reference: q.reference || '',
          explanation: q.explanation || '',
        })),
      });
      await onChanged();
      setNotice(
        `${batchQs.length} pergunta(s) publicada(s) com sucesso para os usuários (libera em ${formatDateTimeBR(releaseAt)}).`
      );
      window.setTimeout(() => setNotice(null), 5000);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete(q: Question) {
    setError(null);
    try {
      await removeQuestion(q.id);
      setConfirmDeleteId(null);
      await onChanged();
    } catch (err) {
      setError(parseFriendlyError(err));
    }
  }

  function openInlineSchedule(ch: Challenge) {
    setError(null);
    setSchedChallengeId(ch.id);
    setSchedReleaseLocal(toLocalInputValue(ch.releaseAt));
    setSchedCloseLocal(toLocalInputValue(ch.closeAt));
  }

  async function handleSaveInlineSchedule(ch: Challenge) {
    setError(null);
    const releaseIso = parseAcreLocalToIso(schedReleaseLocal);
    if (!releaseIso) {
      setError('Informe uma data e horário válidos para liberação.');
      return;
    }
    const closeIso = schedCloseLocal
      ? parseAcreLocalToIso(schedCloseLocal)
      : new Date(new Date(releaseIso).getTime() + DAILY_WINDOW_MS).toISOString();
    if (!closeIso || new Date(closeIso).getTime() <= new Date(releaseIso).getTime()) {
      setError('O encerramento deve ser posterior à liberação.');
      return;
    }
    setSavingSched(true);
    try {
      await saveChallenge(
        {
          title: ch.title,
          description: ch.description || '',
          theme: ch.theme,
          status: ch.status === 'draft' ? 'published' : ch.status,
          releaseAt: releaseIso,
          closeAt: closeIso,
          showCorrectAnswers: ch.showCorrectAnswers,
          showExplanation: ch.showExplanation,
          questions: ch.questions,
        },
        ch.id
      );
      setSchedChallengeId(null);
      await onChanged();
      setNotice(
        `Horário de liberação de "${ch.title}" atualizado: ${formatDateTimeBR(releaseIso)} até ${formatDateTimeBR(closeIso)}.`
      );
      window.setTimeout(() => setNotice(null), 5000);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setSavingSched(false);
    }
  }

  const getQuestionScheduleInfo = (q: Question) => {
    const linked = questionChallengeMap.get(q.id);
    const releaseAt = linked?.releaseAt || q.releaseAt || '';
    const closeAt = linked?.closeAt || q.closeAt || '';
    if (!releaseAt) {
      return {
        state: 'none' as const,
        label: 'Sem data de liberação definida',
        releaseAt: '',
        closeAt: '',
        challengeTitle: '',
      };
    }
    const rMs = new Date(releaseAt).getTime();
    const cMs = closeAt ? new Date(closeAt).getTime() : rMs + DAILY_WINDOW_MS;
    const challengeTitle = linked?.title || '';
    if (linked?.status === 'blocked') {
      return {
        state: 'blocked' as const,
        label: 'Bloqueada pelo administrador',
        releaseAt,
        closeAt: closeAt || new Date(cMs).toISOString(),
        challengeTitle,
      };
    }
    if (linked?.status === 'draft') {
      return {
        state: 'draft' as const,
        label: 'Em rascunho',
        releaseAt,
        closeAt: closeAt || new Date(cMs).toISOString(),
        challengeTitle,
      };
    }
    if (nowMs < rMs) {
      return {
        state: 'upcoming' as const,
        label: `Agendada (libera em ${formatCountdownBR(releaseAt, nowMs)})`,
        releaseAt,
        closeAt: closeAt || new Date(cMs).toISOString(),
        challengeTitle,
      };
    }
    if (nowMs > cMs) {
      return {
        state: 'closed' as const,
        label: 'Bloqueada (prazo 24h encerrado)',
        releaseAt,
        closeAt: closeAt || new Date(cMs).toISOString(),
        challengeTitle,
      };
    }
    return {
      state: 'open' as const,
      label: `Liberada agora (bloqueia em ${formatCountdownBR(closeAt || new Date(cMs).toISOString(), nowMs)})`,
      releaseAt,
      closeAt: closeAt || new Date(cMs).toISOString(),
      challengeTitle,
    };
  };

  const filtered =
    themeFilter === 'Todos'
      ? questions
      : questions.filter((q) => q.theme === themeFilter);

  const formReleaseIso = parseAcreLocalToIso(form.releaseLocal);
  const formCloseIso = parseAcreLocalToIso(form.closeLocal);
  const formReleaseMs = formReleaseIso ? new Date(formReleaseIso).getTime() : NaN;
  const formCloseMs = formCloseIso ? new Date(formCloseIso).getTime() : NaN;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0E1726]">
            Perguntas por Simulado ({DAILY_QUESTION_COUNT} questões)
          </h2>
          <p className="text-sm text-[#5A6577]">
            Organize {DAILY_QUESTION_COUNT} questões numeradas (Questão 1 a {DAILY_QUESTION_COUNT})
            por simulado com data e horário de liberação.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNew()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nova questão
        </button>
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

      {unlinkedQuestions.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-amber-950">
              {unlinkedQuestions.length} pergunta(s) ainda não está(ão) visível(is) para os usuários
            </p>
            <p className="text-xs text-amber-900">
              Para aparecer aos participantes, a pergunta precisa estar dentro de um desafio
              publicado.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePublishUnlinked}
            disabled={publishing}
            className="px-4 py-2 rounded-lg bg-[#B87314] text-white text-xs font-semibold hover:bg-[#9A5E0D] shrink-0 cursor-pointer disabled:opacity-60"
          >
            {publishing
              ? 'Publicando...'
              : `Publicar ${Math.min(unlinkedQuestions.length, DAILY_QUESTION_COUNT)} para os usuários`}
          </button>
        </div>
      )}

      {/* View Toggle + Theme Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg self-start">
          <button
            type="button"
            onClick={() => setViewMode('simulado')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
              viewMode === 'simulado'
                ? 'bg-white text-[#0E1726] shadow-sm'
                : 'text-[#5A6577] hover:text-[#0E1726]'
            }`}
          >
            Por simulado (Questão 1 a {DAILY_QUESTION_COUNT})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('banco')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
              viewMode === 'banco'
                ? 'bg-white text-[#0E1726] shadow-sm'
                : 'text-[#5A6577] hover:text-[#0E1726]'
            }`}
          >
            Todas ({questions.length})
          </button>
        </div>

        {viewMode === 'banco' && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setThemeFilter('Todos')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                themeFilter === 'Todos'
                  ? 'bg-[#0E1726] text-white'
                  : 'bg-white border border-[#E2E6ED] text-[#5A6577]'
              }`}
            >
              Todos
            </button>
            {BIBLE_THEMES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setThemeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  themeFilter === t
                    ? 'bg-[#0E1726] text-white'
                    : 'bg-white border border-[#E2E6ED] text-[#5A6577]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              {activeSlotLabel && (
                <p className="text-[11px] font-mono font-bold uppercase tracking-[0.08em] text-[#B87314]">
                  {activeSlotLabel}
                </p>
              )}
              <h3 className="font-display text-lg font-bold text-[#0E1726]">
                {editingId ? 'Editar questão' : 'Cadastrar nova questão'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setActiveSlotLabel(null);
              }}
              className="p-1.5 rounded-lg text-[#5A6577] hover:bg-[#F4F5F7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0E1726] mb-1">
              Enunciado
            </label>
            <textarea
              value={form.statement}
              onChange={(e) => setForm({ ...form, statement: e.target.value })}
              rows={3}
              maxLength={600}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm focus:outline-none focus:ring-2 focus:ring-[#B87314]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {form.options.map((opt, idx) => (
              <div key={idx}>
                <label className="flex items-center justify-between text-xs font-semibold text-[#0E1726] mb-1">
                  <span>Alternativa {String.fromCharCode(65 + idx)}</span>
                  <span className="inline-flex items-center gap-1 font-normal text-[#5A6577]">
                    <input
                      type="radio"
                      name="correctIndex"
                      checked={form.correctIndex === idx}
                      onChange={() => setForm({ ...form, correctIndex: idx })}
                      className="accent-[#B87314]"
                    />
                    Correta
                  </span>
                </label>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...form.options] as [string, string, string, string];
                    next[idx] = e.target.value;
                    setForm({ ...form, options: next });
                  }}
                  maxLength={220}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm focus:outline-none focus:ring-2 focus:ring-[#B87314]"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">Tema</label>
              <select
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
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
                Dificuldade (até 1,00 pt por velocidade)
              </label>
              <select
                value={form.difficulty}
                onChange={(e) => handleDifficultyChange(e.target.value as DifficultyLevel)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              >
                <option value="Fácil">Fácil</option>
                <option value="Médio">Médio</option>
                <option value="Difícil">Difícil</option>
              </select>
            </div>
          </div>

          {/* Schedule Release Date/Time Box */}
          <div className="rounded-xl border border-[#E2E6ED] bg-[#F9FAFB] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#B87314]" />
                <p className="text-sm font-bold text-[#0E1726]">
                  Data e horário para liberar
                </p>
              </div>
              <span className="text-xs font-semibold text-[#9A5E0D]">
                {APP_TIMEZONE_LABEL}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                  Liberar em (data e hora - AC)
                </label>
                <input
                  type="datetime-local"
                  value={form.releaseLocal}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (!nextVal) {
                      setForm({ ...form, releaseLocal: '', closeLocal: '' });
                      return;
                    }
                    const startIso = parseAcreLocalToIso(nextVal);
                    const nextClose = startIso
                      ? toLocalInputValue(
                          new Date(new Date(startIso).getTime() + DAILY_WINDOW_MS).toISOString()
                        )
                      : form.closeLocal;
                    setForm({ ...form, releaseLocal: nextVal, closeLocal: nextClose });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                  Encerrar em (+24h automático)
                </label>
                <input
                  type="datetime-local"
                  value={form.closeLocal}
                  onChange={(e) => setForm({ ...form, closeLocal: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[#5A6577] font-medium">Atalhos:</span>
              {(
                [
                  { id: 'now', label: 'Agora' },
                  { id: 'today19', label: 'Hoje 19h' },
                  { id: 'tomorrow08', label: 'Amanhã 08h' },
                  { id: 'tomorrow19', label: 'Amanhã 19h' },
                  { id: 'clear', label: 'Limpar' },
                ] as const
              ).map((p) => (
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

            {Number.isFinite(formReleaseMs) && (
              <p className="text-xs text-[#9A5E0D] tabular-nums inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                Liberação: {formatDateTimeBR(new Date(formReleaseMs).toISOString())}
                {Number.isFinite(formCloseMs)
                  ? ` até ${formatDateTimeBR(new Date(formCloseMs).toISOString())}`
                  : ''}
              </p>
            )}

            <div className="pt-2 border-t border-[#E2E6ED]">
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Publicar para os usuários em
              </label>
              <select
                value={targetChallengeId}
                onChange={(e) => setTargetChallengeId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs"
              >
                <option value="">Salvar apenas no banco (ainda invisível aos usuários)</option>
                <option value="new">Criar e publicar novo desafio diário agora</option>
                {challenges.map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                    disabled={
                      c.questions.length >= DAILY_QUESTION_COUNT &&
                      !c.questions.some((cq) => cq.id === editingId)
                    }
                  >
                    {c.title} ({c.questions.length}/{DAILY_QUESTION_COUNT} perguntas ·{' '}
                    {c.status === 'published' ? 'publicado' : 'rascunho'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Referência bíblica
              </label>
              <input
                type="text"
                value={form.reference}
                onChange={(e) => setForm({ ...form, reference: e.target.value })}
                placeholder="Ex.: Efésios 6:17"
                maxLength={120}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Explicação após resposta
              </label>
              <input
                type="text"
                value={form.explanation}
                onChange={(e) => setForm({ ...form, explanation: e.target.value })}
                placeholder="Comentário bíblico breve"
                maxLength={600}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              />
            </div>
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
              {saving ? 'Salvando...' : 'Salvar pergunta'}
            </button>
          </div>
        </form>
      )}

      {error && !showForm && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* View 1: Grouped by Simulado with explicit Questão 1..10 slots */}
      {viewMode === 'simulado' ? (
        <div className="space-y-6">
          {challenges.length === 0 ? (
            <div className="bg-white border border-[#E2E6ED] rounded-xl p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-[#0E1726]">
                Nenhum simulado criado ainda.
              </p>
              <p className="text-xs text-[#5A6577] max-w-md mx-auto">
                Clique abaixo para cadastrar a Questão 1 e criar automaticamente o primeiro simulado
                de {DAILY_QUESTION_COUNT} questões.
              </p>
              <button
                type="button"
                onClick={() => openNew('new', 1)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#B87314] text-white text-xs font-semibold hover:bg-[#9A5E0D] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Cadastrar Questão 1
              </button>
            </div>
          ) : (
            challenges.map((ch) => {
              const slots = Array.from({ length: DAILY_QUESTION_COUNT }, (_, i) => i);
              const qById = new Map(questions.map((q) => [q.id, q]));
              const chStatusLabel =
                ch.status === 'published'
                  ? nowMs < new Date(ch.releaseAt).getTime()
                    ? 'Agendado'
                    : nowMs > new Date(ch.closeAt).getTime()
                      ? 'Encerrado (24h)'
                      : 'Liberado agora'
                  : ch.status === 'draft'
                    ? 'Rascunho'
                    : 'Bloqueado';
              const chStatusColor =
                ch.status === 'published'
                  ? nowMs < new Date(ch.releaseAt).getTime()
                    ? 'text-[#B87314]'
                    : nowMs > new Date(ch.closeAt).getTime()
                      ? 'text-[#5A6577]'
                      : 'text-emerald-700'
                  : 'text-red-700';

              return (
                <div
                  key={ch.id}
                  className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden"
                >
                  <div className="p-5 bg-[#F8F9FA] border-b border-[#E2E6ED] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6577] tabular-nums">
                          <span className={`font-semibold ${chStatusColor}`}>
                            {chStatusLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ch.theme}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#0E1726]">
                            {ch.questions.length}/{DAILY_QUESTION_COUNT} questões
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-[#0E1726]">
                          {ch.title}
                        </h3>
                        <p className="text-xs text-[#5A6577] tabular-nums inline-flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5 text-[#B87314] shrink-0" />
                          Libera: {formatDateTimeBR(ch.releaseAt)} até {formatDateTimeBR(ch.closeAt)}
                        </p>
                      </div>

                      {ch.questions.length < DAILY_QUESTION_COUNT && (
                        <button
                          type="button"
                          onClick={() => openNew(ch.id, ch.questions.length + 1)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E1726] text-white text-xs font-semibold hover:bg-[#1D3557] shrink-0 self-start sm:self-auto cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Adicionar Questão {ch.questions.length + 1}
                        </button>
                      )}
                    </div>

                    {/* 1–10 numbered slot overview */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {slots.map((idx) => {
                        const filled = Boolean(ch.questions[idx]);
                        return (
                          <span
                            key={idx}
                            title={
                              filled
                                ? `Questão ${idx + 1} preenchida`
                                : `Questão ${idx + 1} vazia`
                            }
                            className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold tabular-nums border ${
                              filled
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                : 'bg-white border-dashed border-[#CBD2DC] text-[#5A6577]'
                            }`}
                          >
                            Q{idx + 1}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="divide-y divide-[#E2E6ED]">
                    {slots.map((idx) => {
                      const snap = ch.questions[idx];
                      const fullQ = snap ? qById.get(snap.id) : undefined;
                      const slotNum = idx + 1;

                      if (!snap) {
                        return (
                          <div
                            key={idx}
                            className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FCFDFE]"
                          >
                            <div className="flex items-center gap-3">
                              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-dashed border-[#CBD2DC] font-mono text-xs font-bold text-[#5A6577] tabular-nums shrink-0">
                                {slotNum}
                              </span>
                              <p className="text-xs text-[#5A6577]">
                                <strong className="text-[#0E1726]">Questão {slotNum}</strong> —
                                aguardando cadastro
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openNew(ch.id, slotNum)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E6ED] bg-white text-xs font-medium text-[#0E1726] hover:border-[#B87314] hover:text-[#9A5E0D] shrink-0 self-start sm:self-auto cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Adicionar Questão {slotNum}
                            </button>
                          </div>
                        );
                      }

                      const editableQ: Question = fullQ || {
                        id: snap.id,
                        statement: snap.statement,
                        options: snap.options,
                        correctIndex: snap.correctIndex,
                        theme: snap.theme,
                        difficulty: snap.difficulty,
                        points: 1,
                        reference: snap.reference || '',
                        explanation: snap.explanation || '',
                        releaseAt: ch.releaseAt,
                        closeAt: ch.closeAt,
                        active: true,
                        createdBy: ch.createdBy,
                      };
                      const isConfirmingDel = confirmDeleteId === snap.id;

                      return (
                        <div key={`${ch.id}-${snap.id}-${idx}`} className="p-5 space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0E1726] text-white font-mono text-xs font-bold tabular-nums shrink-0 mt-0.5">
                                {slotNum}
                              </span>
                              <div className="space-y-1 min-w-0">
                                <p className="text-xs text-[#5A6577]">
                                  <strong className="text-[#B87314]">Questão {slotNum}</strong> ·{' '}
                                  {snap.theme} · {snap.difficulty} · até 1,00 pt
                                  {snap.reference ? ` · ${snap.reference}` : ''}
                                </p>
                                <p className="text-sm font-semibold text-[#0E1726]">
                                  {snap.statement}
                                </p>
                                <p className="text-xs text-emerald-700">
                                  Correta ({String.fromCharCode(65 + snap.correctIndex)}):{' '}
                                  {snap.options[snap.correctIndex]}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEdit(editableQ, ch.id, slotNum)}
                                title={`Editar Questão ${slotNum}`}
                                className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-[#0E1726] hover:bg-[#F4F5F7] cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              {fullQ && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteId(isConfirmingDel ? null : fullQ.id)
                                  }
                                  title={`Excluir Questão ${slotNum} do banco`}
                                  className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {isConfirmingDel && fullQ && (
                            <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900">
                              <span>
                                Confirmar exclusão da <strong>Questão {slotNum}</strong> do banco?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-3 py-1 rounded bg-white border border-red-200 text-[#5A6577] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(fullQ)}
                                  className="px-3 py-1 rounded bg-red-700 text-white font-semibold cursor-pointer"
                                >
                                  Excluir
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Release Date & Time Footer right after Questão 10 */}
                  <div className="p-5 bg-amber-50/60 border-t border-amber-200 space-y-3">
                    {schedChallengeId === ch.id ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#0E1726] inline-flex items-center gap-1.5">
                            <CalendarClock className="w-4 h-4 text-[#B87314]" />
                            Definir data e horário para liberar ({APP_TIMEZONE_LABEL})
                          </p>
                          <button
                            type="button"
                            onClick={() => setSchedChallengeId(null)}
                            className="p-1 text-[#5A6577] hover:text-[#0E1726] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                              Liberar em (AC)
                            </label>
                            <input
                              type="datetime-local"
                              value={schedReleaseLocal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSchedReleaseLocal(val);
                                const startIso = parseAcreLocalToIso(val);
                                if (startIso) {
                                  setSchedCloseLocal(
                                    toLocalInputValue(
                                      new Date(
                                        new Date(startIso).getTime() + DAILY_WINDOW_MS
                                      ).toISOString()
                                    )
                                  );
                                }
                              }}
                              className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                              Bloqueia em (+24h automático)
                            </label>
                            <input
                              type="datetime-local"
                              value={schedCloseLocal}
                              onChange={(e) => setSchedCloseLocal(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-xs font-mono"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {(
                              [
                                { id: 'now', label: 'Agora' },
                                { id: 'today19', label: 'Hoje 19h' },
                                { id: 'tomorrow08', label: 'Amanhã 08h' },
                                { id: 'tomorrow19', label: 'Amanhã 19h' },
                              ] as const
                            ).map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  const startLocal = getAcrePresetLocalValue(p.id);
                                  const startIso = parseAcreLocalToIso(startLocal);
                                  const end = new Date(
                                    new Date(startIso).getTime() + DAILY_WINDOW_MS
                                  );
                                  setSchedReleaseLocal(startLocal);
                                  setSchedCloseLocal(toLocalInputValue(end.toISOString()));
                                }}
                                className="px-2.5 py-1 rounded-md bg-white border border-[#E2E6ED] text-[#0E1726] hover:border-[#B87314] cursor-pointer"
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            disabled={savingSched}
                            onClick={() => handleSaveInlineSchedule(ch)}
                            className="px-4 py-2 rounded-lg bg-[#B87314] text-white text-xs font-semibold hover:bg-[#9A5E0D] cursor-pointer disabled:opacity-60"
                          >
                            {savingSched ? 'Salvando...' : 'Salvar data e horário'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5 tabular-nums">
                          <p className="text-xs font-bold text-[#9A5E0D] inline-flex items-center gap-1.5">
                            <CalendarClock className="w-4 h-4 shrink-0" />
                            Data e horário para liberar este simulado ({ch.questions.length}/
                            {DAILY_QUESTION_COUNT} questões)
                          </p>
                          <p className="text-xs text-[#0E1726]">
                            <strong>Libera em:</strong> {formatDateTimeBR(ch.releaseAt)} ·{' '}
                            <strong>Bloqueia em:</strong> {formatDateTimeBR(ch.closeAt)}
                            {nowMs < new Date(ch.releaseAt).getTime() && (
                              <span className="text-[#9A5E0D] font-semibold">
                                {' '}
                                (falta {formatCountdownBR(ch.releaseAt, nowMs)})
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#5A6577]">{APP_TIMEZONE_LABEL}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openInlineSchedule(ch)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-[#9A5E0D] hover:bg-amber-100 shrink-0 self-start sm:self-auto cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          Alterar data e horário
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Unlinked questions not yet placed inside any simulado */}
          {(() => {
            const anyChallengeIds = new Set<string>();
            challenges.forEach((c) => c.questions.forEach((cq) => anyChallengeIds.add(cq.id)));
            const orphanQs = questions.filter((q) => !anyChallengeIds.has(q.id));
            if (orphanQs.length === 0) return null;
            return (
              <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
                <div className="p-5 bg-amber-50/60 border-b border-[#E2E6ED]">
                  <h3 className="font-display text-base font-bold text-[#0E1726]">
                    Outras perguntas no banco ({orphanQs.length})
                  </h3>
                  <p className="text-xs text-[#5A6577]">
                    Perguntas ainda não vinculadas a nenhum simulado.
                  </p>
                </div>
                <div className="divide-y divide-[#E2E6ED]">
                  {orphanQs.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#F4F5F7] text-[#0E1726] font-mono text-xs font-bold tabular-nums shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs text-[#5A6577]">
                            {q.theme} · {q.difficulty} · até 1,00 pt
                          </p>
                          <p className="text-sm font-semibold text-[#0E1726]">{q.statement}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEdit(q)}
                        className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-[#0E1726] shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        /* View 2: Full flat question bank with sequential numbering */
        <div className="bg-white border border-[#E2E6ED] rounded-xl divide-y divide-[#E2E6ED]">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5A6577]">
              Nenhuma pergunta cadastrada neste filtro.
            </div>
          ) : (
            filtered.map((q, idx) => {
              const sched = getQuestionScheduleInfo(q);
              const schedColor =
                sched.state === 'open'
                  ? 'text-emerald-700'
                  : sched.state === 'upcoming'
                    ? 'text-[#B87314]'
                    : sched.state === 'blocked' || sched.state === 'closed'
                      ? 'text-red-700'
                      : 'text-[#5A6577]';
              const isConfirmingDel = confirmDeleteId === q.id;
              return (
                <div key={q.id} className="p-5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0E1726] text-white font-mono text-xs font-bold tabular-nums shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="space-y-1.5 min-w-0">
                        <p className="text-xs text-[#5A6577]">
                          <strong className="text-[#B87314]">Questão {idx + 1}</strong> · {q.theme}{' '}
                          · {q.difficulty} · até 1,00 pt
                          {q.reference ? ` · ${q.reference}` : ''}
                        </p>
                        <p className="text-sm font-semibold text-[#0E1726]">{q.statement}</p>
                        <p className="text-xs text-emerald-700">
                          Correta ({String.fromCharCode(65 + q.correctIndex)}):{' '}
                          {q.options[q.correctIndex]}
                        </p>

                        {/* Visible release date/time line */}
                        <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${schedColor}`}
                          >
                            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                            {sched.label}
                          </span>
                          {sched.releaseAt && (
                            <span className="text-[#5A6577]">
                              · Libera:{' '}
                              <strong className="text-[#0E1726]">
                                {formatDateTimeBR(sched.releaseAt)}
                              </strong>
                              {sched.closeAt ? ` até ${formatDateTimeBR(sched.closeAt)}` : ''}
                            </span>
                          )}
                          {sched.challengeTitle && (
                            <span className="text-[#5A6577]">
                              · Simulado: {sched.challengeTitle}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(q)}
                        title="Editar pergunta e horário de liberação"
                        className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-[#0E1726] hover:bg-[#F4F5F7] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(isConfirmingDel ? null : q.id)}
                        title="Excluir pergunta"
                        className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isConfirmingDel && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900">
                      <span>Confirmar exclusão desta pergunta?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1 rounded bg-white border border-red-200 text-[#5A6577] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(q)}
                          className="px-3 py-1 rounded bg-red-700 text-white font-semibold cursor-pointer"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
