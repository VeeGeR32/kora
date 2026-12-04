import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2, Lock, Mail, Tv } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { KoraLogo } from '../ui/KoraLogo';
import { focusFirstTvElement, useTvRemoteNavigation } from '../../lib/tvNavigation';

interface TvAuthGateProps {
  onExitTvMode: () => void;
}

export function TvAuthGate({ onExitTvMode }: TvAuthGateProps) {
  const { authError, clearAuthError, connectGoogleCloud, connectEmailCloud } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => focusFirstTvElement(), 120);
    return () => window.clearTimeout(id);
  }, []);

  useTvRemoteNavigation({
    onBack: () => {
      onExitTvMode();
      return true;
    },
  });

  const errorText = localError || authError;

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    if (!email.trim() || password.length < 6) {
      setLocalError('Entre ton adresse email et ton mot de passe (6+ caractères).');
      return;
    }
    setBusy(true);
    try {
      await connectEmailCloud(email.trim(), password);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    clearAuthError();
    setBusy(true);
    try {
      await connectGoogleCloud();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-tv-root="true"
      className="tv-root fixed inset-0 z-50 flex items-center justify-center p-10 bg-[#090707] text-white"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(140, 39, 30, 0.45), transparent 70%), radial-gradient(circle 520px at 90% 95%, rgba(140, 39, 30, 0.2), transparent 70%)',
      }}
    >
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Brand Showcase */}
        <div className="lg:col-span-5 space-y-6">
          <div className="inline-flex items-center gap-3 rounded-full border border-[#8C271E]/50 bg-[#8C271E]/18 px-4 py-2 text-sm font-semibold text-[#F5A8A0]">
            <Tv size={18} />
            <span>Rodwav TV · Édition Salon</span>
          </div>

          <div className="flex items-center gap-4">
            <KoraLogo size={64} />
            <div>
              <h1 className="text-4xl font-bold tracking-tight text-white">Rodwav</h1>
              <p className="text-base text-zinc-400">Studio Music, Projets & Paroles sur TV</p>
            </div>
          </div>

          <p className="text-lg text-zinc-300 leading-relaxed">
            Écoute tes projets, tes versions studio et affiche tes paroles synchronisées en grand
            format — pilotable à la télécommande ou depuis ton téléphone via Rowav Connect.
          </p>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-2 text-sm text-zinc-400">
            <p className="font-semibold text-zinc-200">Conseil Smart TV</p>
            <p>
              La connexion par <strong className="text-white">Email &amp; Mot de passe</strong>{' '}
              fonctionne sur tous les navigateurs TV (Samsung, LG, Android TV, Fire TV, PlayStation)
              sans popup bloquée.
            </p>
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={onExitTvMode}
            className="inline-flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-5 py-3 text-sm font-semibold text-zinc-200 cursor-pointer"
          >
            <ArrowLeft size={18} />
            <span>Revenir à la version Web classique</span>
          </button>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-7 rounded-3xl border border-white/12 bg-[#141010]/95 backdrop-blur-xl p-8 lg:p-10 shadow-2xl space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-white">Connexion au Studio</h2>
            <p className="text-sm text-zinc-400 mt-1">
              Utilise les flèches de ta télécommande et OK pour te connecter.
            </p>
          </div>

          {errorText && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200 flex items-start gap-3">
              <AlertCircle size={18} className="shrink-0 mt-0.5 text-rose-400" />
              <span>{errorText}</span>
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="tv-auth-email" className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Adresse email
              </label>
              <div className="relative">
                <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  id="tv-auth-email"
                  type="email"
                  required
                  data-tv-focusable="true"
                  data-tv-autofocus="true"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ton@email.com"
                  className="w-full rounded-2xl border border-white/15 bg-black/45 pl-12 pr-4 py-4 text-lg text-white placeholder:text-zinc-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tv-auth-pass" className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Mot de passe
              </label>
              <div className="relative">
                <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  id="tv-auth-pass"
                  type="password"
                  required
                  minLength={6}
                  data-tv-focusable="true"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-2xl border border-white/15 bg-black/45 pl-12 pr-4 py-4 text-lg text-white placeholder:text-zinc-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              data-tv-focusable="true"
              data-tv-scale="pill"
              className="w-full rounded-2xl bg-[#8C271E] hover:bg-[#A63126] text-white py-4 text-lg font-bold flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
            >
              {busy ? <Loader2 size={20} className="animate-spin" /> : null}
              <span>Se connecter</span>
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <span className="border-t border-white/10 w-full" />
            <span className="bg-[#141010] px-3 text-xs uppercase tracking-widest text-zinc-500">
              ou
            </span>
            <span className="border-t border-white/10 w-full" />
          </div>

          <button
            type="button"
            disabled={busy}
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={() => void handleGoogleLogin()}
            className="w-full rounded-2xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white py-3.5 text-base font-semibold flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.35-1.52 3.96-5.27 3.96-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 3.77 14.69 2.8 12.17 2.8 6.99 2.8 2.8 6.99 2.8 12.17s4.19 9.37 9.37 9.37c5.41 0 9-3.8 9-9.16 0-.62-.07-1.08-.15-1.28z"
              />
            </svg>
            <span>Continuer avec Google (navigateurs compatibles popup)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
