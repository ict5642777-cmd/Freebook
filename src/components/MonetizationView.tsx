import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Clock, Sparkles, Star, Users, DollarSign, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang, t } from '../lib/i18n';
import { Avatar, VerifiedBadge } from './FbShared';

const WORKFLOW_STEPS = [
  'Creator Application',
  'Automatic Eligibility Check',
  'Admin Review Queue',
  'Super Admin Decision',
  'Payment Verification',
  'Monetization Activation',
  'Earnings Tracking',
  'Withdrawal Request',
  'Payment Processing',
  'Confirmed Payment',
];

export function MonetizationView({
  lang,
  currentUser,
  onRefreshUser,
  initialTab = 'programs',
  onNavigate,
}: {
  lang: Lang;
  currentUser: any;
  onRefreshUser: () => void;
  initialTab?: 'programs' | 'subscriptions' | 'gifts';
  onNavigate?: (tab: string) => void;
}) {
  const [programsData, setProgramsData] = useState<any[]>([]);
  const [workflowProgress, setWorkflowProgress] = useState<any>({});
  const [creators, setCreators] = useState<any[]>([]);
  const [subHistory, setSubHistory] = useState<any[]>([]);
  const [mySubscribers, setMySubscribers] = useState<any[]>([]);
  const [subSummary, setSubSummary] = useState<any>({ activeSubscribers: 0, monthlyRecurringRevenue: 0, supportingCount: 0 });
  const [giftData, setGiftData] = useState<any>(null);
  const [appealTexts, setAppealTexts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [subTab, setSubTab] = useState<'programs' | 'subscriptions' | 'gifts'>(initialTab);
  const [selectedCreatorId, setSelectedCreatorId] = useState('');
  const [brandCollabs, setBrandCollabs] = useState<any[]>([]);
  const [collabBrand, setCollabBrand] = useState('');
  const [collabTitle, setCollabTitle] = useState('');
  const [collabBudget, setCollabBudget] = useState('500');
  const [tierPrice, setTierPrice] = useState('4.99');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  async function loadAll() {
    setLoading(true);
    try {
      const [m, c, g, sh, bc] = await Promise.all([
        apiFetch('/api/monetization/overview'),
        apiFetch('/api/creators'),
        apiFetch('/api/gifts/catalog'),
        apiFetch('/api/subscriptions/history'),
        apiFetch('/api/brand-collaborations'),
      ]);
      setProgramsData(m.programs || []);
      setWorkflowProgress(m.workflowProgress || {});
      setCreators(c.creators || []);
      setGiftData(g);
      setSubHistory(sh.payments || []);
      setMySubscribers(sh.mySubscribers || []);
      setSubSummary(sh.summary || { activeSubscribers: 0, monthlyRecurringRevenue: 0, supportingCount: 0 });
      setBrandCollabs(bc.collaborations || []);

      const selfCreator = (c.creators || []).find((x: any) => x.id === currentUser.id);
      if (selfCreator?.subscription_price_usd) {
        setTierPrice(String(selfCreator.subscription_price_usd));
      }
      if (!selectedCreatorId && c.creators?.length) {
        const other = c.creators.find((x: any) => x.id !== currentUser.id && x.gifts_enabled) || c.creators.find((x: any) => x.id !== currentUser.id) || c.creators[0];
        if (other) setSelectedCreatorId(other.id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleApply(programKey: string) {
    try {
      const res = await apiFetch('/api/monetization/apply', {
        method: 'POST',
        body: JSON.stringify({ programKey }),
      });
      setNotice(`Eligibility check complete: ${res.application.eligibility_status}`);
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleAppeal(programKey: string) {
    const appealText = (appealTexts[programKey] || '').trim();
    if (!appealText) return;
    try {
      await apiFetch('/api/monetization/appeal', {
        method: 'POST',
        body: JSON.stringify({ programKey, appealText }),
      });
      setAppealTexts((p) => ({ ...p, [programKey]: '' }));
      setNotice('Appeal submitted to Admin Review Queue.');
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleUpdateTierPrice(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/professional/toggle', {
        method: 'POST',
        body: JSON.stringify({ active: true, subscriptionPriceUsd: Number(tierPrice) }),
      });
      setNotice(`Creator subscription tier updated to $${Number(tierPrice).toFixed(2)}/month.`);
      onRefreshUser();
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleSubscribe(creatorId: string, providerKey = 'stripe') {
    try {
      await apiFetch('/api/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ creatorId, providerKey }),
      });
      setNotice('Subscription activated in Test Sandbox mode; exclusive content unlocked.');
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleCancelSub(subId: string) {
    await apiFetch(`/api/subscriptions/${subId}/cancel`, { method: 'POST' });
    setNotice('Subscription cancelled.');
    await loadAll();
  }

  async function handleBuyStars(stars: number) {
    const res = await apiFetch('/api/stars/purchase', {
      method: 'POST',
      body: JSON.stringify({ stars }),
    });
    setNotice(`Added ${stars} Stars ($${res.usdCost.toFixed(2)} Test Sandbox).`);
    onRefreshUser();
    await loadAll();
  }

  async function handleSendGift(giftId: string) {
    if (!selectedCreatorId) return;
    try {
      await apiFetch('/api/gifts/send', {
        method: 'POST',
        body: JSON.stringify({ creatorId: selectedCreatorId, giftId }),
      });
      setNotice('Virtual gift delivered and creator balance credited via ledger.');
      onRefreshUser();
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleCreateCollab(e: React.FormEvent) {
    e.preventDefault();
    if (!collabBrand.trim() || !collabTitle.trim()) return;
    await apiFetch('/api/brand-collaborations', {
      method: 'POST',
      body: JSON.stringify({ brandName: collabBrand, campaignTitle: collabTitle, budgetUsd: Number(collabBudget) }),
    });
    setCollabBrand('');
    setCollabTitle('');
    setNotice('Brand collaboration brief recorded.');
    await loadAll();
  }

  if (loading && !programsData.length) {
    return (
      <div className="space-y-4">
        <div className="fb-card h-28 animate-pulse bg-white" />
        <div className="fb-card h-64 animate-pulse bg-white" />
      </div>
    );
  }

  const giftHistory: any[] = giftData?.history || [];
  const giftsReceived = giftHistory.filter((h) => h.creator_id === currentUser.id);
  const giftsSent = giftHistory.filter((h) => h.sender_id === currentUser.id);
  const totalGiftNetUsd = giftsReceived.reduce((acc, h) => acc + Number(h.creator_net || 0), 0);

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

      {/* Workspace Header & Underline Navigation */}
      <div className="fb-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <h2 className="text-[20px] font-bold text-[#050505]">
              {subTab === 'programs'
                ? t(lang, 'navMonetization')
                : subTab === 'subscriptions'
                ? 'Subscription Management'
                : 'Stars & Virtual Gifts'}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#65676B]">
              Eligibility checks, fan subscriptions, Stars gifting, and creator revenue splits backed by Freebook ledger records.
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('earnings')}
              className="fb-btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-[13px] whitespace-nowrap shrink-0"
            >
              <DollarSign className="h-4 w-4 text-[#0866FF]" />
              <span>Earnings Overview</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-t border-[#E4E6EB] px-3 sm:px-5 no-scrollbar">
          {[
            { id: 'programs', label: 'Programs & Eligibility', icon: ShieldCheck },
            { id: 'subscriptions', label: 'Subscription Management', icon: Users },
            { id: 'gifts', label: 'Stars & Virtual Gifts', icon: Sparkles },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id as any);
                  if (onNavigate) {
                    const map: Record<string, string> = {
                      programs: 'monetization',
                      subscriptions: 'subscriptions',
                      gifts: 'gifts',
                    };
                    onNavigate(map[tab.id]);
                  }
                }}
                className={`relative flex items-center gap-2 px-3.5 py-3 text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#0866FF]' : 'text-[#65676B] hover:bg-[#F2F2F2] hover:text-[#050505]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {active && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t bg-[#0866FF]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* ============================================================
          TAB 1: PROGRAMS & ELIGIBILITY
          ============================================================ */}
      {subTab === 'programs' && (
        <div className="space-y-4">
          {programsData.map(({ program, application, eligibility }) => {
            const status = application?.eligibility_status || eligibility.recommendedStatus;
            const m = eligibility.metrics;
            const currentStepIdx = Math.max(0, WORKFLOW_STEPS.indexOf(application?.workflow_stage || 'Creator Application'));

            return (
              <div key={program.program_key} className="fb-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[17px] font-bold text-[#050505]">
                        {lang === 'bn' ? program.title_bn : program.title_en}
                      </h3>
                      <span className="text-[#65676B]" aria-hidden="true">·</span>
                      <span
                        className={`text-[13px] font-semibold ${
                          status === 'Approved'
                            ? 'text-[#31A24C]'
                            : status === 'Rejected' || status === 'Suspended'
                            ? 'text-[#E41E3F]'
                            : status === 'Under Review' || status === 'Eligible for Review'
                            ? 'text-[#0866FF]'
                            : 'text-[#65676B]'
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#65676B]">
                      {lang === 'bn' ? program.description_bn : program.description_en}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-[#65676B] tabular-nums">
                      <span>Creator Share: {program.creator_share_pct}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Platform Share: {program.platform_share_pct}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Fee: {program.provider_fee_pct}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Countries: {program.allowed_countries?.join(', ')}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApply(program.program_key)}
                    disabled={status === 'Approved'}
                    className={`px-4 py-2 text-[13px] whitespace-nowrap shrink-0 ${
                      status === 'Approved' ? 'fb-btn-secondary text-[#31A24C] cursor-default' : 'fb-btn-primary'
                    }`}
                  >
                    {status === 'Approved' ? 'Monetization Active' : t(lang, 'applyNow')}
                  </button>
                </div>

                {/* 10-Step Workflow Progress */}
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#E4E6EB] pt-4 sm:grid-cols-5">
                  {WORKFLOW_STEPS.map((step, idx) => {
                    const reached =
                      idx <= currentStepIdx ||
                      (idx <= 5 && status === 'Approved') ||
                      (idx === 4 && workflowProgress.paymentVerified) ||
                      (idx === 6 && status === 'Approved' && workflowProgress.hasEarnings) ||
                      (idx >= 7 && idx <= 8 && workflowProgress.hasWithdrawalOrProcessing) ||
                      (idx === 9 && workflowProgress.hasConfirmedPayout);
                    return (
                      <div
                        key={step}
                        className={`rounded-md px-2.5 py-2 text-[12px] ${
                          reached ? 'bg-[#E7F3FF] text-[#0866FF]' : 'bg-[#F0F2F5] text-[#65676B]'
                        }`}
                      >
                        <div className="font-mono text-[11px] font-bold tabular-nums">{String(idx + 1).padStart(2, '0')}</div>
                        <div className="mt-0.5 font-semibold leading-snug">{step}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Eligibility Checks Matrix */}
                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#E4E6EB] pt-4 sm:grid-cols-4">
                  {[
                    { label: 'Followers', actual: m.followersActual, req: m.followersRequired, ok: m.followersActual >= m.followersRequired },
                    { label: 'Valid Video Views', actual: m.videoViewsActual, req: m.videoViewsRequired, ok: m.videoViewsActual >= m.videoViewsRequired },
                    { label: 'Watch Minutes', actual: m.watchMinutesActual, req: m.watchMinutesRequired, ok: m.watchMinutesActual >= m.watchMinutesRequired },
                    { label: 'Account Age (Days)', actual: m.accountAgeDaysActual, req: m.accountAgeDaysRequired, ok: m.accountAgeDaysActual >= m.accountAgeDaysRequired },
                    { label: 'Original Content %', actual: m.originalScoreActual, req: m.originalScoreRequired, ok: m.originalScoreActual >= m.originalScoreRequired },
                    { label: 'Policy Violations', actual: m.policyViolationsActual, req: `<= ${m.policyViolationsMax}`, ok: m.policyViolationsActual <= m.policyViolationsMax },
                    { label: 'Country Eligible', actual: m.countryEligible ? currentUser.country : 'Unsupported', req: 'Allowed', ok: m.countryEligible },
                    { label: 'Payout Verified', actual: m.paymentVerified ? 'Verified' : 'Unverified', req: 'Required', ok: m.paymentVerified },
                  ].map((item) => (
                    <div key={item.label} className="py-1.5 text-[13px]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[#65676B] truncate">{item.label}</span>
                        {item.ok ? (
                          <CheckCircle2 className="h-4 w-4 text-[#31A24C] shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-[#D97706] shrink-0" />
                        )}
                      </div>
                      <div className="mt-0.5 font-bold tabular-nums text-[#050505]">
                        {String(item.actual)} <span className="font-normal text-[#65676B]">/ {String(item.req)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {(eligibility.reasons.length > 0 || application?.rejection_reason) && (
                  <div className="mt-4 rounded-lg bg-[#FFF8EB] p-3.5 text-[13px] text-[#050505]">
                    <div className="font-bold text-[#D97706]">Eligibility & Review Notes</div>
                    <p className="mt-1 text-[#050505]">{application?.rejection_reason || eligibility.reasons.join(' ')}</p>
                    {(status === 'Rejected' || status === 'Suspended') && (
                      <div className="mt-3 flex gap-2">
                        <input
                          type="text"
                          value={appealTexts[program.program_key] || ''}
                          onChange={(e) => setAppealTexts((p) => ({ ...p, [program.program_key]: e.target.value }))}
                          placeholder="Explain why your application should be reconsidered..."
                          className="fb-input flex-1 px-3 py-1.5 text-[13px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAppeal(program.program_key)}
                          className="fb-btn-primary px-3.5 py-1.5 text-[13px] whitespace-nowrap shrink-0"
                        >
                          {t(lang, 'submitAppeal')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Brand Collaborations */}
          <div className="fb-card p-5">
            <h3 className="text-[16px] font-bold text-[#050505]">Brand Collaborations</h3>
            <p className="mt-0.5 text-[13px] text-[#65676B]">
              Track creator sponsorship deliverables and partnership budgets.
            </p>
            <form onSubmit={handleCreateCollab} className="mt-4 grid gap-3 sm:grid-cols-4 text-[13px]">
              <input value={collabBrand} onChange={(e) => setCollabBrand(e.target.value)} placeholder="Sponsor / Brand Name" className="fb-input px-3 py-2" />
              <input value={collabTitle} onChange={(e) => setCollabTitle(e.target.value)} placeholder="Campaign Deliverable Title" className="fb-input px-3 py-2" />
              <input type="number" min="50" value={collabBudget} onChange={(e) => setCollabBudget(e.target.value)} placeholder="Budget USD" className="fb-input px-3 py-2 tabular-nums" />
              <button type="submit" className="fb-btn-primary px-4 py-2 text-[13px] whitespace-nowrap">Log Brief</button>
            </form>
            {brandCollabs.length > 0 && (
              <div className="mt-4 divide-y divide-[#E4E6EB] text-[13px]">
                {brandCollabs.map((bc) => (
                  <div key={bc.id} className="flex items-center justify-between py-2.5">
                    <span className="font-semibold text-[#050505]">{bc.brand_name} — {bc.campaign_title}</span>
                    <span className="tabular-nums text-[#65676B]">${Number(bc.budget_usd).toFixed(2)} · <span className="capitalize text-[#0866FF] font-semibold">{bc.status}</span></span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 2: SUBSCRIPTION MANAGEMENT
          ============================================================ */}
      {subTab === 'subscriptions' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Active Subscribers</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#050505]">{subSummary.activeSubscribers}</div>
              <div className="mt-1 text-[12px] text-[#65676B]">Supporting your creator tier</div>
            </div>
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Monthly Recurring Net</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#0866FF]">${Number(subSummary.monthlyRecurringRevenue || 0).toFixed(2)}</div>
              <div className="mt-1 text-[12px] text-[#65676B]">70% creator share estimate</div>
            </div>
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Your Tier Price</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#050505]">${Number(tierPrice || 4.99).toFixed(2)}/mo</div>
              <div className="mt-1 text-[12px] text-[#65676B]">Includes Supporter badge</div>
            </div>
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Creators You Support</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#050505]">{subSummary.supportingCount}</div>
              <div className="mt-1 text-[12px] text-[#65676B]">Active fan memberships</div>
            </div>
          </div>

          {/* Your Subscriber Tier & Subscribers List */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="fb-card p-5 lg:col-span-8">
              <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Your Fan Subscribers</h3>
              {mySubscribers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CED0D4] py-8 text-center text-[13px] text-[#65676B]">
                  No fan subscribers yet. Publish Subscriber-Only posts in Creator Studio to attract supporters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#CED0D4] text-[#65676B]">
                        <th className="py-2 pr-3 font-semibold">Subscriber</th>
                        <th className="py-2 px-2 font-semibold">Badge</th>
                        <th className="py-2 px-2 text-right font-semibold">Monthly</th>
                        <th className="py-2 px-2 font-semibold">Status</th>
                        <th className="py-2 pl-2 text-right font-semibold">Renews</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E6EB]">
                      {mySubscribers.map((s) => (
                        <tr key={s.id} className="hover:bg-[#F2F2F2]">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar src={s.subscriber_avatar} name={s.subscriber_name} size={32} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 font-semibold text-[#050505]">
                                  <span className="truncate">{s.subscriber_name}</span>
                                  {Boolean(s.subscriber_verified) && <VerifiedBadge size={13} />}
                                </div>
                                <div className="text-[12px] text-[#65676B]">@{s.subscriber_username} · {s.subscriber_country}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-[#050505]">{s.badge_label}</td>
                          <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-[#050505]">${Number(s.monthly_price_usd).toFixed(2)}</td>
                          <td className="py-2.5 px-2">
                            <span className={`font-semibold capitalize ${s.status === 'active' ? 'text-[#31A24C]' : s.status === 'past_due' ? 'text-[#E41E3F]' : 'text-[#65676B]'}`}>
                              {s.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 pl-2 text-right tabular-nums text-[#65676B]">
                            {s.current_period_end ? String(s.current_period_end).slice(0, 10) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <form onSubmit={handleUpdateTierPrice} className="fb-card p-5 lg:col-span-4 h-fit">
              <h3 className="text-[16px] font-bold text-[#050505]">Manage Subscription Tier</h3>
              <p className="mt-1 text-[13px] text-[#65676B]">
                Adjust your monthly fan membership price and supporter perks.
              </p>
              <div className="mt-4 space-y-3 text-[13px]">
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Monthly Price (USD)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.99"
                    max="199.99"
                    value={tierPrice}
                    onChange={(e) => setTierPrice(e.target.value)}
                    className="fb-input w-full px-3 py-2 text-[14px] tabular-nums"
                  />
                </div>
                <div className="rounded-lg bg-[#F0F2F5] p-3 text-[12px] text-[#65676B]">
                  Included perks: Creator Supporter badge, exclusive feed & studio posts, and priority comment visibility.
                </div>
                <button type="submit" className="fb-btn-primary w-full px-4 py-2 text-[14px]">
                  Update Tier Price
                </button>
              </div>
            </form>
          </div>

          {/* Creator Subscriptions Directory */}
          <div className="fb-card p-5">
            <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Creators & Your Active Memberships</h3>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {creators.map((c) => (
                <div key={c.id} className="flex flex-col justify-between rounded-lg border border-[#CED0D4] p-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <Avatar src={c.avatar_url} name={c.full_name} size={44} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[15px] font-bold text-[#050505]">
                          <span className="truncate">{c.full_name}</span>
                          {Boolean(c.is_verified) && <VerifiedBadge size={14} />}
                        </div>
                        <div className="text-[12px] text-[#65676B] truncate">{c.category} · {c.country}</div>
                      </div>
                    </div>
                    <p className="mt-2.5 text-[13px] text-[#65676B] line-clamp-2">{c.headline || c.bio}</p>
                    <div className="mt-2.5 flex items-center gap-2 text-[13px] tabular-nums">
                      <span className="text-[#65676B]">{Number(c.followers_count || 0).toLocaleString()} followers</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-[#0866FF]">${Number(c.subscription_price_usd).toFixed(2)}/month</span>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-[#E4E6EB] pt-3">
                    {c.id === currentUser.id ? (
                      <div className="text-[13px] font-semibold text-[#65676B]">Your Creator Tier</div>
                    ) : !c.subscription_enabled ? (
                      <div className="flex items-center gap-1.5 text-[13px] text-[#65676B]">
                        <Clock className="h-4 w-4" /> Subscriptions pending approval
                      </div>
                    ) : c.mySubscription?.status === 'active' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#31A24C]">Active Supporter</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/subscriptions/${c.mySubscription.id}/renew`, {
                                  method: 'POST',
                                  body: JSON.stringify({ simulateFailure: false }),
                                });
                                setNotice('Subscription renewed in Test Mode.');
                                await loadAll();
                              } catch (err: any) {
                                setNotice(err.message);
                              }
                            }}
                            className="fb-btn-tint px-3 py-1.5 text-[12px]"
                          >
                            Renew
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelSub(c.mySubscription.id)}
                            className="fb-btn-secondary px-3 py-1.5 text-[12px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSubscribe(c.id, currentUser.country === 'BD' ? 'bkash' : 'stripe')}
                        className="fb-btn-primary w-full px-4 py-2 text-[13px]"
                      >
                        Subscribe (Test Sandbox)
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Subscription Payment History */}
          <div className="fb-card p-5">
            <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Subscription Payment History</h3>
            {subHistory.length === 0 ? (
              <p className="text-[13px] text-[#65676B]">No subscription payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#CED0D4] text-[#65676B]">
                      <th className="py-2 pr-3 font-semibold">Subscriber</th>
                      <th className="py-2 px-2 font-semibold">Creator</th>
                      <th className="py-2 px-2 text-right font-semibold">Amount</th>
                      <th className="py-2 px-2 font-semibold">Provider</th>
                      <th className="py-2 px-2 font-semibold">Status</th>
                      <th className="py-2 pl-2 text-right font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E6EB]">
                    {subHistory.map((sp) => (
                      <tr key={sp.id} className="hover:bg-[#F2F2F2]">
                        <td className="py-2.5 pr-3 font-semibold text-[#050505]">{sp.subscriber_name}</td>
                        <td className="py-2.5 px-2 text-[#050505]">{sp.creator_name}</td>
                        <td className="py-2.5 px-2 text-right font-semibold tabular-nums">${Number(sp.amount).toFixed(2)}</td>
                        <td className="py-2.5 px-2 uppercase text-[#65676B]">{sp.provider_key}</td>
                        <td className="py-2.5 px-2 font-semibold text-[#31A24C] capitalize">
                          {sp.status}{sp.is_test_mode ? ' (Test)' : ''}
                        </td>
                        <td className="py-2.5 pl-2 text-right tabular-nums text-[#65676B]">{String(sp.created_at).slice(0, 16)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 3: VIRTUAL GIFTS & STARS
          ============================================================ */}
      {subTab === 'gifts' && giftData && (
        <div className="space-y-4">
          {/* Star & Gift KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Your Star Balance</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#0866FF]">{Number(giftData.starBalance || 0).toLocaleString()} ★</div>
              <div className="mt-1 text-[12px] text-[#65676B]">Available to send gifts</div>
            </div>
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Gifts Received</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#050505]">{giftsReceived.length}</div>
              <div className="mt-1 text-[12px] text-[#65676B]">From community supporters</div>
            </div>
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Net Gift Earnings</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#31A24C]">${totalGiftNetUsd.toFixed(2)}</div>
              <div className="mt-1 text-[12px] text-[#65676B]">Credited to creator balance</div>
            </div>
            <div className="fb-card p-4">
              <div className="text-[13px] font-medium text-[#65676B]">Gifts Sent</div>
              <div className="mt-1 text-[22px] font-bold tabular-nums text-[#050505]">{giftsSent.length}</div>
              <div className="mt-1 text-[12px] text-[#65676B]">To fellow creators</div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="fb-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[16px] font-bold text-[#050505]">Top Up Star Wallet</h3>
                    <p className="text-[13px] text-[#65676B]">Purchase Stars in Test Sandbox mode to support creators on posts and videos.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[500, 1500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => handleBuyStars(amt)}
                        className="fb-btn-tint flex items-center gap-1.5 px-3.5 py-2 text-[13px] whitespace-nowrap shrink-0"
                      >
                        <Star className="h-4 w-4" />
                        <span>Buy {amt} Stars (${(amt * 0.01).toFixed(2)})</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="fb-card p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[16px] font-bold text-[#050505]">Virtual Gift Catalog</h3>
                    <p className="text-[13px] text-[#65676B]">Choose a creator and send a virtual gift instantly.</p>
                  </div>
                  <select
                    value={selectedCreatorId}
                    onChange={(e) => setSelectedCreatorId(e.target.value)}
                    className="fb-input px-3 py-2 text-[13px] font-semibold"
                  >
                    {creators
                      .filter((c) => c.id !== currentUser.id && c.gifts_enabled)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          Recipient: {c.full_name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {giftData.gifts.map((g: any) => (
                    <div key={g.id} className="flex items-center justify-between rounded-lg border border-[#CED0D4] p-3.5">
                      <div>
                        <div className="text-[15px] font-bold text-[#050505]">{lang === 'bn' ? g.name_bn : g.name_en}</div>
                        <div className="mt-0.5 text-[13px] text-[#65676B] tabular-nums">
                          {g.star_cost} ★ · ${Number(g.usd_value).toFixed(2)} value
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSendGift(g.id)}
                        className="fb-btn-primary px-3.5 py-1.5 text-[13px] whitespace-nowrap shrink-0"
                      >
                        Send Gift
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="fb-card p-5 lg:col-span-5">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0866FF]" />
                <h3 className="text-[16px] font-bold text-[#050505]">Gift Transaction Ledger</h3>
              </div>
              {giftHistory.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[#65676B]">No gift transactions yet.</p>
              ) : (
                <div className="divide-y divide-[#E4E6EB] text-[13px]">
                  {giftHistory.map((h: any) => (
                    <div key={h.id} className="py-3">
                      <div className="flex items-center justify-between gap-2 font-semibold text-[#050505]">
                        <span className="truncate">{h.sender_name} → {h.creator_name}</span>
                        <span className="tabular-nums text-[#0866FF] shrink-0">
                          {h.stars_spent} ★ (${Number(h.creator_net).toFixed(2)} net)
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[12px] text-[#65676B]">
                        <span>{lang === 'bn' ? h.name_bn : h.name_en} · <span className="text-[#31A24C] font-semibold capitalize">{h.status}</span></span>
                        <span className="tabular-nums">{String(h.created_at).slice(0, 16)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
