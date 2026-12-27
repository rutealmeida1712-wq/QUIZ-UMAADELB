import { useState, type FormEvent } from 'react';
import { Check, Save, User as UserIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { parseFriendlyError } from '../lib/firebase';
import { updateOwnProfile } from '../lib/firestoreService';
import type { UserGroup } from '../types';

export function ProfileView() {
  const { profile, isAdmin, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [group, setGroup] = useState<UserGroup>(profile?.group || 'Jovens');
  const [bio, setBio] = useState(profile?.bio || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setSaved(false);
    if (displayName.trim().length < 2) {
      setError('Informe seu nome completo (mínimo 2 caracteres).');
      return;
    }
    setSaving(true);
    try {
      await updateOwnProfile(profile.uid, {
        displayName,
        username,
        group,
        bio,
        photoURL: profile.photoURL,
      });
      await refreshProfile();
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-12">
      <div className="border-b border-[#E2E6ED] pb-5 mb-8">
        <p className="text-xs font-medium tracking-[0.14em] text-[#B87314] mb-1">
          CADASTRO INDIVIDUAL
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0E1726]">
          Meu Perfil
        </h1>
        <p className="text-sm text-[#5A6577] mt-1">
          Mantenha seus dados atualizados para identificação correta no ranking da UMAADELB.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E6ED] rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="flex items-center gap-4 pb-6 border-b border-[#E2E6ED]">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-[#E2E6ED]"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#F4F5F7] border border-[#E2E6ED] flex items-center justify-center text-[#5A6577]">
              <UserIcon className="w-7 h-7" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#0E1726] truncate">
              {profile.displayName}
            </h2>
            <p className="text-xs text-[#5A6577] truncate">
              {profile.email} · {isAdmin ? 'Administrador' : 'Participante'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-[#0E1726] mb-1.5">
              Nome completo
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm text-[#0E1726] focus:outline-none focus:ring-2 focus:ring-[#B87314] focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0E1726] mb-1.5">
              Nome de usuário
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={32}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm text-[#0E1726] focus:outline-none focus:ring-2 focus:ring-[#B87314] focus:border-transparent"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0E1726] mb-1.5">
            Grupo na igreja
          </label>
          <div className="grid grid-cols-3 gap-2 p-1 bg-[#F4F5F7] rounded-lg">
            {(['Jovens', 'Adolescentes', 'Liderança'] as UserGroup[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  group === g
                    ? 'bg-white text-[#0E1726] shadow-sm'
                    : 'text-[#5A6577] hover:text-[#0E1726]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0E1726] mb-1.5">
            Versículo favorito ou breve apresentação (opcional)
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={240}
            rows={3}
            placeholder="Ex.: Salmo 119:105 — Lâmpada para os meus pés é a tua palavra."
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm text-[#0E1726] focus:outline-none focus:ring-2 focus:ring-[#B87314] focus:border-transparent resize-none"
          />
          <p className="text-[11px] text-[#5A6577] mt-1 text-right tabular-nums">
            {bio.length}/240
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-[#5A6577]">
            Seu e-mail nunca é exibido no ranking público.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors cursor-pointer disabled:opacity-60"
          >
            {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Save className="w-4 h-4" />}
            {saving ? 'Salvando...' : saved ? 'Salvo!' : 'Salvar alterações'}
          </button>
        </div>
      </form>
    </div>
  );
}
