import {
  Award,
  BarChart3,
  BookOpen,
  Home,
  LogOut,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { AppRoute } from '../types';

interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export function Navbar({ route, onNavigate }: NavbarProps) {
  const { firebaseUser, profile, isAdmin, signOut, authLoading, settings } =
    useAuth();

  const navItems: { id: AppRoute; label: string; icon: typeof Home }[] = firebaseUser
    ? [
        { id: 'inicio', label: 'Início', icon: Home },
        { id: 'desafios', label: 'Desafios', icon: BookOpen },
        { id: 'ranking', label: 'Ranking', icon: Award },
        { id: 'desempenho', label: 'Desempenho', icon: BarChart3 },
        ...(isAdmin ? [{ id: 'admin' as AppRoute, label: 'Admin', icon: Shield }] : []),
      ]
    : [];

  return (
    <>
      {/* Top Bar — Strict 3-zone contract */}
      <header className="sticky top-0 z-50 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E6ED]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('inicio')}
            className="font-display text-xl font-extrabold tracking-tight text-[#0E1726] whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B87314] rounded"
          >
            {settings.orgName || 'UMAADELB'}
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          {firebaseUser && (
            <nav
              aria-label="Navegação principal"
              className="hidden md:flex items-center gap-7 text-sm font-medium"
            >
              {navItems.map((item) => {
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B87314] rounded ${
                      active
                        ? 'text-[#0E1726] font-semibold'
                        : 'text-[#5A6577] hover:text-[#0E1726]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#B87314]" />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  const input = document.getElementById('login-username');
                  if (input) {
                    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    input.focus();
                  }
                }}
                disabled={authLoading}
                className="px-4 py-2 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                Entrar
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('perfil')}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    route === 'perfil'
                      ? 'bg-[#0E1726] text-white border-[#0E1726]'
                      : 'bg-white text-[#0E1726] border-[#E2E6ED] hover:border-[#B87314]'
                  }`}
                >
                  {profile?.photoURL ? (
                    <img
                      src={profile.photoURL}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover"
                    />
                  ) : (
                    <UserIcon className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline max-w-[120px] truncate">
                    {profile?.displayName?.split(' ')[0] || 'Perfil'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={signOut}
                  title="Sair da conta"
                  aria-label="Sair da conta"
                  className="p-2 rounded-lg text-[#5A6577] hover:text-[#0E1726] hover:bg-[#F4F5F7] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation — compact (56px), strictly under 15% viewport height */}
      {firebaseUser && (
        <nav
          aria-label="Navegação mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white border-t border-[#E2E6ED] flex items-center justify-around px-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center flex-1 h-full gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#B87314]' : 'text-[#5A6577]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.25 : 1.75} />
                <span className="whitespace-nowrap truncate max-w-[70px]">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
