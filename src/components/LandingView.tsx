import { ArrowRight, Award, BookOpen, CalendarClock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ASSETS } from '../types';

export function LandingView() {
  const { signInWithGoogle, authLoading, authError, clearAuthError, settings } = useAuth();

  const pillars = [
    {
      icon: CalendarClock,
      title: '01. Desafios Diários',
      desc: 'Perguntas bíblicas liberadas em datas e horários definidos pela liderança, com gabarito e explicação das Escrituras.',
    },
    {
      icon: Award,
      title: '02. Ranking em Tempo Real',
      desc: 'Classificação geral considerando pontuação, acertos e constância diária entre jovens e adolescentes.',
    },
    {
      icon: BookOpen,
      title: '03. Crescimento Pessoal',
      desc: 'Histórico completo de participação, taxa de acertos por tema bíblico e revisão das respostas enviadas.',
    },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Hero Section — Asymmetric split with strong visual anchor */}
      <section className="relative bg-[#0E1726] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex items-center gap-3 text-xs font-medium tracking-[0.16em] text-[#D9952C] mb-5">
                <span>{settings.orgName}</span>
                <span aria-hidden="true">·</span>
                <span>ASSEMBLEIA DE DEUS EL&apos; BETEL</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold leading-[1.06] tracking-tight [text-wrap:balance] mb-5">
                {settings.slogan}
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl mb-8">
                Plataforma oficial de quiz bíblico diário da{' '}
                {settings.orgSubtitle ||
                  "União de Mocidade e Adolescentes da Assembleia de Deus El' Betel"}
                . Estude as Escrituras, responda aos desafios e fortaleça sua caminhada em comunhão.
              </p>

              {authError && (
                <div className="mb-5 p-3.5 rounded-lg bg-red-950/60 border border-red-400/40 text-sm text-red-100 flex items-start justify-between gap-3">
                  <span>{authError}</span>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="text-xs underline shrink-0 cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={authLoading}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#B87314] hover:bg-[#9A5E0D] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {authLoading ? 'Conectando...' : 'Entrar com conta Google'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#D9952C] shrink-0" />
                  Acesso individual seguro via Firebase Auth
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col rounded-xl overflow-hidden bg-[#16243A] border border-white/10">
              <div className="relative aspect-[4/3] w-full bg-[#16243A]">
                <img
                  src={ASSETS.heroBanner}
                  alt="Jovens e adolescentes da UMAADELB"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="p-5 flex items-center gap-4 bg-[#121E31] border-t border-white/10">
                <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#D9952C]/50 shrink-0 bg-[#0E1726]">
                  <img
                    src={ASSETS.emblem}
                    alt="Brasão UMAADELB"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#D9952C] font-medium tracking-wide">
                    Palavra da Semana · {settings.verseRef || '1 Timóteo 4:12'}
                  </p>
                  <p className="text-sm text-white/95 line-clamp-2 leading-snug mt-0.5">
                    &ldquo;{settings.verseText}&rdquo;
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Pillars Section */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 border-b border-[#E2E6ED] pb-6">
          <div>
            <p className="text-xs font-medium tracking-[0.14em] text-[#B87314] mb-1">
              COMO FUNCIONA
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0E1726]">
              Estudo bíblico diário com propósito
            </h2>
          </div>
          <p className="text-sm text-[#5A6577] max-w-md">
            Criado para incentivar jovens e adolescentes na leitura constante das Escrituras e na comunhão saudável.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white border border-[#E2E6ED] rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="w-10 h-10 rounded-lg bg-[#F4F5F7] text-[#1D3557] flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#0E1726] mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#5A6577] leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-[#E2E6ED] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5A6577]">
          <span>
            {settings.orgName} — {settings.orgSubtitle}
          </span>
          <span className="font-medium text-[#0E1726]">{settings.slogan}</span>
        </div>
      </footer>
    </div>
  );
}
