import React, { useEffect, useState } from 'react';
import { Megaphone, Building2, Users, PlusCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang, t } from '../lib/i18n';
import { AreaMetricChart, BarComparisonChart } from './Charts';

const AD_MEDIA_PRESETS = [
  { label: 'Studio Tech Creative', url: '/src/assets/images/ad_creative_tech_1796709435449.jpg' },
  { label: 'Daylight Studio Backdrop', url: '/src/assets/images/cover_creator_studio_1796709436030.jpg' },
  { label: 'Camera Gimbal Setup', url: '/src/assets/images/story_camera_rig_1796710867759.jpg' },
];

export function AdsBusinessView({ mode, lang }: { mode: 'ads' | 'business'; lang: Lang }) {
  const [adsData, setAdsData] = useState<any>(null);
  const [bizData, setBizData] = useState<any>(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [showBuilder, setShowBuilder] = useState(false);

  // Campaign Form
  const [campName, setCampName] = useState('');
  const [objective, setObjective] = useState('website_traffic');
  const [headline, setHeadline] = useState('');
  const [primaryText, setPrimaryText] = useState('');
  const [destUrl, setDestUrl] = useState('https://auroralabs.example.com');
  const [mediaUrl, setMediaUrl] = useState('/src/assets/images/ad_creative_tech_1796709435449.jpg');
  const [budgetAmount, setBudgetAmount] = useState('50');
  const [countries, setCountries] = useState('US,BD,GB');

  // Business Forms
  const [bizName, setBizName] = useState('');
  const [pageName, setPageName] = useState('');
  const [pageCategory, setPageCategory] = useState('Media & Brand');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('Editor');

  async function loadAll() {
    setLoading(true);
    try {
      const [a, b] = await Promise.all([
        apiFetch('/api/ads/dashboard'),
        apiFetch('/api/business/overview'),
      ]);
      setAdsData(a);
      setBizData(b);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleFundAds() {
    await apiFetch('/api/ads/fund', { method: 'POST', body: JSON.stringify({ amount: 100 }) });
    setNotice('Added $100.00 Test Sandbox funds & verified ad billing.');
    await loadAll();
  }

  async function handleCreateCampaign(e: React.FormEvent, submitForReview: boolean) {
    e.preventDefault();
    try {
      await apiFetch('/api/ads/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          campaignName: campName,
          objective,
          headline,
          primaryText,
          destinationUrl: destUrl,
          mediaUrl,
          budgetAmount: Number(budgetAmount),
          countries: countries.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          submitForReview,
        }),
      });
      setCampName('');
      setHeadline('');
      setPrimaryText('');
      setShowBuilder(false);
      setNotice(submitForReview ? 'Campaign submitted for Admin review.' : 'Campaign saved as Draft.');
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleToggleCampaign(id: string, status: string) {
    try {
      await apiFetch(`/api/ads/campaigns/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleCreateBiz(e: React.FormEvent) {
    e.preventDefault();
    if (!bizName.trim()) return;
    await apiFetch('/api/business/accounts', { method: 'POST', body: JSON.stringify({ businessName: bizName }) });
    setBizName('');
    setNotice('Business Account created.');
    await loadAll();
  }

  async function handleCreatePage(e: React.FormEvent) {
    e.preventDefault();
    if (!pageName.trim()) return;
    await apiFetch('/api/business/pages', {
      method: 'POST',
      body: JSON.stringify({
        businessId: bizData?.businesses?.[0]?.id,
        name: pageName,
        category: pageCategory,
      }),
    });
    setPageName('');
    setNotice('Page created and connected.');
    await loadAll();
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!bizData?.businesses?.[0]?.id) {
      setNotice('Create a Business Account first.');
      return;
    }
    try {
      await apiFetch('/api/business/members', {
        method: 'POST',
        body: JSON.stringify({
          businessId: bizData.businesses[0].id,
          email: memberEmail,
          roleKey: memberRole,
        }),
      });
      setMemberEmail('');
      setNotice('Team member role assigned.');
      await loadAll();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  if (loading && !adsData) {
    return (
      <div className="space-y-4">
        <div className="fb-card h-24 animate-pulse bg-white" />
        <div className="fb-card h-64 animate-pulse bg-white" />
      </div>
    );
  }

  const adMetrics = adsData?.adMetrics || {};
  const campaigns: any[] = adsData?.campaigns || [];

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

      {mode === 'ads' ? (
        <>
          {/* Ad Account & Ad Performance Header */}
          <div className="fb-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Megaphone className="h-5 w-5 text-[#0866FF]" />
                <h2 className="text-[20px] font-bold text-[#050505]">Ad Performance & Ads Manager</h2>
              </div>
              <p className="mt-0.5 text-[13px] text-[#65676B]">
                {adsData?.adAccount?.account_name} · Billing:{' '}
                <span className={`font-semibold ${adsData?.adAccount?.billing_verified ? 'text-[#31A24C]' : 'text-[#D97706]'}`}>
                  {adsData?.adAccount?.billing_verified ? 'Verified (Test Mode)' : 'Unverified'}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-right mr-1">
                <div className="text-[12px] text-[#65676B]">Prepaid Balance</div>
                <div className="text-[18px] font-bold tabular-nums text-[#050505]">
                  ${Number(adsData?.adAccount?.prepaid_balance || 0).toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleFundAds}
                className="fb-btn-secondary px-3.5 py-2 text-[13px] whitespace-nowrap shrink-0"
              >
                {t(lang, 'addFunds')}
              </button>
              <button
                type="button"
                onClick={() => setShowBuilder((s) => !s)}
                className="fb-btn-primary flex items-center gap-1.5 px-4 py-2 text-[13px] whitespace-nowrap shrink-0"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{showBuilder ? 'Close Builder' : t(lang, 'createCampaign')}</span>
              </button>
            </div>
          </div>

          {/* Ad Performance KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Active Campaigns', val: Number(adMetrics.activeCampaigns || 0).toLocaleString(), sub: `${campaigns.length} total campaigns` },
              { label: 'Ad Impressions', val: Number(adMetrics.totalImpressions || 0).toLocaleString(), sub: 'Valid feed deliveries' },
              { label: 'Link Clicks', val: Number(adMetrics.totalClicks || 0).toLocaleString(), sub: 'Verified destination taps' },
              { label: 'Average CTR', val: `${Number(adMetrics.avgCtr || 0).toFixed(2)}%`, sub: 'Click-through ratio', highlight: true },
              { label: 'Total Ad Spend', val: `$${Number(adMetrics.totalSpend || 0).toFixed(2)}`, sub: 'Billed across campaigns' },
            ].map((kpi) => (
              <div key={kpi.label} className="fb-card p-4">
                <div className="text-[13px] font-medium text-[#65676B]">{kpi.label}</div>
                <div className={`mt-1 text-[22px] font-bold tabular-nums ${kpi.highlight ? 'text-[#0866FF]' : 'text-[#050505]'}`}>{kpi.val}</div>
                <div className="mt-1 text-[12px] text-[#65676B]">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {/* Ad Performance Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <AreaMetricChart
              title="Ad Impressions & Clicks"
              subtitle="Daily valid ad delivery and click activity"
              primaryLabel="Impressions"
              secondaryLabel="Clicks"
              data={adMetrics.dailySeries || []}
            />
            <BarComparisonChart
              title="Spend by Campaign"
              subtitle="Allocated spend across active and paused campaigns"
              items={campaigns.map((c) => ({
                label: c.campaign_name,
                value: Number(c.spent_amount || 0),
                meta: `${c.impressions || 0} imp · ${c.clicks || 0} clicks`,
              }))}
            />
          </div>

          {/* Campaign Builder */}
          {showBuilder && (
            <form onSubmit={(e) => handleCreateCampaign(e, true)} className="fb-card p-5">
              <h3 className="mb-4 text-[16px] font-bold text-[#050505]">Create Advertising Campaign</h3>
              <div className="grid gap-3 md:grid-cols-3 text-[13px]">
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Campaign Name</label>
                  <input required value={campName} onChange={(e) => setCampName(e.target.value)} placeholder="Q1 Product Launch" className="fb-input w-full px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Objective</label>
                  <select value={objective} onChange={(e) => setObjective(e.target.value)} className="fb-input w-full px-3 py-2">
                    <option value="brand_awareness">Brand Awareness</option>
                    <option value="website_traffic">Website Traffic</option>
                    <option value="engagement">Engagement</option>
                    <option value="video_views">Video Views</option>
                    <option value="page_followers">Page Followers</option>
                    <option value="lead_generation">Lead Generation</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Daily Budget (USD)</label>
                  <input type="number" min="5" value={budgetAmount} onChange={(e) => setBudgetAmount(e.target.value)} className="fb-input w-full px-3 py-2 tabular-nums" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Headline</label>
                  <input required value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Studio Wireless Monitors" className="fb-input w-full px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Destination URL</label>
                  <input required type="url" value={destUrl} onChange={(e) => setDestUrl(e.target.value)} className="fb-input w-full px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Target Countries</label>
                  <input value={countries} onChange={(e) => setCountries(e.target.value)} className="fb-input w-full px-3 py-2" />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block font-semibold text-[#65676B]">Primary Ad Text</label>
                  <input required value={primaryText} onChange={(e) => setPrimaryText(e.target.value)} placeholder="Compelling ad message..." className="fb-input w-full px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Creative Preset / Image URL</label>
                  <select
                    value={AD_MEDIA_PRESETS.some((p) => p.url === mediaUrl) ? mediaUrl : ''}
                    onChange={(e) => {
                      if (e.target.value) setMediaUrl(e.target.value);
                    }}
                    className="fb-input w-full px-3 py-2"
                  >
                    <option value="">Custom creative URL</option>
                    {AD_MEDIA_PRESETS.map((p) => (
                      <option key={p.url} value={p.url}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={(e) => handleCreateCampaign(e, false)} className="fb-btn-secondary px-4 py-2 text-[13px]">
                  Save Draft
                </button>
                <button type="submit" className="fb-btn-primary px-4 py-2 text-[13px]">
                  Submit for Admin Review
                </button>
              </div>
            </form>
          )}

          {/* Campaigns Table */}
          <div className="fb-card p-5">
            <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Campaign Performance & Delivery</h3>
            {campaigns.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CED0D4] py-8 text-center text-[13px] text-[#65676B]">
                No advertising campaigns yet. Click Create Campaign to launch your first promoted post or product ad.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#CED0D4] text-[#65676B]">
                      <th className="py-2 pr-3 font-semibold">Campaign & Creative</th>
                      <th className="py-2 px-2 font-semibold">Status</th>
                      <th className="py-2 px-2 text-right font-semibold">Impressions</th>
                      <th className="py-2 px-2 text-right font-semibold">Clicks</th>
                      <th className="py-2 px-2 text-right font-semibold">CTR</th>
                      <th className="py-2 px-2 text-right font-semibold">Spent / Budget</th>
                      <th className="py-2 pl-2 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E6EB]">
                    {campaigns.map((c: any) => {
                      const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00';
                      return (
                        <tr key={c.id} className="hover:bg-[#F2F2F2]">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-3">
                              {c.media_url && (
                                <img
                                  src={c.media_url}
                                  alt={c.campaign_name}
                                  referrerPolicy="no-referrer"
                                  className="h-10 w-14 rounded object-cover bg-[#F0F2F5] shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-[#050505] truncate">{c.campaign_name}</div>
                                <div className="text-[12px] text-[#65676B] capitalize truncate">
                                  {String(c.objective).replace(/_/g, ' ')} {c.headline ? `· ${c.headline}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            <span
                              className={`font-semibold whitespace-nowrap ${
                                c.status === 'Active'
                                  ? 'text-[#31A24C]'
                                  : c.status === 'Rejected'
                                  ? 'text-[#E41E3F]'
                                  : c.status === 'Pending Review'
                                  ? 'text-[#0866FF]'
                                  : 'text-[#D97706]'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#050505]">{Number(c.impressions || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#050505]">{Number(c.clicks || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-[#0866FF]">{ctr}%</td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#050505]">
                            ${Number(c.spent_amount).toFixed(2)} / ${Number(c.budget_amount).toFixed(2)}
                          </td>
                          <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                            {c.status === 'Draft' && (
                              <button type="button" onClick={() => handleToggleCampaign(c.id, 'Pending Review')} className="font-semibold text-[#0866FF] hover:underline">
                                Submit
                              </button>
                            )}
                            {c.status === 'Active' && (
                              <button type="button" onClick={() => handleToggleCampaign(c.id, 'Paused')} className="font-semibold text-[#D97706] hover:underline">
                                Pause
                              </button>
                            )}
                            {c.status === 'Paused' && (
                              <button type="button" onClick={() => handleToggleCampaign(c.id, 'Active')} className="font-semibold text-[#31A24C] hover:underline">
                                Resume
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* BUSINESS SUITE */
        <div className="space-y-4">
          <div className="fb-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#0866FF]" />
                <h2 className="text-[20px] font-bold text-[#050505]">{t(lang, 'navBusiness')}</h2>
              </div>
              <p className="mt-0.5 text-[13px] text-[#65676B]">
                Manage Business Accounts, connected Pages, Page Analytics, and Team Roles.
              </p>
            </div>
            <form onSubmit={handleCreateBiz} className="flex gap-2">
              <input value={bizName} onChange={(e) => setBizName(e.target.value)} placeholder="New Business Name" className="fb-input px-3 py-1.5 text-[13px]" />
              <button type="submit" className="fb-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] whitespace-nowrap shrink-0">
                <PlusCircle className="h-4 w-4" /> Create Business
              </button>
            </form>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <AreaMetricChart
                title="Page Impressions & Reach"
                primaryLabel="Impressions"
                secondaryLabel="Reach"
                data={(bizData?.pageAnalytics || []).map((pa: any) => ({
                  label: pa.metric_date,
                  value: pa.impressions,
                  secondary: pa.reach,
                }))}
              />

              <div className="fb-card p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-[#050505]">Connected Pages & Metrics</h3>
                  <form onSubmit={handleCreatePage} className="flex gap-2">
                    <input value={pageName} onChange={(e) => setPageName(e.target.value)} placeholder="Page name" className="fb-input px-2.5 py-1.5 text-[13px]" />
                    <input value={pageCategory} onChange={(e) => setPageCategory(e.target.value)} placeholder="Category" className="fb-input w-28 px-2.5 py-1.5 text-[13px]" />
                    <button type="submit" className="fb-btn-secondary px-3 py-1.5 text-[13px] whitespace-nowrap">Add Page</button>
                  </form>
                </div>
                <div className="divide-y divide-[#E4E6EB]">
                  {(bizData?.pages || []).map((pg: any) => (
                    <div key={pg.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                      <div>
                        <div className="font-bold text-[#050505]">{pg.name}</div>
                        <div className="text-[#65676B]">{pg.category} · {Number(pg.followers_count || 0).toLocaleString()} followers</div>
                      </div>
                      <div className="flex gap-4 tabular-nums text-[#65676B]">
                        <span>{Number(pg.total_impressions || 0).toLocaleString()} imp</span>
                        <span>{Number(pg.total_reach || 0).toLocaleString()} reach</span>
                        <span className="font-bold text-[#0866FF]">${Number(pg.total_revenue || 0).toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div className="fb-card p-5">
                <h3 className="mb-3 flex items-center gap-2 text-[16px] font-bold text-[#050505]">
                  <Users className="h-4 w-4 text-[#0866FF]" />
                  <span>Business Team & Role Permissions</span>
                </h3>
                <form onSubmit={handleAddMember} className="mb-4 space-y-2 text-[13px]">
                  <input
                    type="email"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="Team member Freebook email"
                    className="fb-input w-full px-3 py-2"
                  />
                  <div className="flex gap-2">
                    <select value={memberRole} onChange={(e) => setMemberRole(e.target.value)} className="fb-input flex-1 px-3 py-2">
                      {(bizData?.roles || []).map((r: any) => (
                        <option key={r.role_key} value={r.role_key}>{r.label}</option>
                      ))}
                    </select>
                    <button type="submit" className="fb-btn-primary px-4 py-2 text-[13px]">Assign</button>
                  </div>
                </form>

                <div className="divide-y divide-[#E4E6EB] text-[13px]">
                  {(bizData?.members || []).map((m: any) => (
                    <div key={m.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <div className="font-semibold text-[#050505]">{m.full_name}</div>
                        <div className="text-[#65676B]">{m.email} · {m.business_name}</div>
                      </div>
                      <span className="font-semibold text-[#0866FF]">{m.role_key}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="fb-card p-5">
                <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Community Groups</h3>
                <div className="divide-y divide-[#E4E6EB] text-[13px]">
                  {(bizData?.groups || []).map((g: any) => (
                    <div key={g.id} className="py-2.5">
                      <div className="font-semibold text-[#050505]">{g.name}</div>
                      <div className="text-[#65676B]">{Number(g.members_count || 0).toLocaleString()} members · {g.privacy}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
