import React, { useEffect, useState } from 'react';
import {
  Shield,
  Users,
  DollarSign,
  Megaphone,
  Flag,
  Settings,
  FileText,
  Download,
  BarChart3,
  AlertTriangle,
  CheckCircle2,
  Search,
  EyeOff,
} from 'lucide-react';
import { adminApiFetch as apiFetch, downloadCsv } from '../lib/api';
import { AreaMetricChart, BarComparisonChart } from './Charts';

type AdminTab =
  | 'overview'
  | 'users'
  | 'moderation'
  | 'reports'
  | 'monetization'
  | 'finance'
  | 'analytics'
  | 'settings'
  | 'audit';

export function SuperAdminView({
  currentUser,
  activeTab,
  onTabChange,
}: {
  currentUser: any;
  activeTab?: AdminTab;
  onTabChange?: (tab: AdminTab) => void;
}) {
  const role = currentUser.role;
  const isSuper = role === 'super_admin';
  const canFinance = role === 'super_admin' || role === 'finance_admin';
  const canMod = role === 'super_admin' || role === 'admin' || role === 'content_moderator';
  const canUsers = role === 'super_admin' || role === 'admin';

  const [tab, setTab] = useState<AdminTab>(activeTab || 'overview');
  useEffect(() => {
    if (activeTab && activeTab !== tab) {
      setTab(activeTab);
    }
  }, [activeTab]);

  function selectTab(next: AdminTab) {
    setTab(next);
    onTabChange?.(next);
  }
  const [overview, setOverview] = useState<any>(null);
  const [monData, setMonData] = useState<any>(null);
  const [finData, setFinData] = useState<any>(null);
  const [adsList, setAdsList] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [modData, setModData] = useState<any>(null);
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'resolved_removed' | 'dismissed'>('all');
  const [settingsData, setSettingsData] = useState<any>({});
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  // Editable Program Rules (Super Admin)
  const [editingProgram, setEditingProgram] = useState<any>(null);
  const [giftsList, setGiftsList] = useState<any[]>([]);
  const [editingGift, setEditingGift] = useState<any>(null);

  // Confirm destructive action inline
  const [pendingConfirm, setPendingConfirm] = useState<{ label: string; action: () => Promise<void> } | null>(null);

  // Refund form
  const [refundUserId, setRefundUserId] = useState('');
  const [refundAmount, setRefundAmount] = useState('10');
  const [refundReason, setRefundReason] = useState('');

  async function loadTabData(targetTab: AdminTab = tab) {
    setLoading(true);
    try {
      const ov = await apiFetch('/api/admin/overview');
      setOverview(ov);

      if (targetTab === 'monetization' && (canUsers || canFinance)) {
        const [m, g] = await Promise.all([
          apiFetch('/api/admin/monetization'),
          canFinance ? apiFetch('/api/admin/gifts') : Promise.resolve({ gifts: [] }),
        ]);
        setMonData(m);
        setGiftsList(g.gifts || []);
      }
      if (targetTab === 'finance' && canFinance) {
        const f = await apiFetch('/api/admin/finance');
        setFinData(f);
      }
      if (targetTab === 'moderation' && canMod) {
        const [mr, a] = await Promise.all([
          apiFetch('/api/admin/moderation'),
          apiFetch('/api/admin/ads'),
        ]);
        setModData(mr);
        setAdsList(a.campaigns || []);
      }
      if (targetTab === 'reports' && canMod) {
        const mr = await apiFetch('/api/admin/moderation');
        setModData(mr);
      }
      if (targetTab === 'users' && canMod) {
        const u = await apiFetch(`/api/admin/users?q=${encodeURIComponent(userSearch)}`);
        setUsersList(u.users || []);
      }
      if (targetTab === 'settings' && isSuper) {
        const s = await apiFetch('/api/admin/settings');
        setSettingsData(s.settings || {});
      }
      if (targetTab === 'audit' && (canUsers || canFinance)) {
        const l = await apiFetch('/api/admin/audit-logs');
        setAuditLogs(l.logs || []);
      }
    } catch (err: any) {
      setNotice(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTabData(tab);
  }, [tab]);

  async function decideMonetization(appId: string, decision: string) {
    await apiFetch(`/api/admin/monetization/applications/${appId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        decision,
        reason: decision === 'Rejected' ? 'Does not currently meet original content or eligibility guidelines.' : undefined,
      }),
    });
    setNotice(`Application marked ${decision}.`);
    await loadTabData('monetization');
  }

  async function saveProgramRules(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProgram) return;
    await apiFetch(`/api/admin/monetization/programs/${editingProgram.program_key}`, {
      method: 'PATCH',
      body: JSON.stringify({
        minFollowers: Number(editingProgram.min_followers),
        minVideoViews: Number(editingProgram.min_video_views),
        minWatchTimeMinutes: Number(editingProgram.min_watch_time_minutes),
        minAccountAgeDays: Number(editingProgram.min_account_age_days),
        minOriginalScore: Number(editingProgram.min_original_score),
        maxPolicyViolations: Number(editingProgram.max_policy_violations),
        allowedCountries: String(editingProgram.allowed_countries_str || '')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        creatorSharePct: Number(editingProgram.creator_share_pct),
        platformSharePct: Number(editingProgram.platform_share_pct),
        providerFeePct: Number(editingProgram.provider_fee_pct),
        taxWithholdingPct: Number(editingProgram.tax_withholding_pct),
      }),
    });
    setEditingProgram(null);
    setNotice('Program eligibility and revenue-sharing rules updated.');
    await loadTabData('monetization');
  }

  async function saveGiftPrice(e: React.FormEvent) {
    e.preventDefault();
    if (!editingGift) return;
    await apiFetch(`/api/admin/gifts/${editingGift.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        starCost: Number(editingGift.star_cost),
        usdValue: Number(editingGift.usd_value),
      }),
    });
    setEditingGift(null);
    setNotice('Virtual gift pricing updated and logged.');
    await loadTabData('monetization');
  }

  async function handlePayoutAction(id: string, action: string) {
    await apiFetch(`/api/admin/payouts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    setNotice(`Payout ${id} updated (${action}).`);
    await loadTabData('finance');
  }

  async function handleTestSignedWebhook(payoutId: string) {
    const sigRes = await apiFetch(`/api/admin/payouts/${payoutId}/test-webhook`, { method: 'POST' });
    const whRes = await apiFetch('/api/webhooks/payment', {
      method: 'POST',
      headers: { [sigRes.headerName]: sigRes.signatureHex },
      body: JSON.stringify(sigRes.eventPayload),
    });
    setNotice(`Signed webhook verified & processed (${whRes.status}): ${whRes.eventId}`);
    await loadTabData('finance');
  }

  async function handleIssueRefund(e: React.FormEvent) {
    e.preventDefault();
    const res = await apiFetch('/api/admin/refunds', {
      method: 'POST',
      body: JSON.stringify({ userId: refundUserId, amount: Number(refundAmount), reason: refundReason }),
    });
    setNotice(`Refund recorded in immutable ledger (${res.transactionId}).`);
    setRefundReason('');
    await loadTabData('finance');
  }

  async function handleAdDecision(id: string, decision: string) {
    await apiFetch(`/api/admin/ads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    });
    setNotice(`Ad campaign updated to ${decision}.`);
    await loadTabData('moderation');
  }

  async function handlePostModeration(postId: string, status: 'published' | 'removed') {
    await apiFetch(`/api/admin/posts/${postId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setNotice(`Post status updated to ${status}.`);
    await loadTabData('moderation');
  }

  async function handleUserUpdate(userId: string, payload: Record<string, unknown>) {
    await apiFetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setNotice('User account updated & logged.');
    await loadTabData('users');
  }

  async function handleModerationDecision(id: string, status: string, removeContent: boolean) {
    await apiFetch(`/api/admin/moderation/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, removeContent }),
    });
    setNotice(`Report marked ${status}.`);
    await loadTabData('reports');
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settingsData),
    });
    setNotice('Platform settings saved and audited.');
  }

  const allTabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; show: boolean }[] = [
    { id: 'overview', label: 'Super Admin', icon: Shield, show: true },
    { id: 'users', label: 'User Management', icon: Users, show: canMod },
    { id: 'moderation', label: 'Content Moderation', icon: EyeOff, show: canMod },
    { id: 'reports', label: 'Reports', icon: Flag, show: canMod },
    { id: 'monetization', label: 'Monetization Approval', icon: CheckCircle2, show: canUsers || canFinance },
    { id: 'finance', label: 'Payment Management', icon: DollarSign, show: canFinance },
    { id: 'analytics', label: 'Platform Analytics', icon: BarChart3, show: true },
    { id: 'settings', label: 'Settings', icon: Settings, show: isSuper },
    { id: 'audit', label: 'Audit Logs', icon: FileText, show: canUsers || canFinance },
  ];
  const tabs = allTabs.filter((t) => t.show);

  const filteredUsers = usersList
    .filter((u) => (userRoleFilter === 'all' ? true : u.role === userRoleFilter))
    .filter((u) => (userStatusFilter === 'all' ? true : u.account_status === userStatusFilter));

  const filteredReports = (modData?.reports || []).filter((r: any) =>
    reportFilter === 'all' ? true : r.status === reportFilter
  );

  return (
    <div className="space-y-4">
      {notice && (
        <div className="fb-card flex items-center justify-between border border-[#0866FF]/30 bg-[#E7F3FF] px-4 py-2.5 text-[13px] font-medium text-[#050505]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {pendingConfirm && (
        <div className="fb-card flex flex-wrap items-center justify-between gap-3 border border-[#E41E3F]/40 bg-[#FFF0F2] px-4 py-3 text-[13px] text-[#050505]">
          <div className="flex items-center gap-2 font-semibold text-[#E41E3F]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Confirm action: {pendingConfirm.label}</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPendingConfirm(null)} className="fb-btn-secondary px-3 py-1.5 text-[13px]">
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await pendingConfirm.action();
                setPendingConfirm(null);
              }}
              className="rounded-md bg-[#E41E3F] px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#C81935]"
            >
              Confirm Execute
            </button>
          </div>
        </div>
      )}

      {/* Admin Header & Facebook Underline Sub-Navigation */}
      <div className="fb-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Shield className="h-5 w-5 text-[#0866FF]" />
              <h2 className="text-[20px] font-bold text-[#050505]">Freebook Admin Control</h2>
              <span className="text-[#65676B]" aria-hidden="true">·</span>
              <span className="text-[13px] font-semibold text-[#0866FF] capitalize">{String(role).replace(/_/g, ' ')}</span>
            </div>
            <p className="mt-0.5 text-[13px] text-[#65676B]">
              Signed in as {currentUser.full_name} · Centralized moderation, creator approvals, payment settlement, and platform settings.
            </p>
          </div>
          {overview && (
            <button
              type="button"
              onClick={() => downloadCsv('freebook-platform-analytics.csv', overview.analyticsRows || [])}
              className="fb-btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-[13px] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>Export Analytics CSV</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-t border-[#E4E6EB] px-3 sm:px-5 no-scrollbar">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`relative flex items-center gap-1.5 px-3 py-3 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#0866FF]' : 'text-[#65676B] hover:bg-[#F2F2F2] hover:text-[#050505]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {active && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t bg-[#0866FF]" />}
              </button>
            );
          })}
        </div>
      </div>

      {loading && !overview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => <div key={i} className="fb-card h-24 animate-pulse bg-white" />)}
          </div>
          <div className="fb-card h-64 animate-pulse bg-white" />
        </div>
      )}

      {/* ============================================================
          1. SUPER ADMIN DASHBOARD OVERVIEW
          ============================================================ */}
      {tab === 'overview' && overview && (
        <div className="space-y-4">
          {/* Actionable Review Queues */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Open Moderation Reports', count: overview.counts.openReports, target: 'reports' as AdminTab, sub: 'Trust & safety queue' },
              { label: 'Monetization Applications', count: overview.counts.pendingApps, target: 'monetization' as AdminTab, sub: 'Awaiting eligibility review' },
              { label: 'Pending Ad Reviews', count: overview.counts.pendingAds, target: 'moderation' as AdminTab, sub: 'Campaigns awaiting approval' },
              { label: 'Pending Payouts', count: overview.counts.pendingPayouts, target: 'finance' as AdminTab, sub: `$${Number(overview.pendingPayoutsAmount || 0).toFixed(2)} queued` },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => setTab(q.target)}
                className="fb-card p-4 text-left transition-colors hover:bg-[#F2F2F2]"
              >
                <div className="text-[13px] font-semibold text-[#65676B] truncate">{q.label}</div>
                <div className="mt-1 text-[22px] font-bold tabular-nums text-[#0866FF]">{q.count}</div>
                <div className="mt-0.5 text-[12px] text-[#65676B] truncate">{q.sub}</div>
              </button>
            ))}
          </div>

          {/* Key Platform Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total Accounts', val: overview.counts.totalUsers.toLocaleString(), sub: `${overview.counts.activeUsers} active` },
              { label: 'Published Content', val: overview.counts.totalPosts.toLocaleString(), sub: `${overview.counts.totalPages} pages · ${overview.counts.totalGroups} groups` },
              { label: 'Gross Platform Volume', val: `$${Number(overview.financeSummary.gross_volume).toFixed(2)}`, sub: `$${Number(overview.financeSummary.platform_revenue).toFixed(2)} platform share` },
              { label: 'Creator Payouts Settled', val: `$${Number(overview.payoutsTotal).toFixed(2)}`, sub: `$${Number(overview.refundsTotal || 0).toFixed(2)} refunds · ${overview.paymentFailures || 0} failures` },
            ].map((k) => (
              <div key={k.label} className="fb-card p-4">
                <div className="text-[13px] font-medium text-[#65676B]">{k.label}</div>
                <div className="mt-1 text-[22px] font-bold tabular-nums text-[#050505]">{k.val}</div>
                <div className="mt-1 text-[12px] text-[#65676B] tabular-nums">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Overview Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <AreaMetricChart
              title="Daily Active Users & Ad Revenue"
              subtitle="Platform usage vs daily ad monetization"
              primaryLabel="DAU"
              secondaryLabel="Ad Revenue ($)"
              data={(overview.analyticsRows || []).map((r: any) => ({
                label: r.metric_date,
                value: r.dau,
                secondary: r.ad_revenue,
              }))}
            />
            <BarComparisonChart
              title="Gross Volume by Revenue Stream"
              subtitle="Cumulative platform commissions & creator earnings"
              items={[
                { label: 'Video & Content Ads', value: Number(overview.financeSummary.ad_revenue || 0) },
                { label: 'Creator Subscriptions', value: Number(overview.financeSummary.subscription_revenue || 0) },
                { label: 'Stars & Virtual Gifts', value: Number(overview.financeSummary.gift_revenue || 0) },
                { label: 'Creator Revenue Share', value: Number(overview.financeSummary.creator_revenue || 0) },
              ]}
            />
          </div>
        </div>
      )}

      {/* ============================================================
          2. USER MANAGEMENT
          ============================================================ */}
      {tab === 'users' && (
        <div className="fb-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[16px] font-bold text-[#050505]">User & Role Management</h3>
              <p className="text-[13px] text-[#65676B]">Search accounts, manage verification badges, assign roles, or suspend accounts.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadTabData('users');
                }}
                className="flex items-center gap-2"
              >
                <div className="flex items-center rounded-full bg-[#F0F2F5] px-3 py-1.5">
                  <Search className="h-4 w-4 text-[#65676B]" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name or email..."
                    className="ml-2 w-44 bg-transparent text-[13px] text-[#050505] placeholder-[#65676B] outline-none"
                  />
                </div>
                <button type="submit" className="fb-btn-primary px-3 py-1.5 text-[13px]">Search</button>
              </form>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="fb-input px-2.5 py-1.5 text-[13px]"
              >
                <option value="all">All Roles</option>
                <option value="user">User</option>
                <option value="creator">Creator</option>
                <option value="advertiser">Advertiser</option>
                <option value="admin">Admin</option>
                <option value="finance_admin">Finance Admin</option>
                <option value="content_moderator">Moderator</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="fb-input px-2.5 py-1.5 text-[13px]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#CED0D4] text-[#65676B]">
                  <th className="py-2 pr-3 font-semibold">Account</th>
                  <th className="py-2 px-2 font-semibold">Role</th>
                  <th className="py-2 px-2 font-semibold">Status</th>
                  <th className="py-2 px-2 font-semibold">Verification</th>
                  <th className="py-2 px-2 text-right font-semibold">Followers</th>
                  <th className="py-2 pl-2 text-right font-semibold">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EB]">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F2F2F2]">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#050505]">{u.full_name}</div>
                      <div className="text-[12px] text-[#65676B]">{u.email} · {u.country}</div>
                    </td>
                    <td className="py-2.5 px-2">
                      {isSuper && u.role !== 'super_admin' ? (
                        <select
                          value={u.role}
                          onChange={(e) => handleUserUpdate(u.id, { role: e.target.value })}
                          className="fb-input px-2 py-1 text-[12px]"
                        >
                          {['user', 'creator', 'advertiser', 'support_agent', 'content_moderator', 'finance_admin', 'admin'].map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-mono text-[12px] text-[#050505]">{u.role}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      <span className={`font-semibold capitalize ${u.account_status === 'active' ? 'text-[#31A24C]' : 'text-[#E41E3F]'}`}>
                        {u.account_status}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      <span className={`font-semibold ${u.is_verified ? 'text-[#0866FF]' : 'text-[#65676B]'}`}>
                        {u.is_verified ? 'Verified' : 'Standard'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-[#050505]">
                      {Number(u.followers_count || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 pl-2 text-right space-x-3 whitespace-nowrap">
                      {canUsers && u.role !== 'super_admin' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleUserUpdate(u.id, { isVerified: !u.is_verified })}
                            className="font-semibold text-[#0866FF] hover:underline"
                          >
                            {u.is_verified ? 'Unverify' : 'Verify'}
                          </button>
                          {u.account_status === 'active' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  label: `Suspend ${u.email}`,
                                  action: () => handleUserUpdate(u.id, { accountStatus: 'suspended' }),
                                })
                              }
                              className="font-semibold text-[#E41E3F] hover:underline"
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleUserUpdate(u.id, { accountStatus: 'active' })}
                              className="font-semibold text-[#31A24C] hover:underline"
                            >
                              Restore
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================
          3. CONTENT MODERATION (POSTS + AD REVIEW)
          ============================================================ */}
      {tab === 'moderation' && (
        <div className="space-y-4">
          {/* Ad Review Queue */}
          <div className="fb-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#0866FF]" />
              <h3 className="text-[16px] font-bold text-[#050505]">Sponsored Ad Campaign Review</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#CED0D4] text-[#65676B]">
                    <th className="py-2 pr-3 font-semibold">Campaign & Creative</th>
                    <th className="py-2 px-2 font-semibold">Advertiser</th>
                    <th className="py-2 px-2 text-right font-semibold">Budget</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    <th className="py-2 pl-2 text-right font-semibold">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6EB]">
                  {adsList.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F2F2F2]">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5">
                          {c.media_url && (
                            <img src={c.media_url} alt={c.campaign_name} referrerPolicy="no-referrer" className="h-9 w-12 rounded object-cover bg-[#F0F2F5] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-[#050505] truncate">{c.campaign_name}</div>
                            <div className="text-[12px] text-[#65676B] truncate">{c.headline}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-[#65676B]">
                        {c.advertiser_name} · <span className={c.billing_verified ? 'text-[#31A24C]' : 'text-[#D97706]'}>{c.billing_verified ? 'Billing OK' : 'Unverified'}</span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-[#050505]">${Number(c.budget_amount).toFixed(2)}</td>
                      <td className="py-2.5 px-2">
                        <span className={`font-semibold ${c.status === 'Active' ? 'text-[#31A24C]' : c.status === 'Rejected' ? 'text-[#E41E3F]' : 'text-[#0866FF]'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 text-right space-x-3 whitespace-nowrap">
                        <button type="button" onClick={() => handleAdDecision(c.id, 'Active')} className="font-semibold text-[#31A24C] hover:underline">Approve</button>
                        <button type="button" onClick={() => handleAdDecision(c.id, 'Paused')} className="font-semibold text-[#D97706] hover:underline">Pause</button>
                        <button type="button" onClick={() => handleAdDecision(c.id, 'Rejected')} className="font-semibold text-[#E41E3F] hover:underline">Reject</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Direct Post Moderation */}
          {modData && (
            <div className="fb-card p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-bold text-[#050505]">Published & Moderated Posts</h3>
                  <p className="text-[13px] text-[#65676B]">Inspect recent feed posts and remove or restore policy-flagged content.</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#CED0D4] text-[#65676B]">
                      <th className="py-2 pr-3 font-semibold">Post</th>
                      <th className="py-2 px-2 font-semibold">Author</th>
                      <th className="py-2 px-2 font-semibold">Format</th>
                      <th className="py-2 px-2 font-semibold">Status</th>
                      <th className="py-2 pl-2 text-right font-semibold">Moderation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E6EB]">
                    {(modData.recentPosts || []).map((p: any) => (
                      <tr key={p.id} className="hover:bg-[#F2F2F2]">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5 max-w-[340px]">
                            {p.media_url && (
                              <img src={p.media_url} alt={p.media_type} referrerPolicy="no-referrer" className="h-9 w-12 rounded object-cover bg-[#F0F2F5] shrink-0" />
                            )}
                            <span className="truncate font-semibold text-[#050505]">{p.content}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-[#65676B]">{p.author_name}</td>
                        <td className="py-2.5 px-2 capitalize text-[#65676B]">{p.media_type}</td>
                        <td className="py-2.5 px-2">
                          <span className={`font-semibold capitalize ${p.status === 'published' ? 'text-[#31A24C]' : p.status === 'removed' ? 'text-[#E41E3F]' : 'text-[#65676B]'}`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                          {p.status !== 'removed' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  label: `Remove post by ${p.author_name}`,
                                  action: () => handlePostModeration(p.id, 'removed'),
                                })
                              }
                              className="font-semibold text-[#E41E3F] hover:underline"
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePostModeration(p.id, 'published')}
                              className="font-semibold text-[#31A24C] hover:underline"
                            >
                              Restore
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          4. REPORTS & VERIFICATION QUEUE
          ============================================================ */}
      {tab === 'reports' && modData && (
        <div className="space-y-4">
          <div className="fb-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-bold text-[#050505]">Trust, Safety & Copyright Reports</h3>
                <p className="text-[13px] text-[#65676B]">Review member-submitted content flags and take moderation action.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg bg-[#F0F2F5] p-1">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'open', label: 'Open' },
                    { id: 'resolved_removed', label: 'Removed' },
                    { id: 'dismissed', label: 'Dismissed' },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReportFilter(f.id)}
                      className={`rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        reportFilter === f.id ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => downloadCsv('freebook-moderation-reports.csv', filteredReports)}
                  className="fb-btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
              </div>
            </div>

            {filteredReports.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CED0D4] py-8 text-center text-[13px] text-[#65676B]">
                No reports match this status filter.
              </div>
            ) : (
              <div className="divide-y divide-[#E4E6EB] text-[13px]">
                {filteredReports.map((r: any) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#050505]">
                        <span className="capitalize text-[#0866FF]">{r.category}</span> · <span className="capitalize">{r.target_type}</span> ({r.target_id})
                      </div>
                      {r.target_excerpt && (
                        <p className="mt-0.5 truncate text-[13px] text-[#050505]">“{r.target_excerpt}”</p>
                      )}
                      <div className="mt-0.5 text-[12px] text-[#65676B]">
                        {r.reason} · Reported by {r.reporter_name}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`font-semibold capitalize ${
                          r.status === 'open'
                            ? 'text-[#D97706]'
                            : r.status === 'resolved_removed'
                            ? 'text-[#E41E3F]'
                            : 'text-[#65676B]'
                        }`}
                      >
                        {String(r.status).replace(/_/g, ' ')}
                      </span>
                      {r.status === 'open' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                label: `Remove reported ${r.target_type} ${r.target_id}`,
                                action: () => handleModerationDecision(r.id, 'resolved_removed', true),
                              })
                            }
                            className="rounded-md bg-[#E41E3F] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#C81935]"
                          >
                            Remove Content
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerationDecision(r.id, 'dismissed', false)}
                            className="fb-btn-secondary px-3 py-1.5 text-[12px]"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Identity Verification Requests */}
          <div className="fb-card p-5">
            <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Badge Verification Requests</h3>
            {(modData.verifications || []).length === 0 ? (
              <p className="text-[13px] text-[#65676B]">No verification requests pending.</p>
            ) : (
              <div className="divide-y divide-[#E4E6EB] text-[13px]">
                {(modData.verifications || []).map((v: any) => (
                  <div key={v.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="font-semibold text-[#050505]">{v.full_name}</div>
                      <div className="text-[12px] text-[#65676B]">{v.email}</div>
                    </div>
                    <span className="font-semibold capitalize text-[#0866FF]">{v.status || 'pending'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          5. MONETIZATION APPROVAL & RULES
          ============================================================ */}
      {tab === 'monetization' && monData && (
        <div className="space-y-4">
          <div className="fb-card p-5">
            <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Creator Monetization Review Queue</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#CED0D4] text-[#65676B]">
                    <th className="py-2 pr-3 font-semibold">Creator</th>
                    <th className="py-2 px-2 font-semibold">Program</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    <th className="py-2 px-2 font-semibold">Appeal / Notes</th>
                    <th className="py-2 pl-2 text-right font-semibold">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6EB]">
                  {monData.applications.map((a: any) => (
                    <tr key={a.id} className="hover:bg-[#F2F2F2]">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#050505]">{a.full_name}</div>
                        <div className="text-[12px] text-[#65676B]">{a.email} · {a.country} · {Number(a.followers_count).toLocaleString()} followers</div>
                      </td>
                      <td className="py-2.5 px-2 font-medium text-[#050505]">{a.program_key}</td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`font-semibold ${
                            a.eligibility_status === 'Approved'
                              ? 'text-[#31A24C]'
                              : a.eligibility_status === 'Rejected' || a.eligibility_status === 'Suspended'
                              ? 'text-[#E41E3F]'
                              : 'text-[#0866FF]'
                          }`}
                        >
                          {a.eligibility_status}
                        </span>
                      </td>
                      <td className="max-w-xs truncate py-2.5 px-2 text-[#65676B]">{a.appeal_text || a.rejection_reason || '—'}</td>
                      <td className="py-2.5 pl-2 text-right space-x-3 whitespace-nowrap">
                        <button type="button" onClick={() => decideMonetization(a.id, 'Approved')} className="font-semibold text-[#31A24C] hover:underline">Approve</button>
                        <button type="button" onClick={() => decideMonetization(a.id, 'Rejected')} className="font-semibold text-[#E41E3F] hover:underline">Reject</button>
                        <button type="button" onClick={() => decideMonetization(a.id, 'Suspended')} className="font-semibold text-[#D97706] hover:underline">Suspend</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="fb-card p-5">
            <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Monetization Programs & Revenue Splits</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {monData.programs.map((p: any) => (
                <div key={p.program_key} className="rounded-lg border border-[#CED0D4] p-4 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#050505]">{p.title_en}</span>
                    {isSuper && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProgram({
                            ...p,
                            allowed_countries_str: JSON.parse(p.allowed_countries_json || '[]').join(','),
                          })
                        }
                        className="font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0"
                      >
                        Configure Rules
                      </button>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 tabular-nums text-[#65676B]">
                    <span>Split: {p.creator_share_pct}% / {p.platform_share_pct}%</span>
                    <span>Fee: {p.provider_fee_pct}% · Tax: {p.tax_withholding_pct}%</span>
                    <span>Min Followers: {p.min_followers.toLocaleString()}</span>
                    <span>Min Views: {p.min_video_views.toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>

            {editingProgram && isSuper && (
              <form onSubmit={saveProgramRules} className="mt-4 rounded-lg border border-[#0866FF]/30 bg-[#E7F3FF]/50 p-4 text-[13px]">
                <div className="mb-3 font-bold text-[#050505]">Edit Rules: {editingProgram.title_en}</div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block font-semibold text-[#65676B]">Creator Share %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editingProgram.creator_share_pct}
                      onChange={(e) => {
                        const c = Number(e.target.value);
                        setEditingProgram({ ...editingProgram, creator_share_pct: c, platform_share_pct: Number((100 - c).toFixed(2)) });
                      }}
                      className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Platform Share %</label>
                    <input type="number" step="0.1" value={editingProgram.platform_share_pct} readOnly className="fb-input mt-1 w-full bg-[#F0F2F5] px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Provider Fee %</label>
                    <input type="number" step="0.1" value={editingProgram.provider_fee_pct} onChange={(e) => setEditingProgram({ ...editingProgram, provider_fee_pct: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Tax %</label>
                    <input type="number" step="0.1" value={editingProgram.tax_withholding_pct} onChange={(e) => setEditingProgram({ ...editingProgram, tax_withholding_pct: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Min Followers</label>
                    <input type="number" value={editingProgram.min_followers} onChange={(e) => setEditingProgram({ ...editingProgram, min_followers: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Min Video Views</label>
                    <input type="number" value={editingProgram.min_video_views} onChange={(e) => setEditingProgram({ ...editingProgram, min_video_views: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Min Watch Min</label>
                    <input type="number" value={editingProgram.min_watch_time_minutes} onChange={(e) => setEditingProgram({ ...editingProgram, min_watch_time_minutes: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Min Account Age (d)</label>
                    <input type="number" value={editingProgram.min_account_age_days} onChange={(e) => setEditingProgram({ ...editingProgram, min_account_age_days: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Min Original Score %</label>
                    <input type="number" value={editingProgram.min_original_score} onChange={(e) => setEditingProgram({ ...editingProgram, min_original_score: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">Max Violations</label>
                    <input type="number" value={editingProgram.max_policy_violations} onChange={(e) => setEditingProgram({ ...editingProgram, max_policy_violations: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#65676B]">Allowed Countries (ISO comma-separated)</label>
                    <input type="text" value={editingProgram.allowed_countries_str || ''} onChange={(e) => setEditingProgram({ ...editingProgram, allowed_countries_str: e.target.value })} className="fb-input mt-1 w-full px-2.5 py-1.5" />
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button type="button" onClick={() => setEditingProgram(null)} className="fb-btn-secondary px-3 py-1.5">Cancel</button>
                  <button type="submit" className="fb-btn-primary px-3.5 py-1.5">Save Rules</button>
                </div>
              </form>
            )}
          </div>

          {giftsList.length > 0 && (
            <div className="fb-card p-5">
              <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Virtual Gift Pricing</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {giftsList.map((g) => (
                  <div key={g.id} className="rounded-lg border border-[#CED0D4] p-3.5 text-[13px]">
                    <div className="font-bold text-[#050505]">{g.name_en}</div>
                    <div className="mt-1 tabular-nums text-[#65676B]">{g.star_cost} ★ · ${Number(g.usd_value).toFixed(2)}</div>
                    {isSuper && (
                      <button
                        type="button"
                        onClick={() => setEditingGift({ ...g })}
                        className="mt-2 font-semibold text-[#0866FF] hover:underline"
                      >
                        Edit Price
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {editingGift && isSuper && (
                <form onSubmit={saveGiftPrice} className="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-[#0866FF]/30 bg-[#E7F3FF]/50 p-3.5 text-[13px]">
                  <div>
                    <label className="block font-semibold text-[#65676B]">Gift: {editingGift.name_en} (Stars)</label>
                    <input type="number" min="10" value={editingGift.star_cost} onChange={(e) => setEditingGift({ ...editingGift, star_cost: e.target.value })} className="fb-input mt-1 w-32 px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#65676B]">USD Value</label>
                    <input type="number" step="0.05" min="0.1" value={editingGift.usd_value} onChange={(e) => setEditingGift({ ...editingGift, usd_value: e.target.value })} className="fb-input mt-1 w-32 px-2.5 py-1.5 tabular-nums" />
                  </div>
                  <button type="submit" className="fb-btn-primary px-3.5 py-1.5">Save Gift</button>
                  <button type="button" onClick={() => setEditingGift(null)} className="fb-btn-secondary px-3 py-1.5">Cancel</button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          6. PAYMENT MANAGEMENT
          ============================================================ */}
      {tab === 'finance' && finData && (
        <div className="space-y-4">
          <div className="fb-card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-bold text-[#050505]">Creator Payout Requests & Settlement</h3>
                <p className="text-[13px] text-[#65676B]">Review withdrawals, settle approved payouts, or test signed provider webhooks.</p>
              </div>
              <button
                type="button"
                onClick={() => downloadCsv('freebook-admin-ledger.csv', finData.ledger || [])}
                className="fb-btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[13px]"
              >
                <Download className="h-4 w-4" /> Export Ledger CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#CED0D4] text-[#65676B]">
                    <th className="py-2 pr-3 font-semibold">Creator</th>
                    <th className="py-2 px-2 font-semibold">Provider</th>
                    <th className="py-2 px-2 text-right font-semibold">Amount</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    <th className="py-2 pl-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6EB]">
                  {finData.payouts.map((pr: any) => (
                    <tr key={pr.id} className="hover:bg-[#F2F2F2]">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#050505]">{pr.full_name}</div>
                        <div className="text-[12px] text-[#65676B]">{pr.email} · {pr.account_identifier_masked}</div>
                      </td>
                      <td className="py-2.5 px-2 uppercase text-[#050505]">{pr.provider_key}</td>
                      <td className="py-2.5 px-2 text-right font-bold tabular-nums text-[#050505]">${Number(pr.amount).toFixed(2)}</td>
                      <td className="py-2.5 px-2">
                        <span className={`font-semibold ${pr.status === 'Paid' ? 'text-[#31A24C]' : pr.status === 'Rejected' || pr.status === 'Failed' ? 'text-[#E41E3F]' : 'text-[#D97706]'}`}>
                          {pr.status}
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 text-right space-x-2.5 whitespace-nowrap">
                        {pr.status === 'Pending' && (
                          <>
                            <button type="button" onClick={() => handlePayoutAction(pr.id, 'under_review')} className="font-medium text-[#65676B] hover:underline">Review</button>
                            <button type="button" onClick={() => handlePayoutAction(pr.id, 'approve')} className="font-semibold text-[#0866FF] hover:underline">Approve</button>
                          </>
                        )}
                        {pr.status === 'Under Review' && (
                          <button type="button" onClick={() => handlePayoutAction(pr.id, 'approve')} className="font-semibold text-[#0866FF] hover:underline">Approve</button>
                        )}
                        {pr.status === 'Approved' && (
                          <button type="button" onClick={() => handlePayoutAction(pr.id, 'processing')} className="font-semibold text-[#0866FF] hover:underline">Process</button>
                        )}
                        {['Pending', 'Under Review', 'Approved', 'Processing'].includes(pr.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  label: `Confirm Paid $${Number(pr.amount).toFixed(2)} to ${pr.full_name}`,
                                  action: () => handlePayoutAction(pr.id, 'confirm_paid'),
                                })
                              }
                              className="font-semibold text-[#31A24C] hover:underline"
                            >
                              Confirm Paid
                            </button>
                            <button type="button" onClick={() => handleTestSignedWebhook(pr.id)} className="font-medium text-[#0866FF] hover:underline">
                              Test Webhook
                            </button>
                            <button type="button" onClick={() => handlePayoutAction(pr.id, 'reject')} className="font-semibold text-[#E41E3F] hover:underline">
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <form onSubmit={handleIssueRefund} className="fb-card p-5 lg:col-span-5">
              <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Issue Controlled Refund</h3>
              <div className="space-y-3 text-[13px]">
                <input required value={refundUserId} onChange={(e) => setRefundUserId(e.target.value)} placeholder="Target User ID (e.g. usr_fan_tariq)" className="fb-input w-full px-3 py-2" />
                <input required type="number" step="0.01" min="0.5" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder="Amount USD" className="fb-input w-full px-3 py-2 tabular-nums" />
                <input required value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Audit reason" className="fb-input w-full px-3 py-2" />
                <button type="submit" className="fb-btn-primary w-full px-4 py-2 text-[14px]">Record Refund</button>
              </div>
            </form>

            <div className="fb-card p-5 lg:col-span-7">
              <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Verified Payment Webhooks</h3>
              {finData.webhooks.length === 0 ? (
                <p className="text-[13px] text-[#65676B]">No webhook events logged yet.</p>
              ) : (
                <div className="divide-y divide-[#E4E6EB] text-[13px]">
                  {finData.webhooks.map((w: any) => (
                    <div key={w.id} className="flex items-center justify-between gap-2 py-2.5">
                      <span className="font-mono text-[12px] text-[#050505] truncate">{w.event_id}</span>
                      <span className="text-[#65676B] shrink-0">{w.event_type} · {w.signature_verified ? 'Verified' : 'Invalid'}</span>
                      <span className="font-semibold text-[#31A24C] capitalize shrink-0">{w.processing_status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          7. PLATFORM ANALYTICS
          ============================================================ */}
      {tab === 'analytics' && overview && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <AreaMetricChart
              title="Daily Active Users & Posts Created"
              subtitle="Engagement velocity across the network"
              primaryLabel="DAU"
              secondaryLabel="Posts Created"
              data={(overview.analyticsRows || []).map((r: any) => ({
                label: r.metric_date,
                value: r.dau,
                secondary: r.posts_created,
              }))}
            />
            <AreaMetricChart
              title="Daily Monetization Revenue (Ads vs Subscriptions)"
              subtitle="Gross daily platform monetization streams"
              valuePrefix="$"
              primaryLabel="Ad Revenue"
              secondaryLabel="Subscription Rev"
              primaryColor="#31A24C"
              data={(overview.analyticsRows || []).map((r: any) => ({
                label: r.metric_date,
                value: r.ad_revenue,
                secondary: r.subscription_revenue,
              }))}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <BarComparisonChart
              title="Accounts by Country"
              subtitle="Global user footprint"
              valuePrefix=""
              items={(overview.countryBreakdown || []).map((c: any) => ({
                label: c.country,
                value: Number(c.user_count || 0),
              }))}
            />
            <BarComparisonChart
              title="Accounts by Role"
              subtitle="Creators, advertisers & community roles"
              valuePrefix=""
              barColor="#31A24C"
              items={(overview.roleBreakdown || []).map((r: any) => ({
                label: String(r.role).replace(/_/g, ' '),
                value: Number(r.user_count || 0),
              }))}
            />
            <BarComparisonChart
              title="Published Content by Format"
              subtitle="Total views & post distribution"
              valuePrefix=""
              items={(overview.contentFormatBreakdown || []).map((m: any) => ({
                label: m.media_type.charAt(0).toUpperCase() + m.media_type.slice(1),
                value: Number(m.total_views || 0),
                meta: `${m.post_count} posts`,
              }))}
            />
          </div>

          <div className="fb-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#050505]">Daily Platform Telemetry</h3>
              <button
                type="button"
                onClick={() => downloadCsv('freebook-daily-platform-metrics.csv', overview.analyticsRows || [])}
                className="fb-btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#CED0D4] text-[#65676B]">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 px-2 text-right font-semibold">DAU</th>
                    <th className="py-2 px-2 text-right font-semibold">New Users</th>
                    <th className="py-2 px-2 text-right font-semibold">Posts</th>
                    <th className="py-2 px-2 text-right font-semibold">Ad Rev</th>
                    <th className="py-2 px-2 text-right font-semibold">Sub Rev</th>
                    <th className="py-2 px-2 text-right font-semibold">Gift Rev</th>
                    <th className="py-2 pl-2 text-right font-semibold">Payouts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6EB]">
                  {(overview.analyticsRows || []).map((row: any) => (
                    <tr key={row.metric_date} className="hover:bg-[#F2F2F2]">
                      <td className="py-2 pr-3 font-mono text-[12px] text-[#050505]">{row.metric_date}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-[#050505]">{Number(row.dau).toLocaleString()}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-[#050505]">{Number(row.new_registrations).toLocaleString()}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-[#050505]">{Number(row.posts_created).toLocaleString()}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-[#0866FF]">${Number(row.ad_revenue).toFixed(2)}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-[#050505]">${Number(row.subscription_revenue).toFixed(2)}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-[#050505]">${Number(row.gift_revenue).toFixed(2)}</td>
                      <td className="py-2 pl-2 text-right tabular-nums text-[#31A24C]">${Number(row.creator_payouts).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          8. SETTINGS (SUPER ADMIN)
          ============================================================ */}
      {tab === 'settings' && isSuper && (
        <form onSubmit={handleSaveSettings} className="fb-card p-5">
          <h3 className="text-[16px] font-bold text-[#050505]">Platform Settings</h3>
          <p className="mt-0.5 mb-4 text-[13px] text-[#65676B]">Global configuration for Freebook branding, withdrawal thresholds, and access controls.</p>
          <div className="grid gap-4 sm:grid-cols-2 text-[13px]">
            <div>
              <label className="mb-1 block font-semibold text-[#65676B]">Platform Site Name</label>
              <input
                value={String(settingsData.site_name || 'Freebook')}
                onChange={(e) => setSettingsData({ ...settingsData, site_name: e.target.value })}
                className="fb-input w-full px-3 py-2 text-[14px]"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#65676B]">Minimum Withdrawal (USD)</label>
              <input
                type="number"
                value={Number(settingsData.min_withdrawal_usd || 25)}
                onChange={(e) => setSettingsData({ ...settingsData, min_withdrawal_usd: Number(e.target.value) })}
                className="fb-input w-full px-3 py-2 text-[14px] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#65676B]">Content Ad Creator Share (%)</label>
              <input
                type="number"
                step="0.5"
                min="10"
                max="95"
                value={Number(settingsData.content_ad_creator_share_pct ?? 65)}
                onChange={(e) => setSettingsData({ ...settingsData, content_ad_creator_share_pct: Number(e.target.value) })}
                className="fb-input w-full px-3 py-2 text-[14px] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#65676B]">Supported Currencies (comma-separated)</label>
              <input
                value={Array.isArray(settingsData.supported_currencies) ? settingsData.supported_currencies.join(',') : 'USD,BDT,EUR,GBP'}
                onChange={(e) =>
                  setSettingsData({
                    ...settingsData,
                    supported_currencies: e.target.value.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
                  })
                }
                className="fb-input w-full px-3 py-2 text-[14px]"
              />
            </div>
            <label className="flex items-center gap-2 font-semibold text-[#050505] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settingsData.registration_enabled)}
                onChange={(e) => setSettingsData({ ...settingsData, registration_enabled: e.target.checked })}
                className="accent-[#0866FF]"
              />
              <span>Allow New User Registrations</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#050505] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settingsData.maintenance_mode)}
                onChange={(e) => setSettingsData({ ...settingsData, maintenance_mode: e.target.checked })}
                className="accent-[#0866FF]"
              />
              <span>Maintenance Mode</span>
            </label>
          </div>
          <button type="submit" className="fb-btn-primary mt-5 px-5 py-2 text-[14px]">
            Save Global Settings
          </button>
        </form>
      )}

      {/* ============================================================
          9. AUDIT LOGS
          ============================================================ */}
      {tab === 'audit' && (
        <div className="fb-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[16px] font-bold text-[#050505]">Immutable Admin & Financial Audit Logs</h3>
            <button
              type="button"
              onClick={() => downloadCsv('freebook-audit-logs.csv', auditLogs)}
              className="fb-btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#CED0D4] text-[#65676B]">
                  <th className="py-2 pr-3 font-semibold">Actor</th>
                  <th className="py-2 px-2 font-semibold">Action</th>
                  <th className="py-2 px-2 font-semibold">Target</th>
                  <th className="py-2 px-2 font-semibold">Details</th>
                  <th className="py-2 pl-2 text-right font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EB]">
                {auditLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#F2F2F2]">
                    <td className="py-2.5 pr-3 font-semibold text-[#050505]">{l.actor_name} ({l.actor_role})</td>
                    <td className="py-2.5 px-2 font-mono text-[12px] text-[#0866FF]">{l.action}</td>
                    <td className="py-2.5 px-2 font-mono text-[12px] text-[#65676B]">{l.target_type}:{l.target_id}</td>
                    <td className="max-w-xs truncate py-2.5 px-2 font-mono text-[12px] text-[#65676B]">{l.details_json}</td>
                    <td className="py-2.5 pl-2 text-right tabular-nums text-[#65676B]">{l.created_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
