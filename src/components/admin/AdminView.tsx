import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Database,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { formatPoints, formatShortDateBR, parseFriendlyError } from '../../lib/firebase';
import {
  adminRecalculateLeaderboard,
  adminResetLeaderboardScores,
  fetchAllQuestions,
  fetchAllSubmissions,
  fetchAllUsers,
  fetchAnnouncements,
  fetchChallenges,
  fetchLeaderboard,
  removeAnnouncement,
  saveAnnouncement,
  saveAppSettings,
  seedInitialContent,
  subscribeAllUsers,
} from '../../lib/firestoreService';
import { ArtStudioView } from '../ArtStudioView';
import { ChallengesPanel } from './ChallengesPanel';
import { QuestionsPanel } from './QuestionsPanel';
import { ScoreEditorCard, type ScoreEditorTarget } from './ScoreEditorCard';
import { UsersPanel } from './UsersPanel';
import {
  isUserCurrentlyOnline,
  type Announcement,
  type AnnouncementCategory,
  type Challenge,
  type LeaderboardEntry,
  type Question,
  type ShowAnswersPolicy,
  type Submission,
  type UserProfile,
} from '../../types';

type AdminTab =
  | 'geral'
  | 'desafios'
  | 'perguntas'
  | 'usuarios'
  | 'respostas'
  | 'ranking'
  | 'avisos'
  | 'estudio'
  | 'config';

interface AdminViewProps {
  onPublicDataChanged: () => Promise<void>;
}

export function AdminView({ onPublicDataChanged }: AdminViewProps) {
  const { profile, settings, refreshSettings } = useAuth();
  const [tab, setTab] = useState<AdminTab>('geral');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  // Announcement form state
  const [avTitle, setAvTitle] = useState('');
  const [avBody, setAvBody] = useState('');
  const [avCat, setAvCat] = useState<AnnouncementCategory>('Geral');
  const [avPinned, setAvPinned] = useState(false);

  // Settings form state
  const [cfg, setCfg] = useState({
    orgName: settings.orgName,
    orgSubtitle: settings.orgSubtitle || '',
    slogan: settings.slogan,
    verseText: settings.verseText || '',
    verseRef: settings.verseRef || '',
    easyPoints: settings.easyPoints,
    mediumPoints: settings.mediumPoints,
    hardPoints: settings.hardPoints,
    defaultShowAnswers: settings.defaultShowAnswers as ShowAnswersPolicy,
    registrationOpen: settings.registrationOpen,
  });

  const [busyAction, setBusyAction] = useState(false);
  const [filterSubChallenge, setFilterSubChallenge] = useState('todos');
  const [editingScore, setEditingScore] = useState<ScoreEditorTarget | null>(null);
  const [confirmResetRanking, setConfirmResetRanking] = useState(false);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, q, c, s, l, a] = await Promise.all([
        fetchAllUsers(),
        fetchAllQuestions(),
        fetchChallenges(true),
        fetchAllSubmissions(),
        fetchLeaderboard(true),
        fetchAnnouncements(true),
      ]);
      setUsers(u);
      setQuestions(q);
      setChallenges(c);
      setSubmissions(s);
      setLeaderboard(l);
      setAnnouncements(a);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time subscription for users' online status & last seen timestamp
  useEffect(() => {
    const unsubscribe = subscribeAllUsers((liveUsers) => {
      setUsers(liveUsers);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    setCfg({
      orgName: settings.orgName,
      orgSubtitle: settings.orgSubtitle || '',
      slogan: settings.slogan,
      verseText: settings.verseText || '',
      verseRef: settings.verseRef || '',
      easyPoints: settings.easyPoints,
      mediumPoints: settings.mediumPoints,
      hardPoints: settings.hardPoints,
      defaultShowAnswers: settings.defaultShowAnswers,
      registrationOpen: settings.registrationOpen,
    });
  }, [settings]);

  const syncAfterChange = async () => {
    await Promise.all([loadAll(), onPublicDataChanged()]);
  };

  async function handleSeed() {
    if (!profile) return;
    setBusyAction(true);
    setError(null);
    try {
      await seedInitialContent(profile);
      await refreshSettings();
      await syncAfterChange();
      flash('Perguntas, desafios e avisos iniciais carregados com sucesso.');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveAnnouncement(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusyAction(true);
    setError(null);
    try {
      await saveAnnouncement(
        {
          title: avTitle,
          body: avBody,
          category: avCat,
          pinned: avPinned,
          published: true,
        },
        { uid: profile.uid, displayName: profile.displayName }
      );
      setAvTitle('');
      setAvBody('');
      setAvPinned(false);
      await syncAfterChange();
      flash('Aviso publicado.');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setBusyAction(true);
    setError(null);
    try {
      await saveAppSettings(cfg);
      await refreshSettings();
      flash('Configurações salvas.');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRecalculateRanking() {
    setBusyAction(true);
    setError(null);
    try {
      const count = await adminRecalculateLeaderboard();
      await syncAfterChange();
      flash(`Ranking recalculado para ${count} participantes.`);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleResetRanking() {
    setBusyAction(true);
    setError(null);
    try {
      await adminResetLeaderboardScores();
      setConfirmResetRanking(false);
      await syncAfterChange();
      flash('Pontuações do ranking zeradas para nova temporada.');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusyAction(false);
    }
  }

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'geral', label: 'Visão Geral' },
    { id: 'desafios', label: 'Desafios' },
    { id: 'perguntas', label: 'Perguntas' },
    { id: 'usuarios', label: 'Usuários' },
    { id: 'respostas', label: 'Respostas' },
    { id: 'ranking', label: 'Ranking' },
    { id: 'avisos', label: 'Avisos' },
    { id: 'estudio', label: 'Estúdio SVG' },
    { id: 'config', label: 'Configurações' },
  ];

  const avgAccuracy = (() => {
    const totalC = submissions.reduce((a, s) => a + s.correctCount, 0);
    const totalQ = submissions.reduce((a, s) => a + s.totalQuestions, 0);
    return totalQ > 0 ? Math.round((totalC / totalQ) * 100) : 0;
  })();

  const onlineNowCount = users.filter((u) => isUserCurrentlyOnline(u, Date.now())).length;

  const visibleSubs =
    filterSubChallenge === 'todos'
      ? submissions
      : submissions.filter((s) => s.challengeId === filterSubChallenge);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12 space-y-6">
      <div className="border-b border-[#E2E6ED] pb-5">
        <p className="text-xs font-medium tracking-[0.14em] text-[#B87314] mb-1">
          PAINEL ADMINISTRATIVO
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0E1726]">
          Gestão da Plataforma
        </h1>
        <p className="text-sm text-[#5A6577] mt-1">
          Controle total de perguntas, desafios diários, participantes, ranking, avisos e artes.
        </p>
      </div>

      {/* Segmented Navigation Bar */}
      <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg overflow-x-auto max-w-full">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-white text-[#0E1726] shadow-sm'
                : 'text-[#5A6577] hover:text-[#0E1726]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-[#5A6577]">
          Carregando dados administrativos...
        </div>
      ) : (
        <>
          {/* Overview */}
          {tab === 'geral' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A6577]">Participantes</p>
                  <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
                    {users.length}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('usuarios')}
                    className="text-xs font-semibold text-emerald-700 hover:underline mt-1 cursor-pointer tabular-nums"
                  >
                    {onlineNowCount} online agora
                  </button>
                </div>
                <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A6577]">Perguntas no banco</p>
                  <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
                    {questions.length}
                  </p>
                </div>
                <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A6577]">Desafios criados</p>
                  <p className="font-display text-3xl font-bold text-[#B87314] tabular-nums mt-1">
                    {challenges.length}
                  </p>
                </div>
                <div className="bg-white border border-[#E2E6ED] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A6577]">Respostas / Acerto médio</p>
                  <p className="font-display text-3xl font-bold text-[#0E1726] tabular-nums mt-1">
                    {submissions.length}{' '}
                    <span className="text-base font-mono text-[#5A6577]">({avgAccuracy}%)</span>
                  </p>
                </div>
              </div>

              {questions.length === 0 && challenges.length === 0 && (
                <div className="bg-white border border-[#E2E6ED] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-[#0E1726] flex items-center gap-2">
                      <Database className="w-5 h-5 text-[#B87314]" />
                      Configuração rápida inicial
                    </h2>
                    <p className="text-sm text-[#5A6577]">
                      Popule o aplicativo com 8 perguntas bíblicas, 2 desafios diários (1 aberto e 1
                      rascunho) e 2 avisos institucionais da UMAADELB.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSeed}
                    disabled={busyAction}
                    className="px-5 py-2.5 rounded-lg bg-[#B87314] text-white text-sm font-semibold hover:bg-[#9A5E0D] shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {busyAction ? 'Carregando...' : 'Carregar conteúdo inicial'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0E1726]">
                    Desafios ativos
                  </h3>
                  <p className="text-sm text-[#5A6577]">
                    {challenges.filter((c) => c.status === 'published').length} publicados ·{' '}
                    {challenges.filter((c) => c.status === 'draft').length} rascunhos ·{' '}
                    {challenges.filter((c) => c.status === 'blocked').length} bloqueados
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('desafios')}
                    className="text-sm font-medium text-[#B87314] hover:underline cursor-pointer"
                  >
                    Gerenciar desafios →
                  </button>
                </div>

                <div className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0E1726]">
                    Estúdio de Artes UMAADELB
                  </h3>
                  <p className="text-sm text-[#5A6577]">
                    Gere banners de desafios, certificados de destaque e cards para redes sociais em
                    camadas SVG editáveis.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('estudio')}
                    className="text-sm font-medium text-[#B87314] hover:underline cursor-pointer"
                  >
                    Abrir estúdio de artes →
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'desafios' && (
            <ChallengesPanel
              challenges={challenges}
              questions={questions}
              settings={settings}
              onChanged={syncAfterChange}
            />
          )}

          {tab === 'perguntas' && (
            <QuestionsPanel
              questions={questions}
              challenges={challenges}
              settings={settings}
              onChanged={syncAfterChange}
            />
          )}

          {tab === 'usuarios' && (
            <UsersPanel users={users} leaderboard={leaderboard} onChanged={syncAfterChange} />
          )}

          {/* Responses Audit */}
          {tab === 'respostas' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-[#0E1726]">
                  Respostas recebidas ({visibleSubs.length})
                </h2>
                <select
                  value={filterSubChallenge}
                  onChange={(e) => setFilterSubChallenge(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#E2E6ED] bg-white text-sm"
                >
                  <option value="todos">Todos os desafios</option>
                  {challenges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#F8F9FA] border-b border-[#E2E6ED] text-xs font-semibold text-[#5A6577]">
                      <tr>
                        <th className="py-3 px-4 text-left">Participante</th>
                        <th className="py-3 px-4 text-left">Desafio</th>
                        <th className="py-3 px-4 text-left hidden sm:table-cell">Data</th>
                        <th className="py-3 px-4 text-right">Acertos</th>
                        <th className="py-3 px-4 text-right">Tempo</th>
                        <th className="py-3 px-4 text-right">Pontos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6ED]">
                      {visibleSubs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-[#5A6577]">
                            Nenhuma resposta registrada ainda.
                          </td>
                        </tr>
                      ) : (
                        visibleSubs.map((s) => (
                          <tr key={s.id} className="hover:bg-[#F9FAFB]">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#0E1726]">{s.userName}</p>
                              <p className="text-xs text-[#5A6577]">{s.userGroup}</p>
                            </td>
                            <td className="py-3 px-4 text-[#0E1726]">{s.challengeTitle}</td>
                            <td className="py-3 px-4 text-[#5A6577] hidden sm:table-cell tabular-nums">
                              {formatShortDateBR(s.submittedDate)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {s.correctCount}/{s.totalQuestions}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-[#5A6577] tabular-nums">
                              {s.durationSeconds}s
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-[#B87314] tabular-nums">
                              {formatPoints(s.score)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Ranking Admin Controls */}
          {tab === 'ranking' && (
            <div className="space-y-5">
              <div className="bg-white border border-[#E2E6ED] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0E1726]">
                    Manutenção do Ranking
                  </h2>
                  <p className="text-sm text-[#5A6577] mt-0.5">
                    Ajuste manualmente a pontuação de qualquer participante, recalcule a partir das
                    respostas ou inicie uma nova temporada.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleRecalculateRanking}
                    disabled={busyAction}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Recalcular
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingScore(null);
                      setConfirmResetRanking(true);
                    }}
                    disabled={busyAction}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm font-medium hover:bg-red-100 cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Zerar temporada
                  </button>
                </div>
              </div>

              {confirmResetRanking && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-red-900">
                        Confirmar nova temporada
                      </h3>
                      <p className="text-sm text-red-800 mt-0.5">
                        Zerar todos os pontos, acertos e dias de participação no ranking? As
                        submissões históricas serão mantidas.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmResetRanking(false)}
                      className="p-1 text-red-700 hover:bg-red-100 rounded cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmResetRanking(false)}
                      disabled={busyAction}
                      className="px-4 py-1.5 rounded-lg border border-red-200 bg-white text-sm text-[#5A6577] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleResetRanking}
                      disabled={busyAction}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 cursor-pointer disabled:opacity-60"
                    >
                      <RotateCcw className="w-4 h-4" />
                      {busyAction ? 'Zerando...' : 'Zerar todas as pontuações'}
                    </button>
                  </div>
                </div>
              )}

              {editingScore && (
                <ScoreEditorCard
                  target={editingScore}
                  onCancel={() => setEditingScore(null)}
                  onSaved={async (msg) => {
                    setEditingScore(null);
                    await syncAfterChange();
                    flash(msg);
                  }}
                />
              )}

              <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#F8F9FA] border-b border-[#E2E6ED] text-xs font-semibold text-[#5A6577]">
                      <tr>
                        <th className="py-3 px-4 text-left">Pos.</th>
                        <th className="py-3 px-4 text-left">Participante</th>
                        <th className="py-3 px-4 text-left">Status</th>
                        <th className="py-3 px-4 text-right">Acertos</th>
                        <th className="py-3 px-4 text-right">Dias</th>
                        <th className="py-3 px-4 text-right">Pontos</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6ED]">
                      {leaderboard.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 px-4 text-center text-sm text-[#5A6577]">
                            Nenhum participante no ranking ainda.
                          </td>
                        </tr>
                      ) : (
                        leaderboard.map((e, i) => (
                          <tr key={e.uid} className="hover:bg-[#F9FAFB]">
                            <td className="py-3 px-4 font-mono tabular-nums">{i + 1}º</td>
                            <td className="py-3 px-4 font-semibold text-[#0E1726]">
                              {e.displayName}{' '}
                              <span className="font-normal text-xs text-[#5A6577]">({e.group})</span>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              {e.hidden ? (
                                <span className="text-red-700 font-medium">Oculto</span>
                              ) : (
                                <span className="text-emerald-700 font-medium">Visível</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {e.totalCorrect}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {e.daysParticipated}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-[#B87314] tabular-nums">
                              {formatPoints(e.totalPoints)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmResetRanking(false);
                                  setEditingScore({
                                    uid: e.uid,
                                    displayName: e.displayName,
                                    username: e.username,
                                    group: e.group,
                                    photoURL: e.photoURL,
                                    totalPoints: e.totalPoints,
                                    totalCorrect: e.totalCorrect,
                                    totalAnswered: e.totalAnswered,
                                    daysParticipated: e.daysParticipated,
                                    streak: e.streak,
                                    hidden: e.hidden,
                                  });
                                }}
                                title="Editar pontuação"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6ED] text-xs font-medium text-[#0E1726] hover:bg-[#F4F5F7] hover:border-[#B87314] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[#B87314]" />
                                Editar
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Announcements */}
          {tab === 'avisos' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveAnnouncement}
                className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-[#0E1726] flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-[#B87314]" />
                  Publicar aviso ou comunicado
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Título do comunicado"
                    value={avTitle}
                    onChange={(e) => setAvTitle(e.target.value)}
                    required
                    maxLength={120}
                    className="sm:col-span-2 px-3.5 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                  />
                  <select
                    value={avCat}
                    onChange={(e) => setAvCat(e.target.value as AnnouncementCategory)}
                    className="px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                  >
                    <option value="Geral">Geral</option>
                    <option value="Desafio">Desafio</option>
                    <option value="Culto">Culto</option>
                    <option value="Evento">Evento</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  placeholder="Escreva o comunicado para jovens e adolescentes..."
                  value={avBody}
                  onChange={(e) => setAvBody(e.target.value)}
                  required
                  maxLength={1200}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                />
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-sm text-[#0E1726]">
                    <input
                      type="checkbox"
                      checked={avPinned}
                      onChange={(e) => setAvPinned(e.target.checked)}
                      className="accent-[#B87314]"
                    />
                    Fixar no topo da página inicial
                  </label>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    Publicar aviso
                  </button>
                </div>
              </form>

              <div className="bg-white border border-[#E2E6ED] rounded-xl divide-y divide-[#E2E6ED]">
                {announcements.map((av) => (
                  <div
                    key={av.id}
                    className="p-5 flex items-start justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs text-[#5A6577]">
                        {av.pinned ? 'Fixado · ' : ''}
                        {av.category} · {av.authorName}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#0E1726] mt-0.5">
                        {av.title}
                      </h3>
                      <p className="text-sm text-[#5A6577] mt-1">{av.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeAnnouncement(av.id);
                        await syncAfterChange();
                      }}
                      className="p-2 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-red-700 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SVG Art Studio */}
          {tab === 'estudio' && <ArtStudioView />}

          {/* Global Settings */}
          {tab === 'config' && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-[#E2E6ED] rounded-xl p-6 sm:p-8 space-y-5 max-w-3xl"
            >
              <h2 className="font-display text-lg font-bold text-[#0E1726]">
                Configurações institucionais
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Sigla / Nome
                  </label>
                  <input
                    type="text"
                    value={cfg.orgName}
                    onChange={(e) => setCfg({ ...cfg, orgName: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Slogan
                  </label>
                  <input
                    type="text"
                    value={cfg.slogan}
                    onChange={(e) => setCfg({ ...cfg, slogan: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                  Nome completo da união
                </label>
                <input
                  type="text"
                  value={cfg.orgSubtitle}
                  onChange={(e) => setCfg({ ...cfg, orgSubtitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Versículo da semana
                  </label>
                  <input
                    type="text"
                    value={cfg.verseText}
                    onChange={(e) => setCfg({ ...cfg, verseText: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Referência
                  </label>
                  <input
                    type="text"
                    value={cfg.verseRef}
                    onChange={(e) => setCfg({ ...cfg, verseRef: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Pts Fácil
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={cfg.easyPoints}
                    onChange={(e) =>
                      setCfg({ ...cfg, easyPoints: parseInt(e.target.value || '10', 10) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Pts Médio
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={cfg.mediumPoints}
                    onChange={(e) =>
                      setCfg({ ...cfg, mediumPoints: parseInt(e.target.value || '20', 10) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Pts Difícil
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={cfg.hardPoints}
                    onChange={(e) =>
                      setCfg({ ...cfg, hardPoints: parseInt(e.target.value || '30', 10) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                    Regra padrão de gabarito
                  </label>
                  <select
                    value={cfg.defaultShowAnswers}
                    onChange={(e) =>
                      setCfg({ ...cfg, defaultShowAnswers: e.target.value as ShowAnswersPolicy })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
                  >
                    <option value="immediate">Imediato</option>
                    <option value="after_close">Após encerrar</option>
                    <option value="never">Oculto</option>
                  </select>
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-[#0E1726] pt-4">
                  <input
                    type="checkbox"
                    checked={cfg.registrationOpen}
                    onChange={(e) => setCfg({ ...cfg, registrationOpen: e.target.checked })}
                    className="accent-[#B87314]"
                  />
                  Cadastros abertos para novos membros
                </label>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busyAction}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {busyAction ? 'Salvando...' : 'Salvar configurações'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
