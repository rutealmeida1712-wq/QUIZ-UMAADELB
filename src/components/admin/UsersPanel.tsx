import { useEffect, useState, type FormEvent } from 'react';
import { Ban, CheckCircle2, Clock, Pencil, Plus, Shield, Trash2, Wifi, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  formatLastSeenBR,
  formatPoints,
  parseFriendlyError,
  sanitizeUsername,
} from '../../lib/firebase';
import {
  adminCreateManualUser,
  adminDeleteUser,
  adminUpdateUser,
} from '../../lib/firestoreService';
import { ScoreEditorCard, type ScoreEditorTarget } from './ScoreEditorCard';
import {
  isBootstrapAdminEmail,
  isUserCurrentlyOnline,
  type LeaderboardEntry,
  type UserGroup,
  type UserProfile,
  type UserRole,
} from '../../types';

interface UsersPanelProps {
  users: UserProfile[];
  leaderboard: LeaderboardEntry[];
  onChanged: () => Promise<void>;
}

export function UsersPanel({ users, leaderboard, onChanged }: UsersPanelProps) {
  const { profile: currentAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [group, setGroup] = useState<UserGroup>('Jovens');
  const [role, setRole] = useState<UserRole>('participant');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserProfile | null>(null);
  const [deleteSubs, setDeleteSubs] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [presenceFilter, setPresenceFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [editingScore, setEditingScore] = useState<ScoreEditorTarget | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const lbMap = new Map<string, LeaderboardEntry>();
  leaderboard.forEach((entry) => {
    lbMap.set(entry.uid, entry);
  });

  const openScoreEditor = (u: UserProfile) => {
    const lb = lbMap.get(u.uid);
    setError(null);
    setConfirmDeleteUser(null);
    setEditingScore({
      uid: u.uid,
      displayName: u.displayName,
      username: u.username,
      group: u.group,
      photoURL: u.photoURL,
      totalPoints: lb?.totalPoints ?? 0,
      totalCorrect: lb?.totalCorrect ?? 0,
      totalAnswered: lb?.totalAnswered ?? 0,
      daysParticipated: lb?.daysParticipated ?? 0,
      streak: lb?.streak ?? 0,
      hidden: lb?.hidden ?? u.blocked,
    });
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(interval);
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const onlineCount = users.filter((u) => isUserCurrentlyOnline(u, nowMs)).length;
  const offlineCount = users.length - onlineCount;

  const filtered = users
    .filter((u) => {
      const online = isUserCurrentlyOnline(u, nowMs);
      if (presenceFilter === 'online' && !online) return false;
      if (presenceFilter === 'offline' && online) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.group.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const ao = isUserCurrentlyOnline(a, nowMs) ? 1 : 0;
      const bo = isUserCurrentlyOnline(b, nowMs) ? 1 : 0;
      if (bo !== ao) return bo - ao;
      const at =
        a.lastSeenAt && typeof a.lastSeenAt.toMillis === 'function' ? a.lastSeenAt.toMillis() : 0;
      const bt =
        b.lastSeenAt && typeof b.lastSeenAt.toMillis === 'function' ? b.lastSeenAt.toMillis() : 0;
      if (bt !== at) return bt - at;
      return a.displayName.localeCompare(b.displayName, 'pt-BR');
    });

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanName = displayName.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) {
      setError('Digite o nome completo do usuário (mínimo 2 letras).');
      return;
    }
    if (!cleanEmail.includes('@')) {
      setError('Digite um e-mail válido.');
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      setError('Já existe um usuário cadastrado com este e-mail.');
      return;
    }
    const finalUsername = username.trim()
      ? sanitizeUsername(username)
      : sanitizeUsername(cleanEmail.split('@')[0] || cleanName);

    setSaving(true);
    try {
      await adminCreateManualUser({
        displayName: cleanName,
        username: finalUsername,
        email: cleanEmail,
        group,
        role,
      });
      setDisplayName('');
      setUsername('');
      setEmail('');
      setGroup('Jovens');
      setRole('participant');
      setShowAdd(false);
      await onChanged();
      flash(`Usuário "${cleanName}" inserido com sucesso.`);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleBlock(u: UserProfile) {
    setError(null);
    try {
      await adminUpdateUser(u, { blocked: !u.blocked });
      await onChanged();
      flash(
        !u.blocked
          ? `"${u.displayName}" foi bloqueado.`
          : `"${u.displayName}" foi desbloqueado.`
      );
    } catch (err) {
      setError(parseFriendlyError(err));
    }
  }

  async function handleToggleRole(u: UserProfile) {
    setError(null);
    try {
      const nextRole: UserRole = u.role === 'admin' ? 'participant' : 'admin';
      await adminUpdateUser(u, { role: nextRole });
      await onChanged();
      flash(
        nextRole === 'admin'
          ? `"${u.displayName}" agora é Administrador.`
          : `"${u.displayName}" voltou a ser Participante.`
      );
    } catch (err) {
      setError(parseFriendlyError(err));
    }
  }

  async function handleGroupChange(u: UserProfile, nextGroup: UserGroup) {
    setError(null);
    try {
      await adminUpdateUser(u, { group: nextGroup });
      await onChanged();
      flash(`Grupo de "${u.displayName}" alterado para ${nextGroup}.`);
    } catch (err) {
      setError(parseFriendlyError(err));
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteUser) return;
    setError(null);
    setDeleting(true);
    try {
      const { deletedSubmissions } = await adminDeleteUser(confirmDeleteUser.uid, {
        deleteSubmissions: deleteSubs,
      });
      const name = confirmDeleteUser.displayName;
      setConfirmDeleteUser(null);
      await onChanged();
      flash(
        deletedSubmissions > 0
          ? `Usuário "${name}" excluído junto com ${deletedSubmissions} resposta(s).`
          : `Usuário "${name}" excluído do sistema.`
      );
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0E1726]">
            Usuários e Participantes ({users.length})
          </h2>
          <p className="text-sm text-[#5A6577]">
            Insira novos usuários, gerencie grupos, bloqueios e exclua cadastros.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowAdd(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Inserir usuário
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

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#0E1726]">
              Inserir novo usuário
            </h3>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="p-1.5 rounded-lg text-[#5A6577] hover:bg-[#F4F5F7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Nome completo
              </label>
              <input
                type="text"
                placeholder="Ex.: Maria Oliveira"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                minLength={2}
                maxLength={80}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                E-mail
              </label>
              <input
                type="email"
                placeholder="maria@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={160}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Usuário (opcional)
              </label>
              <input
                type="text"
                placeholder="maria.oliveira"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={32}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0E1726] mb-1">
                Grupo
              </label>
              <select
                value={group}
                onChange={(e) => setGroup(e.target.value as UserGroup)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm"
              >
                <option value="Jovens">Jovens</option>
                <option value="Adolescentes">Adolescentes</option>
                <option value="Liderança">Liderança</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-[#0E1726]">Função:</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="px-3 py-1.5 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-xs"
              >
                <option value="participant">Participante</option>
                <option value="admin">Administrador</option>
              </select>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 rounded-lg border border-[#E2E6ED] text-sm text-[#5A6577] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#B87314] text-white text-sm font-semibold hover:bg-[#9A5E0D] cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Inserindo...' : 'Inserir usuário'}
              </button>
            </div>
          </div>
          <p className="text-xs text-[#5A6577]">
            O usuário é adicionado imediatamente na lista e no ranking. O acesso individual ao quiz
            é feito pelo participante via login com conta Google.
          </p>
        </form>
      )}

      {editingScore && (
        <ScoreEditorCard
          target={editingScore}
          onCancel={() => setEditingScore(null)}
          onSaved={async (msg) => {
            setEditingScore(null);
            await onChanged();
            flash(msg);
          }}
        />
      )}

      {/* Inline Delete Confirmation Box (no window.confirm) */}
      {confirmDeleteUser && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-red-900">
                Confirmar exclusão de usuário
              </h3>
              <p className="text-sm text-red-800 mt-0.5">
                Tem certeza que deseja excluir <strong>{confirmDeleteUser.displayName}</strong> (
                {confirmDeleteUser.email})? Esta ação remove o cadastro e a posição no ranking.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmDeleteUser(null)}
              className="p-1 text-red-700 hover:bg-red-100 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-red-900 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={deleteSubs}
              onChange={(e) => setDeleteSubs(e.target.checked)}
              className="accent-red-700"
            />
            Excluir também o histórico de respostas deste usuário
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteUser(null)}
              disabled={deleting}
              className="px-4 py-1.5 rounded-lg border border-red-200 bg-white text-sm text-[#5A6577] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? 'Excluindo...' : 'Excluir definitivamente'}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="search"
          placeholder="Buscar por nome, usuário, e-mail ou grupo..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:max-w-sm px-3.5 py-2 rounded-lg border border-[#E2E6ED] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#B87314]"
        />
        <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'all', label: `Todos (${users.length})` },
              { id: 'online', label: `Online (${onlineCount})` },
              { id: 'offline', label: `Offline (${offlineCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPresenceFilter(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap tabular-nums cursor-pointer ${
                presenceFilter === item.id
                  ? 'bg-white text-[#0E1726] shadow-sm'
                  : 'text-[#5A6577] hover:text-[#0E1726]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E6ED] text-xs font-semibold text-[#5A6577]">
              <tr>
                <th className="py-3 px-4 text-left">Participante</th>
                <th className="py-3 px-4 text-left">Presença / Última visualização</th>
                <th className="py-3 px-4 text-right">Pontos</th>
                <th className="py-3 px-4 text-left">Grupo</th>
                <th className="py-3 px-4 text-left">Função</th>
                <th className="py-3 px-4 text-left">Conta</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6ED]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-sm text-[#5A6577]">
                    Nenhum usuário encontrado neste filtro.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const isRoot = isBootstrapAdminEmail(u.email);
                  const isSelf = currentAdmin?.uid === u.uid;
                  const online = isUserCurrentlyOnline(u, nowMs);
                  const lastSeenText = formatLastSeenBR(u.lastSeenAt, nowMs);
                  return (
                    <tr key={u.uid} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0E1726]">
                          {u.displayName} {isSelf ? '(Você)' : ''}
                        </p>
                        <p className="text-xs text-[#5A6577]">
                          @{u.username} · {u.email}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        {online ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <Wifi className="w-3.5 h-3.5" />
                              Online agora
                            </span>
                            <p className="text-[11px] text-[#5A6577] tabular-nums">
                              Última atividade: {lastSeenText}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="text-xs font-medium text-[#5A6577]">Offline</span>
                            <p className="text-[11px] text-[#5A6577] inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3 shrink-0" />
                              {lastSeenText}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#B87314] tabular-nums">
                        {formatPoints(lbMap.get(u.uid)?.totalPoints ?? 0)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.group}
                          onChange={(e) => handleGroupChange(u, e.target.value as UserGroup)}
                          className="px-2 py-1 rounded border border-[#E2E6ED] bg-white text-xs"
                        >
                          <option value="Jovens">Jovens</option>
                          <option value="Adolescentes">Adolescentes</option>
                          <option value="Liderança">Liderança</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#0E1726]">
                        {u.role === 'admin' ? 'Administrador' : 'Participante'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        {u.blocked ? (
                          <span className="text-red-700">Bloqueado</span>
                        ) : (
                          <span className="text-emerald-700">Ativo</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openScoreEditor(u)}
                            title="Editar pontuação"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6ED] text-xs font-medium text-[#0E1726] hover:bg-[#F4F5F7] hover:border-[#B87314] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#B87314]" />
                            Pontos
                          </button>
                          {!isRoot && !isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleRole(u)}
                                title={u.role === 'admin' ? 'Remover admin' : 'Tornar admin'}
                                className="p-1.5 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-[#1D3557] cursor-pointer"
                              >
                                <Shield className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleBlock(u)}
                                title={u.blocked ? 'Desbloquear' : 'Bloquear'}
                                className="p-1.5 rounded-lg border border-[#E2E6ED] text-[#5A6577] hover:text-amber-700 cursor-pointer"
                              >
                                {u.blocked ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                                ) : (
                                  <Ban className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setError(null);
                                  setEditingScore(null);
                                  setDeleteSubs(true);
                                  setConfirmDeleteUser(u);
                                }}
                                title="Excluir usuário"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6ED] text-xs font-medium text-red-700 hover:bg-red-50 hover:border-red-200 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Excluir
                              </button>
                            </>
                          )}
                          {(isRoot || isSelf) && (
                            <span className="text-[11px] text-[#5A6577]">
                              {isRoot ? 'Principal' : 'Sua conta'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
