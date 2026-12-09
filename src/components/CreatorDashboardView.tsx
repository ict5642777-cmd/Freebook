import React, { useEffect, useState } from 'react';
import {
  Download,
  Calendar,
  CheckCircle2,
  MessageCircle,
  Video,
  FileText,
  Send,
  BarChart3,
  Users,
  Clapperboard,
  TrendingUp,
  Search,
  Eye,
  Clock,
  Globe,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import { apiFetch, downloadCsv } from '../lib/api';
import { Lang, t } from '../lib/i18n';
import { AreaMetricChart, BarComparisonChart } from './Charts';

type DashboardSection = 'pro' | 'content' | 'audience' | 'studio';

const MEDIA_PRESETS = [
  { label: 'Studio Lighting Cover', url: '/src/assets/images/cover_creator_studio_1796709436030.jpg' },
  { label: 'Camera Gimbal Rig', url: '/src/assets/images/story_camera_rig_1796710867759.jpg' },
  { label: 'Dhaka Heritage Street', url: '/src/assets/images/story_dhaka_street_1796710864952.jpg' },
  { label: 'Audio Gear Creative', url: '/src/assets/images/ad_creative_tech_1796709435449.jpg' },
];

export function CreatorDashboardView({
  mode,
  lang,
  onRefreshUser,
  onNavigate,
}: {
  mode: DashboardSection;
  lang: Lang;
  onRefreshUser: () => void;
  onNavigate?: (tab: string) => void;
}) {
  const [section, setSection] = useState<DashboardSection>(mode);
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly');
  const [dash, setDash] = useState<any>(null);
  const [studio, setStudio] = useState<any>(null);
  const [earningsInfo, setEarningsInfo] = useState<any>(null);
  const [monetizationPrograms, setMonetizationPrograms] = useState<any[]>([]);
  const [studioTab, setStudioTab] = useState<'published' | 'drafts' | 'calendar' | 'comments' | 'inbox' | 'media'>('published');
  const [loading, setLoading] = useState(true);

  // Content Performance Filters
  const [contentSearch, setContentSearch] = useState('');
  const [contentFormat, setContentFormat] = useState<'all' | 'video' | 'reel' | 'image' | 'text'>('all');
  const [contentSort, setContentSort] = useState<'views' | 'engagement' | 'recent'>('views');

  // Professional Mode Settings form
  const [proCategory, setProCategory] = useState('Digital Creator');
  const [proHeadline, setProHeadline] = useState('');
  const [subPrice, setSubPrice] = useState('4.99');

  // Studio Composer
  const [newContent, setNewContent] = useState('');
  const [newType, setNewType] = useState<'text' | 'video' | 'image' | 'reel' | 'story'>('video');
  const [newMediaUrl, setNewMediaUrl] = useState('/src/assets/images/cover_creator_studio_1796709436030.jpg');
  const [newStatus, setNewStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [schedDate, setSchedDate] = useState('2026-12-15T14:00');
  const [isSubOnly, setIsSubOnly] = useState(false);

  // Inbox reply
  const [replyTo, setReplyTo] = useState('');
  const [replyText, setReplyText] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setSection(mode);
  }, [mode]);

  async function loadAll() {
    setLoading(true);
    try {
      const [d, s, e, m] = await Promise.all([
        apiFetch(`/api/professional/dashboard?range=${range}`),
        apiFetch('/api/studio/content'),
        apiFetch('/api/earnings'),
        apiFetch('/api/monetization/overview'),
      ]);
      setDash(d);
      setStudio(s);
      setEarningsInfo(e);
      setMonetizationPrograms(m.programs || []);
      if (d.professionalProfile) {
        setProCategory(d.professionalProfile.category || 'Digital Creator');
        setProHeadline(d.professionalProfile.headline || '');
        setSubPrice(String(d.professionalProfile.subscription_price_usd || 4.99));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [range]);

  async function toggleProMode(active: boolean) {
    await apiFetch('/api/professional/toggle', {
      method: 'POST',
      body: JSON.stringify({
        active,
        category: proCategory,
        headline: proHeadline,
        subscriptionPriceUsd: Number(subPrice),
      }),
    });
    setNotice(active ? 'Professional Mode enabled on your profile.' : 'Professional Mode disabled.');
    onRefreshUser();
    await loadAll();
  }

  async function handleStudioCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newContent.trim()) return;
    await apiFetch('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        content: newContent,
        mediaType: newType,
        mediaUrl: newType === 'text' ? undefined : newMediaUrl,
        status: newStatus,
        scheduledFor: newStatus === 'scheduled' ? new Date(schedDate).toISOString() : undefined,
        isSubscriberOnly: isSubOnly,
      }),
    });
    setNewContent('');
    setNotice(`Content saved as ${newStatus}.`);
    await loadAll();
  }

  async function handlePublishScheduled(postId: string) {
    await apiFetch(`/api/posts/${postId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'published' }),
    });
    setNotice('Post published immediately.');
    await loadAll();
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!replyTo || !replyText.trim()) return;
    await apiFetch('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ recipientId: replyTo, body: replyText }),
    });
    setReplyText('');
    setNotice('Message sent.');
    await loadAll();
  }

  if (loading && !dash) {
    return (
      <div className="space-y-4">
        <div className="fb-card h-28 animate-pulse bg-white" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="fb-card h-24 animate-pulse bg-white" />
          ))}
        </div>
        <div className="fb-card h-64 animate-pulse bg-white" />
      </div>
    );
  }

  const proActive = Boolean(dash?.professionalProfile?.is_active);
  const kpis = dash?.kpis || {};
  const posts = studio?.posts || [];
  const publishedPosts = posts.filter((p: any) => p.status === 'published');
  const draftOrScheduled = posts.filter((p: any) => p.status === 'draft' || p.status === 'scheduled');
  const mediaPosts = posts.filter((p: any) => p.media_url);

  const topPostsList: any[] = dash?.topPosts || [];
  const filteredContent = topPostsList
    .filter((p) => (contentFormat === 'all' ? true : p.media_type === contentFormat))
    .filter((p) => {
      const q = contentSearch.trim().toLowerCase();
      return !q || (p.content || '').toLowerCase().includes(q) || (p.page_name || '').toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (contentSort === 'engagement') {
        const ea = Number(a.likes_count || 0) + Number(a.comments_count || 0) + Number(a.shares_count || 0);
        const eb = Number(b.likes_count || 0) + Number(b.comments_count || 0) + Number(b.shares_count || 0);
        return eb - ea;
      }
      if (contentSort === 'recent') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return Number(b.views_count || 0) - Number(a.views_count || 0);
    });

  const totalDemographicsUsers = Math.max(
    1,
    (dash?.demographics || []).reduce((acc: number, d: any) => acc + Number(d.user_count || 0), 0)
  );

  const sectionTabs: { id: DashboardSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'pro', label: t(lang, 'navProDashboard'), icon: BarChart3 },
    { id: 'content', label: 'Content Performance', icon: TrendingUp },
    { id: 'audience', label: 'Audience Analytics', icon: Users },
    { id: 'studio', label: t(lang, 'navStudio'), icon: Clapperboard },
  ];

  const avgEngagementRate =
    Number(kpis.totalReach || 0) > 0
      ? ((Number(kpis.postEngagement || 0) / Number(kpis.totalReach || 1)) * 100).toFixed(2)
      : '0.00';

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

      {/* Unified Facebook Professional Workspace Header */}
      <div className="fb-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[20px] font-bold text-[#050505]">
                {section === 'pro'
                  ? t(lang, 'navProDashboard')
                  : section === 'content'
                  ? 'Content Performance'
                  : section === 'audience'
                  ? 'Audience Analytics'
                  : t(lang, 'navStudio')}
              </h2>
              <span className="text-[#65676B]" aria-hidden="true">·</span>
              <span className={`text-[13px] font-semibold ${proActive ? 'text-[#31A24C]' : 'text-[#65676B]'}`}>
                {proActive ? t(lang, 'proModeOn') : 'Personal Profile'}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] text-[#65676B]">
              {dash?.professionalProfile?.category || 'Digital Creator'} · Verified insights across posts, video watch time, and creator revenue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-lg bg-[#F0F2F5] p-1">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-md px-2.5 py-1.5 text-[13px] font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                    range === r ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  section === 'content' ? `freebook-content-performance.csv` : `freebook-creator-analytics-${range}.csv`,
                  section === 'content' ? filteredContent : dash?.chartSeries || []
                )
              }
              className="fb-btn-secondary flex items-center gap-1.5 px-3 py-2 text-[13px] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>{t(lang, 'exportCsv')}</span>
            </button>
            <button
              type="button"
              onClick={() => toggleProMode(!proActive)}
              className={`${proActive ? 'fb-btn-secondary' : 'fb-btn-primary'} px-3.5 py-2 text-[13px] whitespace-nowrap shrink-0`}
            >
              {proActive ? 'Turn Off Pro Mode' : t(lang, 'proModeOff')}
            </button>
          </div>
        </div>

        {/* Facebook Underline Sub-Navigation */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-[#E4E6EB] px-3 sm:px-5 no-scrollbar">
          {sectionTabs.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSection(tab.id);
                  if (onNavigate) {
                    const routeMap: Record<DashboardSection, string> = {
                      pro: 'pro',
                      content: 'content_perf',
                      audience: 'audience',
                      studio: 'studio',
                    };
                    onNavigate(routeMap[tab.id]);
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
          SECTION 1: PROFESSIONAL DASHBOARD OVERVIEW
          ============================================================ */}
      {section === 'pro' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: t(lang, 'followers'), val: Number(kpis.totalFollowers || 0).toLocaleString(), sub: `+${Number(kpis.newFollowers || 0).toLocaleString()} this ${range}` },
              { label: t(lang, 'totalReach'), val: Number(kpis.totalReach || 0).toLocaleString(), sub: `${Number(kpis.totalImpressions || 0).toLocaleString()} impressions` },
              { label: t(lang, 'engagement'), val: Number(kpis.postEngagement || 0).toLocaleString(), sub: `${avgEngagementRate}% of reach` },
              { label: t(lang, 'videoViews'), val: Number(kpis.videoViews || 0).toLocaleString(), sub: `${Number(kpis.watchTimeMinutes || 0).toLocaleString()} watch min` },
              { label: t(lang, 'estimatedEarnings'), val: `$${Number(kpis.estimatedEarnings || 0).toFixed(2)}`, sub: `$${Number(kpis.monthlyRevenue || 0).toFixed(2)} available + pending`, accent: true },
            ].map((k) => (
              <div key={k.label} className="fb-card p-4">
                <div className="text-[13px] font-medium text-[#65676B] truncate">{k.label}</div>
                <div className={`mt-1 text-[22px] font-bold tabular-nums ${k.accent ? 'text-[#0866FF]' : 'text-[#050505]'}`}>
                  {k.val}
                </div>
                <div className="mt-1 text-[12px] text-[#65676B] tabular-nums truncate">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Performance Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <AreaMetricChart
              title="Impressions & Reach Performance"
              subtitle={`Reporting window: ${range}`}
              primaryLabel="Impressions"
              secondaryLabel="Reach"
              data={(dash?.chartSeries || []).map((r: any) => ({
                label: r.metric_date,
                value: r.impressions,
                secondary: r.reach,
              }))}
            />
            <AreaMetricChart
              title="Video Views & Daily Revenue"
              subtitle="Verified creator monetization & watch activity"
              primaryLabel="Views"
              secondaryLabel="Revenue ($)"
              data={(dash?.chartSeries || []).map((r: any) => ({
                label: r.metric_date,
                value: r.views,
                secondary: r.revenue_usd,
              }))}
            />
          </div>

          {/* Monetization, Earnings Snapshot & Payouts */}
          {earningsInfo && (
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="fb-card p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-[#050505]">Earnings Overview</h3>
                  {onNavigate && (
                    <button type="button" onClick={() => onNavigate('earnings')} className="text-[13px] font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0">
                      See payouts
                    </button>
                  )}
                </div>
                <div className="divide-y divide-[#E4E6EB] text-[13px]">
                  {[
                    { label: t(lang, 'availableBalance'), val: earningsInfo.earnings?.available_balance || 0, color: 'text-[#0866FF]' },
                    { label: t(lang, 'pendingBalance'), val: earningsInfo.earnings?.pending_balance || 0, color: 'text-[#050505]' },
                    { label: t(lang, 'paidBalance'), val: earningsInfo.earnings?.paid_balance || 0, color: 'text-[#31A24C]' },
                    { label: 'Video & Content Ads', val: Number(earningsInfo.earnings?.video_ad_revenue || 0) + Number(earningsInfo.earnings?.content_ad_revenue || 0), color: 'text-[#050505]' },
                    { label: 'Creator Subscriptions', val: earningsInfo.earnings?.subscription_revenue || 0, color: 'text-[#050505]' },
                    { label: 'Stars & Virtual Gifts', val: earningsInfo.earnings?.gift_revenue || 0, color: 'text-[#050505]' },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between py-2.5">
                      <span className="text-[#65676B]">{row.label}</span>
                      <span className={`font-bold tabular-nums ${row.color}`}>${Number(row.val).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="fb-card p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-[#050505]">Monetization Programs</h3>
                  {onNavigate && (
                    <button type="button" onClick={() => onNavigate('monetization')} className="text-[13px] font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0">
                      Open center
                    </button>
                  )}
                </div>
                <div className="divide-y divide-[#E4E6EB] text-[13px]">
                  {monetizationPrograms.map(({ program, application, eligibility }: any) => {
                    const st = application?.eligibility_status || eligibility?.recommendedStatus || 'Not Eligible';
                    return (
                      <div key={program.program_key} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <div className="font-semibold text-[#050505] truncate">
                            {lang === 'bn' ? program.title_bn : program.title_en}
                          </div>
                          <div className="text-[12px] text-[#65676B] tabular-nums">
                            {program.creator_share_pct}% creator share
                          </div>
                        </div>
                        <span
                          className={`text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                            st === 'Approved'
                              ? 'text-[#31A24C]'
                              : st === 'Rejected' || st === 'Suspended'
                              ? 'text-[#E41E3F]'
                              : st === 'Under Review' || st === 'Eligible for Review'
                              ? 'text-[#0866FF]'
                              : 'text-[#65676B]'
                          }`}
                        >
                          {st}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="fb-card p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-[#050505]">Recent Payout History</h3>
                  {onNavigate && (
                    <button type="button" onClick={() => onNavigate('earnings')} className="text-[13px] font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0">
                      Manage
                    </button>
                  )}
                </div>
                {(earningsInfo.payoutRequests || []).length === 0 ? (
                  <p className="text-[13px] text-[#65676B]">No withdrawal requests submitted yet.</p>
                ) : (
                  <div className="divide-y divide-[#E4E6EB] text-[13px]">
                    {(earningsInfo.payoutRequests || []).slice(0, 5).map((pr: any) => (
                      <div key={pr.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <div className="font-bold text-[#050505] tabular-nums">${Number(pr.amount).toFixed(2)}</div>
                          <div className="text-[12px] text-[#65676B] uppercase truncate">
                            {pr.provider_key} · {pr.account_identifier_masked}
                          </div>
                        </div>
                        <span
                          className={`font-semibold whitespace-nowrap shrink-0 ${
                            pr.status === 'Paid'
                              ? 'text-[#31A24C]'
                              : pr.status === 'Rejected' || pr.status === 'Failed'
                              ? 'text-[#E41E3F]'
                              : 'text-[#D97706]'
                          }`}
                        >
                          {pr.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Top Content Preview & Professional Profile Settings */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="fb-card p-5 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-bold text-[#050505]">Top Performing Posts</h3>
                <button
                  type="button"
                  onClick={() => setSection('content')}
                  className="text-[13px] font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0"
                >
                  Full Content Performance
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#CED0D4] text-[#65676B]">
                      <th className="py-2 pr-3 font-semibold">Post</th>
                      <th className="py-2 px-2 font-semibold">Format</th>
                      <th className="py-2 px-2 text-right font-semibold">Views</th>
                      <th className="py-2 px-2 text-right font-semibold">Watch (m)</th>
                      <th className="py-2 pl-2 text-right font-semibold">Engagement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E6EB]">
                    {topPostsList.slice(0, 6).map((p: any) => (
                      <tr key={p.id} className="hover:bg-[#F2F2F2]">
                        <td className="max-w-[240px] truncate py-2.5 pr-3 font-semibold text-[#050505]">{p.content}</td>
                        <td className="py-2.5 px-2 capitalize text-[#65676B]">{p.media_type}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#050505]">{Number(p.views_count || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#65676B]">{Math.floor(Number(p.watch_time_seconds || 0) / 60)}</td>
                        <td className="py-2.5 pl-2 text-right font-semibold tabular-nums text-[#0866FF]">
                          {(Number(p.likes_count || 0) + Number(p.comments_count || 0) + Number(p.shares_count || 0)).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="fb-card p-5 lg:col-span-5">
              <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Professional Profile Settings</h3>
              <div className="space-y-3 text-[13px]">
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Creator Category</label>
                  <input
                    type="text"
                    value={proCategory}
                    onChange={(e) => setProCategory(e.target.value)}
                    className="fb-input w-full px-3 py-2 text-[14px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Profile Headline</label>
                  <input
                    type="text"
                    value={proHeadline}
                    onChange={(e) => setProHeadline(e.target.value)}
                    className="fb-input w-full px-3 py-2 text-[14px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Monthly Fan Subscription Price (USD)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.99"
                    value={subPrice}
                    onChange={(e) => setSubPrice(e.target.value)}
                    className="fb-input w-full px-3 py-2 text-[14px] tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => toggleProMode(true)}
                  className="fb-btn-primary w-full px-4 py-2 text-[14px]"
                >
                  Save Professional Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 2: CONTENT PERFORMANCE
          ============================================================ */}
      {section === 'content' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Published Posts', val: topPostsList.length.toLocaleString(), sub: `${draftOrScheduled.length} queued in Studio` },
              { label: 'Total Video Views', val: Number(kpis.videoViews || 0).toLocaleString(), sub: `${Number(kpis.watchTimeMinutes || 0).toLocaleString()} min watched` },
              { label: 'Total Impressions', val: Number(kpis.totalImpressions || 0).toLocaleString(), sub: `${Number(kpis.totalReach || 0).toLocaleString()} unique reach` },
              { label: 'Avg. Engagement Rate', val: `${avgEngagementRate}%`, sub: `${Number(kpis.postEngagement || 0).toLocaleString()} total interactions`, accent: true },
            ].map((k) => (
              <div key={k.label} className="fb-card p-4">
                <div className="text-[13px] font-medium text-[#65676B]">{k.label}</div>
                <div className={`mt-1 text-[22px] font-bold tabular-nums ${k.accent ? 'text-[#0866FF]' : 'text-[#050505]'}`}>{k.val}</div>
                <div className="mt-1 text-[12px] text-[#65676B] tabular-nums">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BarComparisonChart
              title="Impressions by Content Format"
              subtitle="Distribution across published post formats"
              valuePrefix=""
              items={(dash?.mediaBreakdown || []).map((m: any) => ({
                label: m.media_type.charAt(0).toUpperCase() + m.media_type.slice(1),
                value: Number(m.total_impressions || 0),
                meta: `${m.post_count} posts`,
              }))}
            />
            <BarComparisonChart
              title="Engagement by Content Format"
              subtitle="Reactions, comments, and shares combined"
              valuePrefix=""
              barColor="#31A24C"
              items={(dash?.mediaBreakdown || []).map((m: any) => ({
                label: m.media_type.charAt(0).toUpperCase() + m.media_type.slice(1),
                value: Number(m.total_engagement || 0),
                meta: `${Number(m.total_views || 0).toLocaleString()} views`,
              }))}
            />
          </div>

          <div className="fb-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-bold text-[#050505]">Post & Video Performance Breakdown</h3>
                <p className="text-[13px] text-[#65676B]">Search, filter by format, and compare reach and engagement rate.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-full bg-[#F0F2F5] px-3 py-1.5">
                  <Search className="h-4 w-4 text-[#65676B]" />
                  <input
                    type="text"
                    value={contentSearch}
                    onChange={(e) => setContentSearch(e.target.value)}
                    placeholder="Filter posts..."
                    className="ml-2 w-40 bg-transparent text-[13px] text-[#050505] placeholder-[#65676B] outline-none"
                  />
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-[#F0F2F5] p-1">
                  {(['all', 'video', 'reel', 'image', 'text'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setContentFormat(fmt)}
                      className={`rounded-md px-2.5 py-1 text-[12px] font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                        contentFormat === fmt ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                <select
                  value={contentSort}
                  onChange={(e) => setContentSort(e.target.value as any)}
                  className="fb-input px-2.5 py-1.5 text-[13px] font-semibold"
                >
                  <option value="views">Sort: Top Views</option>
                  <option value="engagement">Sort: Top Engagement</option>
                  <option value="recent">Sort: Most Recent</option>
                </select>
              </div>
            </div>

            {filteredContent.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CED0D4] py-10 text-center text-[14px] text-[#65676B]">
                No published posts match the active filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#CED0D4] text-[#65676B]">
                      <th className="py-2.5 pr-3 font-semibold">Content</th>
                      <th className="py-2.5 px-2 font-semibold">Format</th>
                      <th className="py-2.5 px-2 text-right font-semibold">Views</th>
                      <th className="py-2.5 px-2 text-right font-semibold">Reach</th>
                      <th className="py-2.5 px-2 text-right font-semibold">Watch (m)</th>
                      <th className="py-2.5 px-2 text-right font-semibold">Interactions</th>
                      <th className="py-2.5 px-2 text-right font-semibold">Eng. Rate</th>
                      <th className="py-2.5 pl-2 text-right font-semibold">Published</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E6EB]">
                    {filteredContent.map((p: any) => {
                      const interactions = Number(p.likes_count || 0) + Number(p.comments_count || 0) + Number(p.shares_count || 0);
                      const rate = Number(p.reach_count || 0) > 0 ? ((interactions / Number(p.reach_count)) * 100).toFixed(1) : '0.0';
                      return (
                        <tr key={p.id} className="hover:bg-[#F2F2F2]">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2.5 max-w-[300px]">
                              {p.media_url ? (
                                <img
                                  src={p.media_url}
                                  alt={p.media_type}
                                  referrerPolicy="no-referrer"
                                  className="h-10 w-14 rounded object-cover bg-[#F0F2F5] shrink-0"
                                />
                              ) : (
                                <span className="flex h-10 w-14 items-center justify-center rounded bg-[#F0F2F5] text-[#65676B] shrink-0">
                                  <FileText className="h-4 w-4" />
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-[#050505] truncate">{p.content}</div>
                                <div className="text-[12px] text-[#65676B] truncate">
                                  {p.page_name || 'Personal Profile'}
                                  {p.is_subscriber_only ? ' · Subscriber-Only' : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 capitalize text-[#65676B]">{p.media_type}</td>
                          <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-[#050505]">{Number(p.views_count || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#050505]">{Number(p.reach_count || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#65676B]">{Math.floor(Number(p.watch_time_seconds || 0) / 60)}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#050505]">
                            {interactions.toLocaleString()}
                            <span className="ml-1 text-[11px] text-[#65676B]">
                              ({p.likes_count}/{p.comments_count}/{p.shares_count})
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-[#0866FF]">{rate}%</td>
                          <td className="py-2.5 pl-2 text-right tabular-nums text-[#65676B]">{String(p.created_at).slice(0, 10)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 3: AUDIENCE ANALYTICS
          ============================================================ */}
      {section === 'audience' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: t(lang, 'followers'), val: Number(kpis.totalFollowers || 0).toLocaleString(), sub: `${Number(kpis.totalFollowing || 0).toLocaleString()} following` },
              { label: t(lang, 'newFollowers'), val: `+${Number(kpis.newFollowers || 0).toLocaleString()}`, sub: `Net growth (${range})`, accent: true },
              { label: t(lang, 'profileVisits'), val: Number(kpis.profileVisits || 0).toLocaleString(), sub: 'Direct profile & creator taps' },
              { label: 'Active Subscribers', val: Number(kpis.activeSubscribersCount || 0).toLocaleString(), sub: `${Number(kpis.giftsReceivedCount || 0)} virtual gifts received` },
            ].map((k) => (
              <div key={k.label} className="fb-card p-4">
                <div className="text-[13px] font-medium text-[#65676B]">{k.label}</div>
                <div className={`mt-1 text-[22px] font-bold tabular-nums ${k.accent ? 'text-[#0866FF]' : 'text-[#050505]'}`}>{k.val}</div>
                <div className="mt-1 text-[12px] text-[#65676B] tabular-nums">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <AreaMetricChart
              title="Audience Reach & Engagement Velocity"
              subtitle={`Active reach vs post interactions (${range})`}
              primaryLabel="Reach"
              secondaryLabel="Engagement"
              data={(dash?.chartSeries || []).map((r: any) => ({
                label: r.metric_date,
                value: r.reach,
                secondary: r.engagement,
              }))}
            />
            <BarComparisonChart
              title="Audience by Country"
              subtitle="Verified Freebook accounts across active markets"
              valuePrefix=""
              items={(dash?.demographics || []).map((d: any) => {
                const pct = Math.round((Number(d.user_count || 0) / totalDemographicsUsers) * 100);
                return {
                  label: d.country,
                  value: Number(d.user_count || 0),
                  meta: `${pct}% share`,
                };
              })}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="fb-card p-5 lg:col-span-7">
              <div className="mb-3 flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#0866FF]" />
                <h3 className="text-[16px] font-bold text-[#050505]">Top Cities & Regional Hubs</h3>
              </div>
              <div className="divide-y divide-[#E4E6EB] text-[13px]">
                {(dash?.audienceCities || []).map((c: any) => {
                  const pct = Math.round((Number(c.user_count || 0) / totalDemographicsUsers) * 100);
                  return (
                    <div key={c.location_label} className="flex items-center justify-between gap-4 py-2.5">
                      <span className="font-semibold text-[#050505]">{c.location_label}</span>
                      <div className="flex items-center gap-3 w-48 shrink-0">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F0F2F5]">
                          <div className="h-full rounded-full bg-[#0866FF]" style={{ width: `${Math.max(8, pct)}%` }} />
                        </div>
                        <span className="w-20 text-right tabular-nums text-[#65676B]">
                          {c.user_count} ({pct}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="fb-card p-5 lg:col-span-5">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0866FF]" />
                <h3 className="text-[16px] font-bold text-[#050505]">Supporter & Community Signals</h3>
              </div>
              <div className="divide-y divide-[#E4E6EB] text-[13px]">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#65676B]">Active Fan Subscribers</span>
                  <span className="font-bold tabular-nums text-[#050505]">{Number(kpis.activeSubscribersCount || 0).toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#65676B]">Stars Received</span>
                  <span className="font-bold tabular-nums text-[#0866FF]">{Number(kpis.giftsStarsReceived || 0).toLocaleString()} ★</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#65676B]">Virtual Gifts Delivered</span>
                  <span className="font-bold tabular-nums text-[#050505]">{Number(kpis.giftsReceivedCount || 0).toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#65676B]">Avg. Watch Time / View</span>
                  <span className="font-bold tabular-nums text-[#050505]">
                    {Number(kpis.videoViews || 0) > 0
                      ? `${((Number(kpis.watchTimeMinutes || 0) / Number(kpis.videoViews)) * 60).toFixed(0)}s`
                      : '0s'}
                  </span>
                </div>
              </div>
              {onNavigate && (
                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => onNavigate('subscriptions')} className="fb-btn-tint flex-1 px-3 py-2 text-[13px] whitespace-nowrap">
                    Manage Subscribers
                  </button>
                  <button type="button" onClick={() => onNavigate('gifts')} className="fb-btn-secondary flex-1 px-3 py-2 text-[13px] whitespace-nowrap">
                    Virtual Gifts
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 4: CREATOR STUDIO
          ============================================================ */}
      {section === 'studio' && (
        <div className="space-y-4">
          {/* Unified Create / Schedule Form */}
          <form onSubmit={handleStudioCreate} className="fb-card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] font-bold text-[#050505]">Create & Schedule Content</h3>
              <span className="text-[12px] text-[#65676B]">Publish to Feed, Creator Studio library, or Subscriber-Only tier</span>
            </div>
            <textarea
              rows={3}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Write post caption, video description, or exclusive subscriber update..."
              className="fb-input w-full px-3.5 py-2.5 text-[14px]"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-[13px]">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as any)}
                className="fb-input px-3 py-2 font-semibold"
              >
                <option value="video">Video</option>
                <option value="reel">Reel</option>
                <option value="story">Story</option>
                <option value="image">Image Post</option>
                <option value="text">Text Post</option>
              </select>
              {newType !== 'text' && (
                <>
                  <select
                    value={MEDIA_PRESETS.some((m) => m.url === newMediaUrl) ? newMediaUrl : ''}
                    onChange={(e) => {
                      if (e.target.value) setNewMediaUrl(e.target.value);
                    }}
                    className="fb-input px-3 py-2 text-[#050505]"
                  >
                    <option value="">Custom media URL...</option>
                    {MEDIA_PRESETS.map((m) => (
                      <option key={m.url} value={m.url}>
                        Preset: {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newMediaUrl}
                    onChange={(e) => setNewMediaUrl(e.target.value)}
                    placeholder="Media URL"
                    className="fb-input w-56 px-3 py-2"
                  />
                </>
              )}
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as any)}
                className="fb-input px-3 py-2 font-semibold"
              >
                <option value="published">Publish Now</option>
                <option value="draft">Save as Draft</option>
                <option value="scheduled">Schedule Post</option>
              </select>
              {newStatus === 'scheduled' && (
                <input
                  type="datetime-local"
                  value={schedDate}
                  onChange={(e) => setSchedDate(e.target.value)}
                  className="fb-input px-3 py-2 tabular-nums"
                />
              )}
              <label className="flex items-center gap-1.5 font-medium text-[#050505] cursor-pointer">
                <input type="checkbox" checked={isSubOnly} onChange={(e) => setIsSubOnly(e.target.checked)} className="accent-[#0866FF]" />
                <span>Subscriber-Only</span>
              </label>
              <button
                type="submit"
                className="fb-btn-primary ml-auto px-4 py-2 text-[14px] whitespace-nowrap shrink-0"
              >
                Save to Studio
              </button>
            </div>
          </form>

          {/* Studio Sub-Tabs */}
          <div className="fb-card overflow-hidden">
            <div className="flex items-center gap-1 overflow-x-auto border-b border-[#CED0D4] px-3 no-scrollbar">
              {[
                { id: 'published', label: `Published (${publishedPosts.length})` },
                { id: 'drafts', label: `Drafts & Scheduled (${draftOrScheduled.length})` },
                { id: 'calendar', label: 'Content Calendar' },
                { id: 'comments', label: `Comments (${studio?.comments?.length || 0})` },
                { id: 'inbox', label: `Unified Inbox (${studio?.messages?.length || 0})` },
                { id: 'media', label: `Media Library (${mediaPosts.length})` },
              ].map((tab) => {
                const active = studioTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStudioTab(tab.id as any)}
                    className={`relative px-3.5 py-3 text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'text-[#0866FF]' : 'text-[#65676B] hover:bg-[#F2F2F2] hover:text-[#050505]'
                    }`}
                  >
                    {tab.label}
                    {active && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t bg-[#0866FF]" />}
                  </button>
                );
              })}
            </div>

            <div className="p-5">
              {studioTab === 'published' && (
                publishedPosts.length === 0 ? (
                  <p className="py-6 text-center text-[14px] text-[#65676B]">No published content yet. Create your first post above.</p>
                ) : (
                  <div className="divide-y divide-[#E4E6EB]">
                    {publishedPosts.map((p: any) => (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-3 text-[13px]">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 font-semibold text-[#050505]">
                            {p.media_type === 'video' || p.media_type === 'reel' ? (
                              <Video className="h-4 w-4 text-[#0866FF] shrink-0" />
                            ) : p.media_type === 'image' ? (
                              <ImageIcon className="h-4 w-4 text-[#31A24C] shrink-0" />
                            ) : (
                              <FileText className="h-4 w-4 text-[#65676B] shrink-0" />
                            )}
                            <span className="truncate">{p.content}</span>
                          </div>
                          <div className="mt-1 text-[12px] text-[#65676B]">
                            <span className="capitalize">{p.media_type}</span> · {String(p.created_at).slice(0, 10)}
                            {p.page_name ? ` · ${p.page_name}` : ''}
                            {p.is_subscriber_only ? ' · Subscriber-Only' : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-5 font-semibold tabular-nums text-[#050505]">
                          <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5 text-[#65676B]" /> {Number(p.views_count || 0).toLocaleString()}</span>
                          <span>{Number(p.likes_count || 0).toLocaleString()} reactions</span>
                          <span>{Number(p.comments_count || 0).toLocaleString()} comments</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {studioTab === 'drafts' && (
                draftOrScheduled.length === 0 ? (
                  <p className="py-6 text-center text-[14px] text-[#65676B]">No drafts or scheduled posts queued.</p>
                ) : (
                  <div className="divide-y divide-[#E4E6EB]">
                    {draftOrScheduled.map((p: any) => (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[#050505]">{p.content}</div>
                          <div className="mt-1 flex items-center gap-2 text-[12px] text-[#65676B]">
                            <Clock className="h-3.5 w-3.5" />
                            <span className="capitalize font-semibold text-[#0866FF]">{p.status}</span>
                            {p.scheduled_for && <span>· Scheduled for {String(p.scheduled_for).slice(0, 16)}</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePublishScheduled(p.id)}
                          className="fb-btn-primary px-3.5 py-1.5 text-[13px] whitespace-nowrap shrink-0"
                        >
                          Publish Now
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}

              {studioTab === 'calendar' && (
                <div>
                  <div className="mb-3 flex items-center gap-2 text-[15px] font-bold text-[#050505]">
                    <Calendar className="h-4 w-4 text-[#0866FF]" />
                    <span>Publishing & Scheduled Calendar</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {posts.map((p: any) => (
                      <div key={p.id} className="rounded-lg border border-[#CED0D4] p-3.5 text-[13px]">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="tabular-nums text-[#65676B]">{String(p.scheduled_for || p.created_at).slice(0, 10)}</span>
                          <span className={`font-semibold capitalize ${p.status === 'published' ? 'text-[#31A24C]' : 'text-[#0866FF]'}`}>
                            {p.status}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-2 font-semibold text-[#050505]">{p.content}</p>
                        <div className="mt-2 text-[12px] text-[#65676B] capitalize">{p.media_type}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {studioTab === 'comments' && (
                (studio?.comments || []).length === 0 ? (
                  <p className="py-6 text-center text-[14px] text-[#65676B]">No comments on your posts yet.</p>
                ) : (
                  <div className="divide-y divide-[#E4E6EB]">
                    {(studio?.comments || []).map((c: any) => (
                      <div key={c.id} className="py-3 text-[13px]">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#050505]">{c.commenter_name}</span>
                          <span className="tabular-nums text-[12px] text-[#65676B]">{String(c.created_at).slice(0, 10)}</span>
                        </div>
                        <p className="mt-1 text-[#050505]">{c.body}</p>
                        <p className="mt-1 truncate text-[12px] text-[#65676B]">On: {c.post_excerpt}</p>
                      </div>
                    ))}
                  </div>
                )
              )}

              {studioTab === 'inbox' && (
                <div className="grid gap-5 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <h4 className="mb-2 flex items-center gap-2 text-[15px] font-bold text-[#050505]">
                      <MessageCircle className="h-4 w-4 text-[#0866FF]" />
                      <span>Unified Creator Inbox</span>
                    </h4>
                    <div className="divide-y divide-[#E4E6EB]">
                      {(studio?.messages || []).map((m: any) => (
                        <div key={m.id} className="py-3 text-[13px]">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#050505]">{m.sender_name} → {m.recipient_name}</span>
                            <span className="tabular-nums text-[12px] text-[#65676B]">{String(m.created_at).slice(0, 16)}</span>
                          </div>
                          <p className="mt-1 text-[#050505]">{m.body}</p>
                          <button
                            type="button"
                            onClick={() => setReplyTo(m.sender_id)}
                            className="mt-1.5 text-[13px] font-semibold text-[#0866FF] hover:underline"
                          >
                            Reply to {m.sender_name}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <form onSubmit={handleSendMessage} className="rounded-lg border border-[#CED0D4] bg-[#F0F2F5]/50 p-4 lg:col-span-5 h-fit">
                    <h4 className="mb-3 text-[15px] font-bold text-[#050505]">Send Direct Reply</h4>
                    <div className="space-y-3 text-[13px]">
                      <input
                        type="text"
                        required
                        value={replyTo}
                        onChange={(e) => setReplyTo(e.target.value)}
                        placeholder="Recipient User ID (click Reply on a thread)"
                        className="fb-input w-full px-3 py-2 tabular-nums"
                      />
                      <textarea
                        rows={3}
                        required
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write message..."
                        className="fb-input w-full px-3 py-2"
                      />
                      <button type="submit" className="fb-btn-primary flex items-center justify-center gap-1.5 w-full px-4 py-2 text-[14px]">
                        <Send className="h-4 w-4" />
                        <span>Send Message</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {studioTab === 'media' && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {mediaPosts.map((p: any) => (
                    <div key={p.id} className="overflow-hidden rounded-lg border border-[#CED0D4] bg-white">
                      <img src={p.media_url} alt={p.media_type} referrerPolicy="no-referrer" className="h-44 w-full object-cover bg-[#F0F2F5]" />
                      <div className="p-3 text-[13px]">
                        <div className="flex items-center justify-between font-semibold text-[#050505]">
                          <span className="capitalize">{p.media_type}</span>
                          <span className="flex items-center gap-1 text-[#31A24C]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Published
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[#65676B]">{p.content}</p>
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
