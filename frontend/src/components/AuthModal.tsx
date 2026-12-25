'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Loader2, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { ApiError, login, signup } from '@/lib/api';
import { AuthState } from '@/types/match';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'signup';
  onClose: () => void;
  onSuccess: (auth: AuthState) => void;
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result =
        mode === 'signup'
          ? await signup({ name: name.trim(), email: email.trim(), password })
          : await login({ email: email.trim(), password });

      onSuccess(result);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-bg-deep/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md overflow-hidden shadow-2xl shadow-black/50">
        {mode === 'login' && (
          <div className="absolute top-0 inset-x-0 h-16 bg-gradient-to-b from-accent/30 via-accent/5 to-transparent shadow-[0_0_20px_#10b981]/30" />
        )}
        <div className="relative flex min-h-[360px] flex-col bg-bg-deep/95 px-6 py-5 sm:rounded-2xl shadow-[0_0_30px_rgba(16,185,129,0.15)] border border-border-glow">
                      <div className="mx-auto max-w-md">
            <div className="flex items-center justify-between border-b border-line/95 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent-light shadow-md shadow-accent/25 animate-neon-pulse">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="auth-modal-title" className="text-base font-bold text-text-primary">
                    {mode === 'login' ? 'Sign in to Krikbuzz' : 'Create Fan Account'}
                  </h2>
                  <p className="text-xs text-text-dim">
                    Predict overs and join live match chat
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close authentication modal"
                className="btn-premium rounded-lg p-1.5 text-text-dim transition hover:bg-line/80 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              className="mb-4 grid grid-cols-2 rounded-xl border border-line/95 bg-bg-deep/90 p-1 shadow-sm"
              role="tablist"
              aria-label="Authentication mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`relative rounded-lg py-1.5 text-xs font-semibold transition-colors duration-200 ${mode === 'login'
                    ? 'bg-accent text-bg-deep shadow-md shadow-accent/20'
                    : 'text-text-dim hover:text-text-primary'}
                `}
              >
                Log In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`relative rounded-lg py-1.5 text-xs font-semibold transition-colors duration-200 ${mode === 'signup'
                    ? 'bg-accent text-bg-deep shadow-md shadow-accent/20'
                    : 'text-text-dim hover:text-text-primary'}
                `}
              >
                Sign Up
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose/50 bg-rose/8 px-3.5 py-2.5 text-xs text-rose shadow-[0_0_10px_#f43f5e]/30"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="mb-1 block text-xs font-medium text-text-dim"
                  >
                    Display Name
                  </label>
                  <div className="relative">
                      <User
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-dim"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Virat Fan"
                        className="w-full rounded-xl border border-line/90 bg-bg-deep py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder-text-dim shadow-sm shadow-[0_0_6px_rgba(0,0,0,0.3)] focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1 block text-xs font-medium text-text-dim"
                >
                  Email
                </label>
                <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-dim"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="fan@krikbuzz.live"
                        className="w-full rounded-xl border border-line/90 bg-bg-deep py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder-text-dim shadow-sm shadow-[0_0_6px_rgba(0,0,0,0.3)] focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1 block text-xs font-medium text-text-dim"
                >
                  Password
                </label>
                <div className="relative">
                        <Lock
                          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-dim"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-password"
                          type="password"
                          required
                          minLength={6}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••"
                          className="w-full rounded-xl border border-line/90 bg-bg-deep py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder-text-dim shadow-sm shadow-[0_0_6px_rgba(0,0,0,0.3)] focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-premium mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-bold text-bg-deep transition-colors duration-200 hover:bg-accent-light hover:shadow-xl hover:shadow-accent/40 disabled:cursor-not-allowed disabled:opacity-60 shadow-lg shadow-accent/30 animate-neon-pulse"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />}
                {mode === 'login' ? 'Log In' : 'Create Account'}
              </button>
            </form>

            {mode === 'login' && (
              <div className="mt-4 rounded-xl border border-line/80 bg-bg-deep/80 p-3.5 text-[11px] text-text-dim shadow-[0_0_8px_rgba(0,0,0,0.3)]">
                <span className="font-semibold text-text-primary">Demo credentials:</span>{' '}
                Fan <code className="text-accent-light">fan@krikbuzz.live / fan123</code> ·
                Admin <code className="text-amber">admin@krikbuzz.live / admin123</code>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
