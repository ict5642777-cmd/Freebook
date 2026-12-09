import React, { useEffect, useState } from 'react';
import { apiFetch, setAuthToken } from '../lib/api';
import { Avatar } from './FbShared';

interface DemoUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  country: string;
  avatar_url?: string | null;
}

export function AuthGate({
  bootstrap,
  initialMode = 'home',
  onModeChange,
  onAuthenticated,
}: {
  bootstrap: {
    siteName: string;
    registrationEnabled?: boolean;
    demoUsers: DemoUser[];
    paymentMode: string;
  };
  initialMode?: 'home' | 'login' | 'signup';
  onModeChange?: (mode: 'home' | 'login' | 'signup') => void;
  onAuthenticated: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>(
    initialMode === 'signup' ? 'register' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [country, setCountry] = useState('US');
  const [language, setLanguage] = useState<'en' | 'bn'>('en');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode(initialMode === 'signup' ? 'register' : 'login');
    setError('');
  }, [initialMode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        const res = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, fullName, password, country, language }),
        });
        setAuthToken(res.token);
      } else {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
      }
      onAuthenticated();
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setMode('login');
    onModeChange?.('login');
    setEmail(demoEmail);
    setPassword('FreebookDemo2026!');
    setError('');
  }

  function switchTo(next: 'home' | 'login' | 'signup') {
    setMode(next === 'signup' ? 'register' : 'login');
    setError('');
    onModeChange?.(next);
  }

  return (
    <div className="min-h-screen bg-[#F0F2F5] flex flex-col justify-between">
      <div className="mx-auto flex w-full max-w-[980px] flex-1 flex-col items-center justify-center gap-10 px-4 py-10 lg:flex-row lg:items-start lg:pt-24">
        {/* Left: Freebook Public Brand & Demo Community Accounts */}
        <div className="w-full max-w-[500px] text-center lg:pt-6 lg:text-left">
          <button
            type="button"
            onClick={() => switchTo('home')}
            className="font-display text-[44px] font-extrabold tracking-tight text-[#0866FF] leading-none hover:opacity-90"
          >
            {(bootstrap.siteName || 'freebook').toLowerCase()}
          </button>
          <p className="mt-4 text-[22px] leading-snug text-[#050505] font-normal">
            Connect with friends, creators, and communities around you on Freebook.
          </p>

          {bootstrap.demoUsers?.length > 0 && (
            <div className="mt-8">
              <div className="mb-2.5 text-[13px] font-semibold text-[#65676B]">
                Recent Logins (Click an account · Password: <span className="font-mono-num">FreebookDemo2026!</span>)
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {bootstrap.demoUsers.slice(0, 6).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => fillDemo(u.email)}
                    className="group overflow-hidden rounded-lg border border-[#CED0D4] bg-white text-left shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-shadow hover:shadow-md"
                  >
                    <div className="flex h-24 items-center justify-center bg-[#E7F3FF]">
                      <Avatar src={u.avatar_url} name={u.full_name} size={56} />
                    </div>
                    <div className="p-2.5">
                      <div className="truncate text-[14px] font-semibold text-[#050505] group-hover:text-[#0866FF]">
                        {u.full_name}
                      </div>
                      <div className="truncate text-[11px] text-[#65676B]">
                        {u.role} · {u.country}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Clean Public User Login / Registration Card */}
        <div className="w-full max-w-[396px] shrink-0">
          <div className="rounded-lg bg-white p-4 shadow-[0_2px_4px_rgba(0,0,0,0.1),0_8px_16px_rgba(0,0,0,0.1)]">
            <div className="mb-3 flex items-center justify-between border-b border-[#E4E6EB] pb-2.5">
              <h1 className="text-[18px] font-bold text-[#050505]">
                {mode === 'register' ? 'Create a new account' : 'Log in to Freebook'}
              </h1>
              <span className="text-[12px] font-medium text-[#65676B]">
                {mode === 'register' ? 'Quick and easy' : 'Welcome back'}
              </span>
            </div>

            {error && (
              <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' && (
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-md border border-[#CED0D4] px-3.5 py-3 text-[15px] text-[#050505] outline-none focus:border-[#0866FF]"
                />
              )}

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-md border border-[#CED0D4] px-3.5 py-3 text-[15px] text-[#050505] outline-none focus:border-[#0866FF]"
              />

              <input
                type="password"
                required
                minLength={mode === 'login' ? 1 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? 'Password' : 'New password (min 8 characters)'}
                className="w-full rounded-md border border-[#CED0D4] px-3.5 py-3 text-[15px] text-[#050505] outline-none focus:border-[#0866FF]"
              />

              {mode === 'register' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="rounded-md border border-[#CED0D4] bg-white px-3 py-2.5 text-[14px] text-[#050505] outline-none focus:border-[#0866FF]"
                  >
                    <option value="US">United States (US)</option>
                    <option value="BD">Bangladesh (BD)</option>
                    <option value="GB">United Kingdom (GB)</option>
                    <option value="CA">Canada (CA)</option>
                    <option value="IN">India (IN)</option>
                    <option value="SG">Singapore (SG)</option>
                    <option value="DE">Germany (DE)</option>
                  </select>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'en' | 'bn')}
                    className="rounded-md border border-[#CED0D4] bg-white px-3 py-2.5 text-[14px] text-[#050505] outline-none focus:border-[#0866FF]"
                  >
                    <option value="en">English</option>
                    <option value="bn">বাংলা</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-[#0866FF] py-2.5 text-[17px] font-bold text-white transition-colors hover:bg-[#0756D6] disabled:opacity-60"
              >
                {busy
                  ? 'Signing in...'
                  : mode === 'register'
                  ? 'Sign Up'
                  : 'Log In'}
              </button>
            </form>

            <div className="my-4 border-t border-[#DADDE1]" />

            <div className="text-center">
              {mode !== 'register' ? (
                <button
                  type="button"
                  onClick={() => switchTo('signup')}
                  className="rounded-md bg-[#42B72A] px-5 py-2.5 text-[15px] font-bold text-white transition-colors hover:bg-[#36A420]"
                >
                  Create new account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchTo('login')}
                  className="text-[14px] font-semibold text-[#0866FF] hover:underline"
                >
                  Already have an account? Log In
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="bg-white py-5 text-center text-[12px] text-[#65676B]">
        <div className="mx-auto max-w-[980px] px-4">
          English (US) · বাংলা · Freebook © 2026
        </div>
      </footer>
    </div>
  );
}
