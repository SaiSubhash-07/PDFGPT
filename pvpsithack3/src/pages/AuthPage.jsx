import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LiquidEnvironment } from '../components/liquid/LiquidEnvironment';
import { StudioHeroIllustration } from '../components/liquid/StudioHeroIllustration';
import { GlassInput, GlassSelect } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';
import {
  EditorialBurstMarks,
  EditorialMonogramBadge,
  EditorialPaletteMark,
  HandDrawnLoopArrow,
  OrganicTerracottaBlob,
  PdfGptMascot,
  StudioStarburstMark,
  StudioWindowFrame,
  TerracottaBrushUnderline,
} from '../components/editorial/EditorialMotifs';

/**
 * Cinematic Glassy Liquid Auth Split Screen
 * Preserves full JWT/bcrypt login, signup, validation impact-shake, password toggle,
 * optical refraction defs, and interactive 3D amber-glass sculpture showcase.
 */
export function AuthPage() {
  const { login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const initialResetToken =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('reset_token') || ''
      : '';

  const [mode, setMode] = useState(initialResetToken ? 'reset' : 'login');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [showPassword, setShowPassword] = useState(false);
  const [knowledgeLevel, setKnowledgeLevel] = useState('intermediate');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [errorKind, setErrorKind] = useState('');
  const [shake, setShake] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [zoomingOut, setZoomingOut] = useState(false);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 360);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setErrorKind('');
    setNotice('');

    if (mode === 'forgot') {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        setError('Enter a valid email address.');
        setErrorKind('validation');
        triggerShake();
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiRequest('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: trimmedEmail }),
        });
        setNotice(res.message || 'If an account exists, reset instructions have been sent.');
      } catch (err) {
        triggerShake();
        setError(err?.message || 'Unable to send reset request.');
        setErrorKind('auth');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (!resetToken.trim()) {
        setError('Enter your password reset token.');
        setErrorKind('validation');
        triggerShake();
        return;
      }
      if (password.length < 6) {
        setError('New password must be at least 6 characters.');
        setErrorKind('validation');
        triggerShake();
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        setErrorKind('validation');
        triggerShake();
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiRequest('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken.trim(), new_password: password }),
        });
        setPassword('');
        setConfirmPassword('');
        setResetToken('');
        if (typeof window !== 'undefined' && window.location.search.includes('reset_token')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
        setMode('login');
        setNotice(res.message || 'Password updated cleanly. Please sign in.');
      } catch (err) {
        triggerShake();
        setError(err?.message || 'Password reset failed.');
        setErrorKind('auth');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      setErrorKind('validation');
      triggerShake();
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      setErrorKind('validation');
      triggerShake();
      return;
    }
    if (mode === 'register' && fullName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      setErrorKind('validation');
      triggerShake();
      return;
    }

    setSubmitting(true);
    try {
      setZoomingOut(true);
      if (mode === 'login') {
        await login(trimmedEmail, password);
      } else {
        await register(trimmedEmail, fullName.trim(), password, knowledgeLevel);
      }
    } catch (err) {
      setZoomingOut(false);
      triggerShake();
      const msg = err?.message || 'Authentication failed';
      if (err?.isNetworkError || err?.status === 0 || err?.status >= 502 || msg.toLowerCase().includes('network')) {
        setError(msg || 'Unable to reach the PDFGPT server. Verify your connection or backend status.');
        setErrorKind('network');
      } else {
        setError(msg);
        setErrorKind('auth');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`min-h-screen relative overflow-hidden text-[var(--ink)] flex flex-col justify-between px-5 py-6 sm:px-8 lg:px-12 transition-all duration-300 ${
        zoomingOut ? 'scale-[1.01] opacity-90' : 'scale-100 opacity-100'
      }`}
    >
      <LiquidEnvironment />

      {/* Large Organic Sweeping Terracotta Anchor Shape (Claude Creative Studio Motif) */}
      <OrganicTerracottaBlob
        className="w-[540px] h-[540px] sm:w-[680px] sm:h-[680px] -right-32 top-8 lg:top-6 pointer-events-none select-none opacity-90 dark:opacity-80"
      />

      {/* Minimal Editorial Studio Header */}
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <EditorialMonogramBadge label="P" />
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-3">
            <span className="font-display font-bold text-xl tracking-tight text-[var(--ink)]">
              PDF<span className="text-[#D95732]">GPT</span>
            </span>
            <span className="font-editorial italic text-base sm:text-lg text-[#D95732] font-medium">
              Beyond Pages. Beyond Possibilities.
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => toggleTheme(e)}
          className="p-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-[var(--ink)] hover:border-[#D95732] shadow-xs cursor-pointer transition-colors"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#D95732]" />
          ) : (
            <Moon className="w-4 h-4 text-[#171714]" />
          )}
        </button>
      </header>

      {/* Asymmetrical Editorial Poster + Floating Window Auth Split */}
      <div className="max-w-6xl w-full mx-auto my-auto py-8 lg:py-10 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center relative z-10">
        {/* Right Floating Browser Window Card (Order 1 on mobile for fast sign-in, Order 2 on desktop) */}
        <div className="order-1 lg:order-2 lg:col-span-5 relative pt-4 lg:pt-8">
          <HandDrawnLoopArrow className="hidden sm:block w-28 h-16 text-[var(--ink)] -top-8 left-6" />
          <EditorialBurstMarks className="hidden sm:block w-14 h-12 text-[var(--ink)] -top-6 -right-4" />

          <StudioWindowFrame
            title="pdfgpt.auth"
            actionLabel={
              mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Studio'
                : mode === 'forgot'
                ? 'Recover'
                : 'Reset'
            }
            className="liquid-hero-reveal"
          >
            <div className="p-5 sm:p-7">
              <div className="mb-5 flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
                    {mode === 'login'
                      ? 'Sign in to your studio'
                      : mode === 'register'
                      ? 'Create your studio'
                      : mode === 'forgot'
                      ? 'Recover studio access'
                      : 'Set a new password'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-1 leading-relaxed">
                    {mode === 'login'
                      ? 'Return to your grounded workshop notes, quizzes, and research threads.'
                      : mode === 'register'
                      ? 'Private workspace with isolated FAISS + BM25 citation indexes.'
                      : mode === 'forgot'
                      ? 'Enter your email address to receive time-limited reset instructions.'
                      : 'Choose a new password with at least 6 characters.'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#E8D8CA] dark:bg-[#2D2923] border border-[#D95732]/30 text-[11px] font-semibold text-[#D95732] shrink-0">
                  {mode === 'login'
                    ? 'Member'
                    : mode === 'register'
                    ? 'New Account'
                    : 'Recovery'}
                </span>
              </div>

              {(mode === 'login' || mode === 'register') && (
                <div className="flex gap-1.5 p-1 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                      setNotice('');
                    }}
                    className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      mode === 'login'
                        ? 'bg-[#D95732] text-white shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                      setNotice('');
                    }}
                    className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      mode === 'register'
                        ? 'bg-[#D95732] text-white shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className={`space-y-4 ${shake ? 'impact-shake' : ''}`}>
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-fullname" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Full Name
                    </label>
                    <GlassInput
                      id="auth-fullname"
                      icon={User}
                      required
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                    />
                  </div>
                )}

                {mode !== 'reset' && (
                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Email Address
                    </label>
                    <GlassInput
                      id="auth-email"
                      icon={Mail}
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@university.edu"
                    />
                  </div>
                )}

                {mode === 'reset' && (
                  <div>
                    <label htmlFor="auth-reset-token" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Reset Token
                    </label>
                    <GlassInput
                      id="auth-reset-token"
                      icon={Lock}
                      required
                      type="text"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste token from reset email"
                    />
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="block text-xs font-semibold text-[var(--ink)]">
                        {mode === 'reset' ? 'New Password' : 'Password'}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setError('');
                            setNotice('');
                          }}
                          className="text-[11px] font-semibold text-[#D95732] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <GlassInput
                        id="auth-password"
                        icon={Lock}
                        required
                        minLength={6}
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--ink-secondary)] hover:text-[#D95732] cursor-pointer z-10"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'reset' && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Confirm Password
                    </label>
                    <GlassInput
                      id="auth-confirm-password"
                      icon={Lock}
                      required
                      minLength={6}
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                    />
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-level" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Study Level
                    </label>
                    <GlassSelect
                      id="auth-level"
                      value={knowledgeLevel}
                      onChange={(e) => setKnowledgeLevel(e.target.value)}
                      className="w-full"
                    >
                      <option value="beginner">Beginner — Step-by-step intuition</option>
                      <option value="intermediate">Intermediate — Balanced depth</option>
                      <option value="advanced">Advanced — Formal mechanisms</option>
                    </GlassSelect>
                  </div>
                )}

                {notice && (
                  <div
                    role="status"
                    className="p-3 rounded-xl border bg-[#3E7B5E]/14 border-[#3E7B5E]/40 text-xs font-semibold text-[#3E7B5E] dark:text-emerald-300"
                  >
                    {notice}
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className={`p-3 rounded-xl border text-xs font-semibold ${
                      errorKind === 'network'
                        ? 'bg-[#E8D8CA]/75 border-[#D95732]/45 text-[var(--ink)]'
                        : 'bg-rose-500/12 border-rose-500/40 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {error}
                  </div>
                )}

                <LiquidWaveButton type="submit" size="lg" disabled={submitting} icon={ArrowRight} className="w-full">
                  {submitting
                    ? 'Processing...'
                    : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                    ? 'Create Account'
                    : mode === 'forgot'
                    ? 'Send Reset Link'
                    : 'Update Password'}
                </LiquidWaveButton>

                {(mode === 'forgot' || mode === 'reset') && (
                  <div className="flex items-center justify-between pt-1 text-xs text-[var(--ink-secondary)]">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError('');
                        setNotice('');
                      }}
                      className="hover:text-[#D95732] font-semibold cursor-pointer"
                    >
                      ← Back to Sign In
                    </button>
                    {mode === 'forgot' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setError('');
                        }}
                        className="hover:text-[#D95732] font-semibold cursor-pointer"
                      >
                        Have a reset token?
                      </button>
                    )}
                  </div>
                )}
              </form>
            </div>
          </StudioWindowFrame>
        </div>

        {/* Left Warm Editorial Poster Composition */}
        <div className="order-2 lg:order-1 lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[var(--surface-card)] border border-[var(--border-neutral)] text-xs font-semibold text-[#D95732] shadow-xs">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Read · Ask · Understand · Master</span>
          </div>

          <div className="grid sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-8 space-y-3.5">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-display font-extrabold leading-[1.03] tracking-tight text-[var(--ink)] kinetic-heading-enter">
                Beyond Pages.
                <span className="block font-editorial italic font-semibold text-[#D95732] mt-1">
                  Beyond Possibilities:
                </span>
              </h1>
              <TerracottaBrushUnderline className="w-64 sm:w-72" />
              <p className="font-editorial text-xl sm:text-[22px] text-[var(--ink)] leading-snug max-w-lg kinetic-sub-enter">
                Hacks, citations, interactive 3D concept labs & Socratic study mentoring crafted directly from your real PDFs and notes.
              </p>
            </div>

            <div className="sm:col-span-4 flex flex-col items-center gap-3">
              <div className="rounded-3xl bg-[#171714] px-5 py-4 border border-[#E8D8CA]/20 shadow-[var(--shadow-liquid-3)] flex flex-col items-center text-center gap-2">
                <PdfGptMascot className="w-16 h-16" />
                <div className="font-display font-bold text-sm text-[#F1E5DA]">
                  PDF<span className="text-[#D95732]">GPT</span>
                </div>
                <StudioHeroIllustration variant="login" active={!submitting} className="hidden xl:flex scale-75 -my-4" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <EditorialPaletteMark className="w-7 h-7" />
            <StudioStarburstMark className="w-8 h-8" />
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Warm Editorial Research Architecture
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5 pt-1">
            {[
              { tag: '01', title: 'Hybrid RAG', note: 'FAISS + BM25 RRF verification' },
              { tag: '02', title: 'Adaptive Labs', note: 'Custom quizzes & SM-2 flashcards' },
              { tag: '03', title: '3D Concept Lab', note: 'Mind maps & interactive graphs' },
            ].map((item) => (
              <div
                key={item.tag}
                className="p-4 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-xs hover:border-[#D95732]/45 transition-colors"
              >
                <div className="font-mono text-[11px] font-bold text-[#D95732] mb-1">{item.tag}</div>
                <div className="font-display font-bold text-base text-[var(--ink)]">{item.title}</div>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{item.note}</p>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 pt-1 text-xs text-[var(--ink-secondary)]">
            <span className="w-8 h-8 rounded-full bg-[#E8D8CA] dark:bg-[#2D2923] border border-[#D95732]/30 flex items-center justify-center text-[#D95732]">
              <BookOpen className="w-4 h-4" />
            </span>
            <span>Isolated document chunks, live page highlights & verified references</span>
          </div>
        </div>
      </div>

      <footer className="max-w-6xl w-full mx-auto text-center sm:text-left text-xs text-[var(--ink-secondary)] relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-neutral)] pt-4">
        <span className="flex items-center gap-2">
          <strong className="text-[var(--ink)]">PDFGPT</strong>
          <span>—</span>
          <span className="font-editorial italic text-sm text-[#D95732]">Beyond Pages. Beyond Possibilities.</span>
        </span>
        <span className="font-mono text-[11px]">FAISS • BM25 • Semantic RAG • Groq Inference</span>
      </footer>
    </div>
  );
}
