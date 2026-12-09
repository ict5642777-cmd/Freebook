import React, { useEffect, useState } from 'react';
import {
  Shield,
  ShieldAlert,
  Lock,
  LogOut,
  ArrowLeft,
  BarChart3,
  Users,
  EyeOff,
  Flag,
  CheckCircle2,
  DollarSign,
  Settings,
  FileText,
} from 'lucide-react';
import {
  adminApiFetch,
  setAdminAuthToken,
  setAdminUnauthorizedHandler,
} from '../lib/api';
import {
  AdminTabId,
  DEFAULT_ADMIN_PREFIX,
  getAdminTabPath,
} from '../lib/routes';
import { Avatar, FbSidebarItem, FreebookLogo } from './FbShared';
import { SuperAdminView } from './SuperAdminView';

const ADMIN_ROLES = ['super_admin', 'admin', 'finance_admin', 'content_moderator', 'support_agent'];

export function AdminPortal({
  adminTab,
  publicUser,
  onNavigatePath,
}: {
  adminTab: AdminTabId | 'login' | 'not_found';
  publicUser: any | null;
  onNavigatePath: (path: string, replace?: boolean) => void;
}) {
  const [bootstrap, setBootstrap] = useState<{
    superAdminExists: boolean;
    envPasscodeConfigured: boolean;
    siteName: string;
    adminRoutePrefix: string;
  } | null>(null);
  const [adminUser, setAdminUser] = useState<any>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  // Admin Login / First-run Claim form state
  const [mode, setMode] = useState<'login' | 'claim'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const adminPrefix = bootstrap?.adminRoutePrefix || DEFAULT_ADMIN_PREFIX;

  async function initAdminPortal() {
    setCheckingSession(true);
    try {
      const b = await adminApiFetch('/api/admin/auth/bootstrap');
      setBootstrap(b);
      if (!b.superAdminExists) {
        setMode('claim');
      }
      try {
        const me = await adminApiFetch('/api/admin/auth/me');
        setAdminUser(me.user || null);
      } catch {
        setAdminUser(null);
      }
    } catch {
      setAdminUser(null);
    } finally {
      setCheckingSession(false);
    }
  }

  useEffect(() => {
    setAdminUnauthorizedHandler(() => {
      setAdminUser(null);
      onNavigatePath(getAdminTabPath('login', adminPrefix), true);
    });
    initAdminPortal();
    return () => setAdminUnauthorizedHandler(null);
  }, []);

  // Redirect guards
  useEffect(() => {
    if (checkingSession) return;
    if (adminUser && adminTab === 'login') {
      onNavigatePath(getAdminTabPath('overview', adminPrefix), true);
    } else if (!adminUser && adminTab !== 'login' && adminTab !== 'not_found') {
      onNavigatePath(getAdminTabPath('login', adminPrefix), true);
    }
  }, [checkingSession, adminUser, adminTab, adminPrefix]);

  // If a signed-in normal (non-staff) user attempts to visit /control/* manually
  const isBlockedPublicUser =
    Boolean(publicUser) && !ADMIN_ROLES.includes(publicUser.role) && !adminUser;

  if (isBlockedPublicUser) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center px-4">
        <div className="fb-card max-w-[440px] w-full p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF0F2] text-[#E41E3F]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-[22px] font-bold text-[#050505]">Access Denied</h1>
            <p className="mt-1.5 text-[14px] text-[#65676B]">
              This area is restricted to authorized Freebook administrators. Your current account does not have permission to open this portal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigatePath('/feed')}
            className="fb-btn-primary inline-flex w-full items-center justify-center gap-2 py-2.5 text-[15px]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to Freebook</span>
          </button>
        </div>
      </div>
    );
  }

  if (checkingSession || !bootstrap) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center text-[15px] font-medium text-[#65676B]">
        Verifying administrator session...
      </div>
    );
  }

  async function handleAdminSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'claim') {
        const res = await adminApiFetch('/api/admin/auth/claim-super-admin', {
          method: 'POST',
          body: JSON.stringify({ email, fullName, password, passcode }),
        });
        setAdminAuthToken(res.token);
        setAdminUser(res.user);
      } else {
        const res = await adminApiFetch('/api/admin/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAdminAuthToken(res.token);
        setAdminUser(res.user);
      }
      onNavigatePath(getAdminTabPath('overview', adminPrefix), true);
    } catch (err: any) {
      setError(err.message || 'Administrator sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminLogout() {
    await adminApiFetch('/api/admin/auth/logout', { method: 'POST' }).catch(() => {});
    setAdminAuthToken(null);
    setAdminUser(null);
    setPassword('');
    onNavigatePath(getAdminTabPath('login', adminPrefix), true);
  }

  // Separate Admin Login Page (/control)
  if (!adminUser) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex flex-col justify-between">
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-12">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex items-center gap-2.5">
              <FreebookLogo size={42} />
              <span className="font-display text-[26px] font-extrabold tracking-tight text-[#050505]">
                Freebook Control
              </span>
            </div>
            <p className="mt-2 text-[14px] text-[#65676B]">
              Restricted administration portal for platform governance, moderation, and finance.
            </p>
          </div>

          <div className="fb-card p-6 shadow-[0_2px_4px_rgba(0,0,0,0.1),0_8px_16px_rgba(0,0,0,0.08)] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E6EB] pb-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#0866FF]" />
                <h1 className="text-[17px] font-bold text-[#050505]">
                  {mode === 'claim' && !bootstrap.superAdminExists ? 'Initialize Super Admin' : 'Administrator Sign In'}
                </h1>
              </div>
              {!bootstrap.superAdminExists && (
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'claim' ? 'login' : 'claim');
                    setError('');
                  }}
                  className="text-[13px] font-semibold text-[#0866FF] hover:underline"
                >
                  {mode === 'claim' ? 'Staff Login' : 'First-Run Setup'}
                </button>
              )}
            </div>

            {mode === 'claim' && !bootstrap.superAdminExists && (
              <div className="rounded-md bg-[#E7F3FF] px-3 py-2 text-[12px] text-[#050505]">
                First-run setup: Create the primary Super Admin account. Once created, this setup form locks permanently.
              </div>
            )}

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleAdminSubmit} className="space-y-3">
              {mode === 'claim' && !bootstrap.superAdminExists && (
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Administrator full name"
                  className="fb-input w-full px-3.5 py-2.5 text-[15px]"
                />
              )}

              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Admin email</label>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@freebook.social"
                  className="fb-input w-full px-3.5 py-2.5 text-[15px]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Password</label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  minLength={mode === 'claim' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'claim' ? 'Create password (min 8 chars)' : 'Enter password'}
                  className="fb-input w-full px-3.5 py-2.5 text-[15px]"
                />
              </div>

              {mode === 'claim' && !bootstrap.superAdminExists && bootstrap.envPasscodeConfigured && (
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Bootstrap passcode</label>
                  <input
                    type="password"
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Configured ADMIN_PASSCODE"
                    className="fb-input w-full px-3.5 py-2.5 text-[15px]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="fb-btn-primary w-full py-2.5 text-[15px] disabled:opacity-60"
              >
                {busy
                  ? 'Authenticating...'
                  : mode === 'claim' && !bootstrap.superAdminExists
                  ? 'Create Super Admin & Continue'
                  : 'Sign In to Admin Panel'}
              </button>
            </form>

            <div className="border-t border-[#E4E6EB] pt-3 text-center">
              <button
                type="button"
                onClick={() => onNavigatePath('/')}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#65676B] hover:text-[#050505]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Freebook Public Site</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Authenticated Admin Workspace (/control/*)
  const role = adminUser.role;
  const isSuper = role === 'super_admin';
  const canFinance = role === 'super_admin' || role === 'finance_admin';
  const canMod = role === 'super_admin' || role === 'admin' || role === 'content_moderator';
  const canUsers = role === 'super_admin' || role === 'admin';

  const sidebarLinks: { id: AdminTabId; label: string; icon: React.ComponentType<{ className?: string }>; show: boolean }[] = [
    { id: 'overview', label: 'Admin Dashboard', icon: Shield, show: true },
    { id: 'users', label: 'User Management', icon: Users, show: canMod },
    { id: 'moderation', label: 'Post Management', icon: EyeOff, show: canMod },
    { id: 'reports', label: 'Reports', icon: Flag, show: canMod },
    { id: 'monetization', label: 'Monetization', icon: CheckCircle2, show: canUsers || canFinance },
    { id: 'finance', label: 'Payment Management', icon: DollarSign, show: canFinance },
    { id: 'analytics', label: 'Platform Analytics', icon: BarChart3, show: true },
    { id: 'settings', label: 'Admin Settings', icon: Settings, show: isSuper },
    { id: 'audit', label: 'Audit Logs', icon: FileText, show: canUsers || canFinance },
  ];
  const visibleSidebar = sidebarLinks.filter((s) => s.show);

  const activeAdminTab: AdminTabId =
    adminTab === 'login' || adminTab === 'not_found' ? 'overview' : adminTab;

  return (
    <div className="min-h-screen bg-[#F0F2F5] text-[#050505]">
      {/* Dedicated Admin Top Header */}
      <header className="fixed top-0 inset-x-0 z-40 h-14 bg-white border-b border-[#CED0D4] px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigatePath(getAdminTabPath('overview', adminPrefix))}
            className="flex items-center gap-2.5 shrink-0"
          >
            <FreebookLogo size={36} />
            <span className="font-display text-[19px] font-bold tracking-tight text-[#050505] whitespace-nowrap">
              Freebook Control
            </span>
          </button>
          <span className="hidden sm:inline text-[#CED0D4]" aria-hidden="true">|</span>
          <span className="hidden sm:inline text-[13px] font-semibold text-[#0866FF] capitalize whitespace-nowrap">
            {String(role).replace(/_/g, ' ')}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigatePath('/')}
            className="fb-btn-secondary hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Public Site</span>
          </button>
          <div className="flex items-center gap-2 px-2">
            <Avatar src={adminUser.avatar_url} name={adminUser.full_name} size={32} />
            <span className="hidden md:inline text-[13px] font-semibold text-[#050505] max-w-[140px] truncate">
              {adminUser.full_name}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAdminLogout}
            className="fb-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <div className="pt-14 flex flex-col lg:flex-row min-h-screen">
        {/* Admin Sidebar Navigation */}
        <aside className="w-full lg:w-[280px] xl:w-[300px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:overflow-y-auto fb-scrollbar">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
            {visibleSidebar.map((item) => (
              <div key={item.id} className="shrink-0 lg:w-full">
                <FbSidebarItem
                  icon={item.icon}
                  label={item.label}
                  active={activeAdminTab === item.id}
                  onClick={() => onNavigatePath(getAdminTabPath(item.id, adminPrefix))}
                />
              </div>
            ))}
          </nav>
        </aside>

        {/* Admin Workspace Main Content */}
        <main className="flex-1 min-w-0 p-3 sm:p-6 pb-16">
          <div className="mx-auto max-w-[1120px]">
            {adminTab === 'not_found' ? (
              <div className="fb-card p-10 text-center space-y-3">
                <div className="text-[22px] font-bold text-[#050505]">Admin Page Not Found</div>
                <p className="text-[14px] text-[#65676B]">
                  The requested administration route does not exist.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigatePath(getAdminTabPath('overview', adminPrefix))}
                  className="fb-btn-primary px-5 py-2 text-[14px]"
                >
                  Go to Admin Dashboard
                </button>
              </div>
            ) : (
              <SuperAdminView
                currentUser={adminUser}
                activeTab={activeAdminTab}
                onTabChange={(nextTab) => onNavigatePath(getAdminTabPath(nextTab, adminPrefix))}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
