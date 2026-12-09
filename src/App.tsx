import React, { useEffect, useState } from 'react';
import {
  Home,
  Users,
  Tv,
  Store,
  LayoutGrid,
  MessageCircle,
  Bell,
  Search,
  BarChart3,
  Clapperboard,
  DollarSign,
  Wallet,
  Megaphone,
  Building2,
  LifeBuoy,
  LogOut,
  Globe,
  Bookmark,
  History,
  Calendar,
  Flag,
  ChevronDown,
  Menu as MenuIcon,
  X,
  User as UserIcon,
  Plus,
  PenSquare,
  Sparkles,
  Activity,
  TrendingUp,
  Star,
  Settings,
  Compass,
} from 'lucide-react';
import { apiFetch, setAuthToken, setUnauthorizedHandler } from './lib/api';
import { Lang, t } from './lib/i18n';
import {
  DEFAULT_ADMIN_PREFIX,
  getUserTabPath,
  parseAppRoute,
} from './lib/routes';
import { AuthGate } from './components/AuthGate';
import { AdminPortal } from './components/AdminPortal';
import {
  Avatar,
  FbHeaderIconButton,
  FbSidebarItem,
  FreebookLogo,
  VerifiedBadge,
  formatRelativeTime,
} from './components/FbShared';
import { FeedView } from './components/FeedView';
import { ProfileView } from './components/ProfileView';
import { FriendsView } from './components/FriendsView';
import { WatchView } from './components/WatchView';
import { MessengerView } from './components/MessengerView';
import { GroupsView } from './components/GroupsView';
import { MarketplaceView } from './components/MarketplaceView';
import { PagesView } from './components/PagesView';
import { EventsView } from './components/EventsView';
import { NotificationsView, getNotificationBadge } from './components/NotificationsView';
import { SearchResultsView } from './components/SearchResultsView';
import { SavedAndActivityView } from './components/SavedAndActivityView';
import { CreatorDashboardView } from './components/CreatorDashboardView';
import { MonetizationView } from './components/MonetizationView';
import { EarningsPayoutsView } from './components/EarningsPayoutsView';
import { AdsBusinessView } from './components/AdsBusinessView';
import { SupportView } from './components/SupportView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [urlSearch, setUrlSearch] = useState<string>(() => window.location.search || '');
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [me, setMe] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const [composerSignal, setComposerSignal] = useState(0);

  // Global Header Popovers & Search
  const [openMenu, setOpenMenu] = useState<'none' | 'apps' | 'notifications' | 'account' | 'mobile_drawer'>('none');
  const [menuSearch, setMenuSearch] = useState('');
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);

  function navigatePath(nextFullPath: string, replace = false) {
    const [p, s] = nextFullPath.split('?');
    const targetPath = p || '/';
    const targetSearch = s ? `?${s}` : '';
    const fullUrl = `${targetPath}${targetSearch}`;
    if (window.location.pathname + window.location.search !== fullUrl) {
      if (replace) {
        window.history.replaceState(null, '', fullUrl);
      } else {
        window.history.pushState(null, '', fullUrl);
      }
    }
    setPathname(targetPath);
    setUrlSearch(targetSearch);
    setOpenMenu('none');
    setSearchOpen(false);
    setMobileSearchExpanded(false);
  }

  useEffect(() => {
    function onPopState() {
      setPathname(window.location.pathname || '/');
      setUrlSearch(window.location.search || '');
      setOpenMenu('none');
      setSearchOpen(false);
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  async function loadBootstrap() {
    try {
      const b = await apiFetch('/api/auth/bootstrap-status');
      setBootstrap(b);
    } catch {
      setBootstrap({ siteName: 'Freebook', demoUsers: [], paymentMode: 'test_sandbox' });
    }
  }

  async function loadMe() {
    try {
      const res = await apiFetch('/api/auth/me');
      setMe(res);
      if (res.user?.language === 'bn' || res.user?.language === 'en') {
        setLang(res.user.language);
      }
    } catch {
      setMe(null);
    } finally {
      setAuthChecked(true);
    }
  }

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setMe(null);
      setOpenMenu('none');
      setSearchOpen(false);
    });
    loadBootstrap();
    loadMe();
    return () => setUnauthorizedHandler(null);
  }, []);

  const parsedRoute = parseAppRoute(pathname, DEFAULT_ADMIN_PREFIX);

  // Route Guards for Public & Protected User Routes
  useEffect(() => {
    if (pathname.toLowerCase() === '/index.html') {
      navigatePath(`/${urlSearch}`, true);
      return;
    }
    if (!authChecked) return;
    if (parsedRoute.area !== 'user') return;

    if (!me?.user && parsedRoute.kind === 'app') {
      const intended = `${pathname}${urlSearch}`;
      navigatePath(`/login?next=${encodeURIComponent(intended)}`, true);
    } else if (me?.user && (parsedRoute.kind === 'login' || parsedRoute.kind === 'signup')) {
      const params = new URLSearchParams(urlSearch);
      const nextParam = params.get('next');
      if (nextParam && nextParam.startsWith('/') && !nextParam.toLowerCase().startsWith(DEFAULT_ADMIN_PREFIX.toLowerCase())) {
        navigatePath(nextParam, true);
      } else {
        navigatePath('/feed', true);
      }
    }
  }, [authChecked, me?.user?.id, parsedRoute.area, parsedRoute.area === 'user' ? parsedRoute.kind : '', pathname, urlSearch]);

  useEffect(() => {
    if (!searchQuery.trim() || !me?.user) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`)
        .then((res) => setSearchResults(res))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, me?.user?.id]);

  async function handleAuthenticated() {
    await loadBootstrap();
    await loadMe();
    const params = new URLSearchParams(window.location.search);
    const nextParam = params.get('next');
    if (nextParam && nextParam.startsWith('/') && !nextParam.startsWith(DEFAULT_ADMIN_PREFIX)) {
      navigatePath(nextParam, true);
    } else {
      navigatePath('/feed', true);
    }
  }

  async function handleSwitchLang(next: Lang) {
    setLang(next);
    if (me?.user) {
      await apiFetch('/api/auth/language', {
        method: 'POST',
        body: JSON.stringify({ language: next }),
      }).catch(() => {});
    }
  }

  async function handleToggleProQuick() {
    await apiFetch('/api/professional/toggle', {
      method: 'POST',
      body: JSON.stringify({ active: !me?.professionalProfile?.is_active }),
    });
    await loadMe();
  }

  async function handleOpenNotifications() {
    const next = openMenu === 'notifications' ? 'none' : 'notifications';
    setOpenMenu(next);
    if (next === 'notifications') {
      const res = await apiFetch('/api/notifications');
      setNotifications(res.notifications || []);
    }
  }

  async function handleMarkAllNotificationsRead() {
    await apiFetch('/api/notifications/read', { method: 'POST' }).catch(() => {});
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: 1 })));
    loadMe();
  }

  async function handleClickNotificationItem(n: any) {
    if (!n.is_read) {
      await apiFetch(`/api/notifications/${n.id}/read`, {
        method: 'PATCH',
        body: JSON.stringify({ isRead: true }),
      }).catch(() => {});
      setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, is_read: 1 } : item)));
      loadMe();
    }
    setOpenMenu('none');
    if (n.target_type === 'user' && n.target_id) {
      handleOpenProfile(n.target_id);
    } else if (n.target_type === 'event') {
      handleNavigate('events');
    } else if (n.target_type === 'marketplace') {
      handleNavigate('marketplace');
    } else if (n.target_type === 'page') {
      handleNavigate('pages');
    } else if (n.target_type === 'monetization') {
      handleNavigate('monetization');
    } else {
      handleNavigate('feed');
    }
  }

  function handleSubmitGlobalSearch(e?: React.FormEvent) {
    e?.preventDefault();
    if (!searchQuery.trim()) return;
    navigatePath('/search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNavigate(tab: string) {
    navigatePath(getUserTabPath(tab));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenProfile(userIdOrUsername: string) {
    navigatePath(getUserTabPath('profile', userIdOrUsername));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenMessenger(peerId?: string) {
    navigatePath(getUserTabPath('messenger', peerId));
  }

  function handleTriggerCreatePost() {
    navigatePath('/feed');
    setComposerSignal((s) => s + 1);
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setMe(null);
    setOpenMenu('none');
    navigatePath('/login', true);
  }

  // Dedicated, Isolated Admin Portal Area (/control and /control/*)
  if (parsedRoute.area === 'admin') {
    if (!authChecked) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F0F2F5] text-[15px] font-medium text-[#65676B]">
          Loading Freebook...
        </div>
      );
    }
    return (
      <AdminPortal
        adminTab={parsedRoute.adminTab}
        publicUser={me?.user || null}
        onNavigatePath={navigatePath}
      />
    );
  }

  if (!bootstrap || !authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F0F2F5] text-[15px] font-medium text-[#65676B]">
        Loading Freebook...
      </div>
    );
  }

  // Logged-out Public User Pages (/, /login, /signup, or 404)
  if (!me?.user) {
    if (parsedRoute.kind === 'not_found') {
      return (
        <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center px-4">
          <div className="fb-card max-w-[440px] w-full p-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E7F3FF] text-[#0866FF]">
              <Compass className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-[22px] font-bold text-[#050505]">This page isn&apos;t available</h1>
              <p className="mt-1.5 text-[14px] text-[#65676B]">
                The link may be broken or the page may have been removed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigatePath('/')}
              className="fb-btn-primary w-full py-2.5 text-[15px]"
            >
              Go to Freebook Home
            </button>
          </div>
        </div>
      );
    }

    const authMode: 'home' | 'login' | 'signup' =
      parsedRoute.kind === 'signup' ? 'signup' : parsedRoute.kind === 'login' ? 'login' : 'home';

    return (
      <AuthGate
        bootstrap={bootstrap}
        initialMode={authMode}
        onModeChange={(next) => navigatePath(next === 'home' ? '/' : `/${next}`)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  // Authenticated Public User Experience
  const user = me.user;
  const activeTab =
    parsedRoute.kind === 'home'
      ? 'feed'
      : parsedRoute.kind === 'not_found'
      ? 'not_found'
      : parsedRoute.tab || 'feed';
  const viewingProfileId = parsedRoute.profileId || null;
  const messengerPeerId = parsedRoute.peerId || null;

  const unreadNotifs = Number(me.unreadNotifications || 0);
  const unreadMsgs = Number(me.unreadMessages || 0);
  const isBusinessWorkspace = [
    'pro',
    'studio',
    'content_perf',
    'audience',
    'monetization',
    'earnings',
    'subscriptions',
    'gifts',
    'ads',
    'business',
    'support',
  ].includes(activeTab);

  const centerNavTabs = [
    { id: 'feed', label: t(lang, 'navFeed'), icon: Home },
    { id: 'friends', label: t(lang, 'navFriends'), icon: Users },
    { id: 'watch', label: t(lang, 'navWatch'), icon: Tv },
    { id: 'marketplace', label: t(lang, 'navMarketplace'), icon: Store },
    { id: 'groups', label: t(lang, 'navGroups'), icon: LayoutGrid },
  ];

  const businessNavItems = [
    { id: 'pro', label: t(lang, 'navProDashboard'), icon: BarChart3 },
    { id: 'studio', label: t(lang, 'navStudio'), icon: Clapperboard },
    { id: 'content_perf', label: 'Content Performance', icon: TrendingUp },
    { id: 'audience', label: 'Audience Analytics', icon: Users },
    { id: 'monetization', label: t(lang, 'navMonetization'), icon: DollarSign },
    { id: 'earnings', label: 'Earnings Overview', icon: Wallet },
    { id: 'subscriptions', label: 'Subscriptions', icon: Sparkles },
    { id: 'gifts', label: 'Virtual Gifts', icon: Star },
    { id: 'ads', label: 'Ad Performance', icon: Megaphone },
    { id: 'business', label: t(lang, 'navBusiness'), icon: Building2 },
    { id: 'support', label: t(lang, 'navSupport'), icon: LifeBuoy },
  ];

  const appMenuGroups = [
    {
      heading: 'Social',
      items: [
        { id: 'friends', label: t(lang, 'navFriends'), desc: 'Search for friends or people you may know.', icon: Users, color: '#0866FF' },
        { id: 'groups', label: t(lang, 'navGroups'), desc: 'Connect with people who share your interests.', icon: Users, color: '#1877F2' },
        { id: 'watch', label: t(lang, 'navWatch'), desc: 'A video destination personalized to your interests.', icon: Tv, color: '#2ABBA7' },
        { id: 'marketplace', label: t(lang, 'navMarketplace'), desc: 'Buy, sell, and browse local listings.', icon: Store, color: '#0866FF' },
        { id: 'events', label: t(lang, 'navEvents'), desc: 'Organize or find events and workshops nearby.', icon: Calendar, color: '#F3425F' },
        { id: 'pages', label: t(lang, 'navPages'), desc: 'Discover and connect with verified Pages.', icon: Flag, color: '#F5533D' },
        { id: 'saved', label: t(lang, 'navSaved'), desc: 'Find posts, videos, and items you saved.', icon: Bookmark, color: '#B43EC9' },
        { id: 'memories', label: t(lang, 'navMemories'), desc: 'Browse your past photos and updates.', icon: History, color: '#1B74E4' },
        { id: 'activity', label: 'Recent activity', desc: 'Review your posts, comments, and reactions.', icon: Activity, color: '#0866FF' },
      ],
    },
    {
      heading: 'Professional & Account',
      items: [
        { id: 'pro', label: t(lang, 'navProDashboard'), desc: 'Audience insights, reach, and growth metrics.', icon: BarChart3, color: '#0866FF' },
        { id: 'studio', label: t(lang, 'navStudio'), desc: 'Schedule posts, manage drafts, and reels.', icon: Clapperboard, color: '#0866FF' },
        { id: 'content_perf', label: 'Content Performance', desc: 'Compare views, watch time, and engagement.', icon: TrendingUp, color: '#0866FF' },
        { id: 'audience', label: 'Audience Analytics', desc: 'Follower growth, cities, and demographics.', icon: Users, color: '#1877F2' },
        { id: 'monetization', label: t(lang, 'navMonetization'), desc: 'Video Ads, Subscriptions, and Stars Gifts.', icon: DollarSign, color: '#31A24C' },
        { id: 'earnings', label: 'Earnings Overview', desc: 'Track payouts, ledger, and bank accounts.', icon: Wallet, color: '#0866FF' },
        { id: 'subscriptions', label: 'Subscription Management', desc: 'Manage fan tiers and active supporters.', icon: Sparkles, color: '#B43EC9' },
        { id: 'gifts', label: 'Virtual Gifts', desc: 'Star wallet, gift catalog, and gift ledger.', icon: Star, color: '#F7B125' },
        { id: 'ads', label: 'Ad Performance', desc: 'Launch and monitor sponsored campaigns.', icon: Megaphone, color: '#1877F2' },
        { id: 'business', label: t(lang, 'navBusiness'), desc: 'Pages, billing, and verified business assets.', icon: Building2, color: '#4B4F56' },
        { id: 'settings', label: 'Settings', desc: 'Manage profile info, language, and account preferences.', icon: Settings, color: '#65676B' },
        { id: 'support', label: t(lang, 'navSupport'), desc: 'Help center, tickets, and policy support.', icon: LifeBuoy, color: '#65676B' },
      ],
    },
  ];

  const displayedNotifications =
    notifFilter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;

  return (
    <div className="min-h-screen bg-[#F0F2F5] text-[#050505]">
      {/* Click-outside dismissal layer */}
      {(openMenu !== 'none' || searchOpen) && openMenu !== 'mobile_drawer' && (
        <div
          className="fixed inset-0 z-30"
          onClick={() => {
            setOpenMenu('none');
            setSearchOpen(false);
          }}
          aria-hidden="true"
        />
      )}

      {/* FIXED 56px FACEBOOK TOP HEADER (Consistent across all public user pages) */}
      <header className="fixed top-0 inset-x-0 z-40 h-14 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.1)] px-3 md:px-4">
        {/* DESKTOP & TABLET HEADER (>= 768px) */}
        <div className="hidden md:flex h-full w-full items-center justify-between gap-2">
          {/* Left Zone: Logo + Search Freebook */}
          <div className="relative flex items-center gap-2 w-[260px] lg:w-[300px] shrink-0">
            <button
              type="button"
              onClick={() => navigatePath('/')}
              className="shrink-0 rounded-full focus:outline-none"
              aria-label="Freebook Home"
            >
              <FreebookLogo size={40} />
            </button>

            <div className="relative flex-1 max-w-[240px]">
              <form
                onSubmit={handleSubmitGlobalSearch}
                className="flex h-10 items-center rounded-full bg-[#F0F2F5] px-3 w-full"
              >
                <Search className="h-4 w-4 text-[#65676B] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search Freebook"
                  className="ml-2 w-full bg-transparent text-[15px] text-[#050505] placeholder-[#65676B] outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults(null);
                    }}
                    className="text-[#65676B] hover:text-[#050505]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </form>

              {searchOpen && searchResults && (
                <div className="fb-popover absolute left-0 top-12 z-50 w-80 p-2">
                  <div className="flex items-center justify-between px-2 py-1 text-[12px] font-semibold text-[#65676B]">
                    <span>Quick Results</span>
                    <button type="button" onClick={() => setSearchOpen(false)} className="hover:underline">
                      Close
                    </button>
                  </div>
                  {searchResults.users?.length === 0 &&
                  searchResults.groups?.length === 0 &&
                  searchResults.pages?.length === 0 &&
                  searchResults.events?.length === 0 &&
                  searchResults.marketplace?.length === 0 &&
                  searchResults.posts?.length === 0 ? (
                    <div className="px-3 py-4 text-center text-[14px] text-[#65676B]">No matches found.</div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto space-y-1 fb-scrollbar">
                      {searchResults.users?.slice(0, 4).map((u: any) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => handleOpenProfile(u.username || u.id)}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-[#F2F2F2]"
                        >
                          <Avatar src={u.avatar_url} name={u.full_name} size={36} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 text-[14px] font-semibold text-[#050505] truncate">
                              <span>{u.full_name}</span>
                              {Boolean(u.is_verified) && <VerifiedBadge size={13} />}
                            </div>
                            <div className="text-[12px] text-[#65676B] truncate">{u.city || `@${u.username}`}</div>
                          </div>
                        </button>
                      ))}
                      {searchResults.marketplace?.slice(0, 2).map((m: any) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleNavigate('marketplace')}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-[#F2F2F2]"
                        >
                          <img
                            src={m.image_url}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-lg object-cover shrink-0 bg-[#F0F2F5]"
                          />
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[#050505] truncate">{m.title}</div>
                            <div className="text-[12px] text-[#0866FF] font-semibold tabular-nums">
                              ${Number(m.price_usd).toLocaleString()} · Marketplace
                            </div>
                          </div>
                        </button>
                      ))}
                      {searchResults.groups?.slice(0, 2).map((g: any) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => handleNavigate('groups')}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-[#F2F2F2]"
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E7F3FF] text-[#0866FF] font-bold text-xs shrink-0">
                            GRP
                          </span>
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[#050505] truncate">{g.name}</div>
                            <div className="text-[12px] text-[#65676B]">{g.members_count} members</div>
                          </div>
                        </button>
                      ))}
                      {searchResults.pages?.slice(0, 2).map((p: any) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleNavigate('pages')}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-[#F2F2F2]"
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F0F2F5] text-[#050505] shrink-0">
                            <Flag className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[#050505] truncate">{p.name}</div>
                            <div className="text-[12px] text-[#65676B]">{p.category}</div>
                          </div>
                        </button>
                      ))}
                      {searchResults.events?.slice(0, 2).map((ev: any) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => handleNavigate('events')}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-[#F2F2F2]"
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F0F2F5] text-[#D92D20] shrink-0">
                            <Calendar className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[#050505] truncate">{ev.title}</div>
                            <div className="text-[12px] text-[#65676B] truncate">{ev.location}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSubmitGlobalSearch()}
                    className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#E7F3FF] py-2 text-[13px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span className="truncate">See all results for “{searchQuery}”</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Center Zone: 5 Equal-Width Facebook Nav Tabs */}
          <nav className="flex items-center justify-center h-14 flex-1 max-w-[590px]">
            {centerNavTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNavigate(tab.id)}
                  title={tab.label}
                  aria-label={tab.label}
                  className={`relative flex h-14 flex-1 max-w-[116px] items-center justify-center transition-colors ${
                    active ? 'text-[#0866FF]' : 'text-[#65676B]'
                  }`}
                >
                  <span
                    className={`flex h-12 w-full mx-1 items-center justify-center rounded-lg ${
                      active ? '' : 'hover:bg-[#F2F2F2]'
                    }`}
                  >
                    <Icon className="h-[25px] w-[25px]" strokeWidth={active ? 2.3 : 1.85} />
                  </span>
                  {active && <span className="absolute inset-x-1 bottom-0 h-[3px] rounded-t-sm bg-[#0866FF]" />}
                </button>
              );
            })}
          </nav>

          {/* Right Zone: Menu + Messenger + Notifications + Profile Avatar */}
          <div className="relative flex items-center justify-end gap-2 w-[260px] lg:w-[300px] shrink-0">
            <FbHeaderIconButton
              active={openMenu === 'apps'}
              label="Menu"
              onClick={() => setOpenMenu(openMenu === 'apps' ? 'none' : 'apps')}
            >
              <LayoutGrid className="h-5 w-5" />
            </FbHeaderIconButton>

            <FbHeaderIconButton
              active={activeTab === 'messenger'}
              badge={unreadMsgs}
              label="Messenger"
              onClick={() => handleOpenMessenger()}
            >
              <MessageCircle className="h-5 w-5" />
            </FbHeaderIconButton>

            <FbHeaderIconButton
              active={openMenu === 'notifications'}
              badge={unreadNotifs}
              label="Notifications"
              onClick={handleOpenNotifications}
            >
              <Bell className="h-5 w-5" />
            </FbHeaderIconButton>

            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'account' ? 'none' : 'account')}
              aria-label="Account"
              className="relative rounded-full focus:outline-none"
            >
              <Avatar src={user.avatar_url} name={user.full_name} size={40} />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#E4E6EB] ring-2 ring-white">
                <ChevronDown className="h-3 w-3 text-[#050505]" />
              </span>
            </button>
          </div>
        </div>

        {/* MOBILE TOP BAR (< 768px) */}
        <div className="flex md:hidden h-full w-full items-center justify-between gap-2">
          {!mobileSearchExpanded ? (
            <>
              <button
                type="button"
                onClick={() => navigatePath('/')}
                className="text-[26px] font-extrabold tracking-tight text-[#0866FF] leading-none"
              >
                freebook
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerCreatePost}
                  aria-label="Create post"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]"
                >
                  <Plus className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSearchExpanded(true)}
                  aria-label="Search Freebook"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]"
                >
                  <Search className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenMessenger()}
                  aria-label="Messenger"
                  className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]"
                >
                  <MessageCircle className="h-5 w-5" />
                  {unreadMsgs > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E41E3F] px-1 text-[10px] font-bold text-white">
                      {unreadMsgs}
                    </span>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="relative flex w-full items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileSearchExpanded(false);
                  setSearchOpen(false);
                }}
                className="rounded-full p-1.5 text-[#65676B]"
              >
                <X className="h-5 w-5" />
              </button>
              <form
                onSubmit={handleSubmitGlobalSearch}
                className="flex flex-1 h-9 items-center rounded-full bg-[#F0F2F5] px-3"
              >
                <Search className="h-4 w-4 text-[#65676B] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search Freebook"
                  className="ml-2 w-full bg-transparent text-[15px] text-[#050505] outline-none"
                />
              </form>
              {searchOpen && searchResults && (
                <div className="fb-popover fixed left-2 right-2 top-14 z-50 p-2 space-y-1">
                  {searchResults.users?.slice(0, 4).map((u: any) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleOpenProfile(u.username || u.id)}
                      className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-[#F2F2F2]"
                    >
                      <Avatar src={u.avatar_url} name={u.full_name} size={34} />
                      <span className="text-[14px] font-semibold text-[#050505]">{u.full_name}</span>
                    </button>
                  ))}
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => handleSubmitGlobalSearch()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#E7F3FF] py-2 text-[13px] font-semibold text-[#0866FF]"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>See all results for “{searchQuery}”</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 9-Dot Facebook Menu Popover */}
        {openMenu === 'apps' && (
          <div className="fb-popover fixed right-2 sm:right-4 top-14 z-50 w-[calc(100vw-16px)] max-w-[620px] max-h-[82vh] overflow-y-auto bg-[#F7F8FA] p-4 fb-scrollbar">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[24px] font-bold text-[#050505]">Menu</h2>
              <button type="button" onClick={() => setOpenMenu('none')} className="rounded-full p-1.5 hover:bg-[#E4E6EB]">
                <X className="h-5 w-5 text-[#65676B]" />
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-12">
              <div className="md:col-span-8 fb-card rounded-lg p-3 space-y-3">
                <div className="flex h-9 items-center rounded-full bg-[#F0F2F5] px-3">
                  <Search className="h-4 w-4 text-[#65676B]" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Search menu"
                    className="ml-2 w-full bg-transparent text-[14px] text-[#050505] placeholder-[#65676B] outline-none"
                  />
                </div>
                {appMenuGroups.map((grp) => {
                  const filtered = grp.items.filter(
                    (i) => !menuSearch.trim() || i.label.toLowerCase().includes(menuSearch.toLowerCase())
                  );
                  if (filtered.length === 0) return null;
                  return (
                    <div key={grp.heading} className="pt-1">
                      <h3 className="px-2 pb-1.5 text-[16px] font-bold text-[#050505]">{grp.heading}</h3>
                      <div className="space-y-0.5">
                        {filtered.map((item) => {
                          const Icon = item.icon;
                          const isCurrent = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleNavigate(item.id)}
                              className={`flex w-full items-start gap-3 rounded-lg p-2 text-left transition-colors ${
                                isCurrent ? 'bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
                              }`}
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F0F2F5]">
                                <Icon className="h-5 w-5" style={{ color: item.color }} />
                              </span>
                              <div className="min-w-0">
                                <div className="text-[14px] font-semibold text-[#050505]">{item.label}</div>
                                <div className="text-[12px] text-[#65676B] leading-snug">{item.desc}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="md:col-span-4 fb-card rounded-lg p-3 h-fit">
                <h3 className="px-2 pb-2 text-[17px] font-bold text-[#050505]">Create</h3>
                <div className="space-y-0.5">
                  {[
                    { label: 'Post', icon: PenSquare, action: handleTriggerCreatePost },
                    { label: 'Story', icon: Sparkles, action: () => handleNavigate('feed') },
                    { label: 'Group', icon: Users, action: () => handleNavigate('groups') },
                    { label: 'Ad', icon: Megaphone, action: () => handleNavigate('ads') },
                    { label: 'Studio Post', icon: Clapperboard, action: () => handleNavigate('studio') },
                  ].map((c) => {
                    const Icon = c.icon;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={c.action}
                        className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-[#F2F2F2]"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
                          <Icon className="h-[18px] w-[18px]" />
                        </span>
                        <span className="text-[15px] font-semibold text-[#050505]">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Notifications Popover */}
        {openMenu === 'notifications' && (
          <div className="fb-popover fixed right-2 sm:right-4 top-14 z-50 w-[calc(100vw-16px)] max-w-[380px] max-h-[82vh] overflow-y-auto p-3 fb-scrollbar">
            <div className="flex items-center justify-between px-2 pb-2">
              <h2 className="text-[24px] font-bold text-[#050505]">Notifications</h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleNavigate('notifications')}
                  className="rounded-md px-2.5 py-1 text-[13px] font-semibold text-[#0866FF] hover:bg-[#E7F3FF]"
                >
                  See all
                </button>
                <button type="button" onClick={() => setOpenMenu('none')} className="rounded-full p-1 hover:bg-[#F2F2F2]">
                  <X className="h-5 w-5 text-[#65676B]" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <div className="flex items-center gap-1.5">
                {(['all', 'unread'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setNotifFilter(tab)}
                    className={`rounded-full px-3 py-1.5 text-[14px] font-semibold capitalize ${
                      notifFilter === tab ? 'bg-[#E7F3FF] text-[#0866FF]' : 'text-[#050505] hover:bg-[#F2F2F2]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              {displayedNotifications.some((n) => !n.is_read) && (
                <button
                  type="button"
                  onClick={handleMarkAllNotificationsRead}
                  className="text-[12px] font-semibold text-[#0866FF] hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>
            {displayedNotifications.length === 0 ? (
              <div className="py-8 text-center text-[14px] text-[#65676B]">You are all caught up!</div>
            ) : (
              <div className="space-y-2">
                {(['new', 'earlier'] as const).map((section) => {
                  const items =
                    section === 'new'
                      ? displayedNotifications.filter((n) => !n.is_read)
                      : displayedNotifications.filter((n) => Boolean(n.is_read));
                  if (items.length === 0) return null;
                  return (
                    <div key={section} className="space-y-0.5">
                      <div className="px-2 pt-1 text-[15px] font-semibold text-[#050505] capitalize">
                        {section}
                      </div>
                      {items.slice(0, 8).map((n) => {
                        const badge = getNotificationBadge(n.type);
                        const BadgeIcon = badge.icon;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleClickNotificationItem(n)}
                            className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-[#F2F2F2]"
                          >
                            <div className="relative shrink-0">
                              <Avatar src={n.actor_avatar} name={n.actor_name || 'F'} size={50} />
                              <span
                                className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full text-white ring-2 ring-white"
                                style={{ backgroundColor: badge.bg }}
                              >
                                <BadgeIcon className="h-3 w-3" />
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] text-[#050505] leading-snug line-clamp-2">{n.title}</p>
                              <span className={`text-[12px] font-semibold ${!n.is_read ? 'text-[#0866FF]' : 'text-[#65676B]'}`}>
                                {formatRelativeTime(n.created_at)}
                              </span>
                            </div>
                            {!n.is_read && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#0866FF]" />}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => handleNavigate('notifications')}
              className="mt-2 w-full rounded-md bg-[#E4E6EB] py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
            >
              See all notifications
            </button>
          </div>
        )}

        {/* Account Dropdown (Zero Admin UI for Public Users) */}
        {openMenu === 'account' && (
          <div className="fb-popover fixed right-2 sm:right-4 top-14 z-50 w-[calc(100vw-16px)] max-w-[360px] p-3 space-y-1.5">
            <div className="rounded-lg p-2 shadow-[0_2px_10px_rgba(0,0,0,0.08)] border border-[#E4E6EB]">
              <button
                type="button"
                onClick={() => handleOpenProfile(user.username || user.id)}
                className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-[#F2F2F2]"
              >
                <Avatar src={user.avatar_url} name={user.full_name} size={40} />
                <div className="min-w-0">
                  <div className="truncate text-[16px] font-semibold text-[#050505]">{user.full_name}</div>
                  <div className="text-[13px] text-[#65676B]">See your profile</div>
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('pro')}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F2F2F2]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
                <BarChart3 className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-[#050505]">{t(lang, 'navProDashboard')}</div>
                <div className="text-[12px] text-[#65676B]">
                  {me.professionalProfile?.is_active ? t(lang, 'proModeOn') : 'View insights & creator tools'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleToggleProQuick}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-left hover:bg-[#F2F2F2]"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
                  <UserIcon className="h-5 w-5" />
                </span>
                <span className="text-[15px] font-semibold text-[#050505]">
                  {me.professionalProfile?.is_active ? 'Turn off Professional Mode' : 'Turn on Professional Mode'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('settings')}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F2F2F2]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
                <Settings className="h-5 w-5" />
              </span>
              <span className="text-[15px] font-semibold text-[#050505]">Settings & privacy</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('activity')}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F2F2F2]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
                <Activity className="h-5 w-5" />
              </span>
              <span className="text-[15px] font-semibold text-[#050505]">Activity log</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('support')}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F2F2F2]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
                <LifeBuoy className="h-5 w-5" />
              </span>
              <span className="text-[15px] font-semibold text-[#050505]">Help & Support</span>
            </button>

            <div className="flex items-center justify-between rounded-lg px-2 py-2">
              <span className="flex items-center gap-3 text-[15px] font-semibold text-[#050505]">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB]">
                  <Globe className="h-5 w-5" />
                </span>
                <span>Language</span>
              </span>
              <div className="flex rounded-md bg-[#F0F2F5] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSwitchLang('en')}
                  className={`rounded px-2.5 py-1 ${lang === 'en' ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B]'}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchLang('bn')}
                  className={`rounded px-2.5 py-1 ${lang === 'bn' ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B]'}`}
                >
                  বাংলা
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F2F2F2]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
                <LogOut className="h-5 w-5" />
              </span>
              <span className="text-[15px] font-semibold text-[#050505]">{t(lang, 'signOut')}</span>
            </button>
          </div>
        )}
      </header>

      {/* MAIN CONTENT SHELL (below fixed 56px header) */}
      <main className="pt-14 min-h-screen">
        {activeTab === 'not_found' && (
          <div className="mx-auto max-w-[520px] px-4 py-16">
            <div className="fb-card p-8 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E7F3FF] text-[#0866FF]">
                <Compass className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-[22px] font-bold text-[#050505]">This page isn&apos;t available</h1>
                <p className="mt-1.5 text-[14px] text-[#65676B]">
                  The link may be broken or the page may have been removed. Check that the URL is correct.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigatePath('/feed')}
                className="fb-btn-primary px-6 py-2.5 text-[15px]"
              >
                Go to News Feed
              </button>
            </div>
          </div>
        )}

        {activeTab === 'feed' && (
          <FeedView
            lang={lang}
            currentUser={user}
            onNavigate={handleNavigate}
            onOpenProfile={handleOpenProfile}
            onOpenMessenger={handleOpenMessenger}
            onRefreshUser={loadMe}
            externalComposerSignal={composerSignal}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profileId={viewingProfileId || user.username || user.id}
            currentUser={user}
            onOpenProfile={handleOpenProfile}
            onOpenMessenger={handleOpenMessenger}
            onNavigate={handleNavigate}
            onRefreshUser={loadMe}
          />
        )}

        {activeTab === 'friends' && (
          <FriendsView onOpenProfile={handleOpenProfile} onOpenMessenger={handleOpenMessenger} />
        )}

        {activeTab === 'messenger' && (
          <MessengerView
            currentUser={user}
            initialPeerId={messengerPeerId}
            onOpenProfile={handleOpenProfile}
            onRefreshUser={loadMe}
          />
        )}

        {activeTab === 'watch' && (
          <WatchView
            currentUser={user}
            onOpenProfile={handleOpenProfile}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'groups' && (
          <GroupsView
            currentUser={user}
            onOpenProfile={handleOpenProfile}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'marketplace' && (
          <MarketplaceView
            currentUser={user}
            onOpenProfile={handleOpenProfile}
            onOpenMessenger={handleOpenMessenger}
            onNavigate={handleNavigate}
            onRefreshUser={loadMe}
          />
        )}

        {activeTab === 'pages' && (
          <PagesView
            currentUser={user}
            onOpenProfile={handleOpenProfile}
            onOpenMessenger={handleOpenMessenger}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'events' && (
          <EventsView
            currentUser={user}
            onOpenProfile={handleOpenProfile}
          />
        )}

        {activeTab === 'notifications' && (
          <NotificationsView
            onOpenProfile={handleOpenProfile}
            onNavigate={handleNavigate}
            onRefreshUser={loadMe}
          />
        )}

        {activeTab === 'search' && (
          <SearchResultsView
            query={searchQuery}
            currentUser={user}
            onQueryChange={setSearchQuery}
            onOpenProfile={handleOpenProfile}
            onOpenMessenger={handleOpenMessenger}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            currentUser={user}
            professionalProfile={me.professionalProfile}
            lang={lang}
            onSwitchLang={handleSwitchLang}
            onTogglePro={handleToggleProQuick}
            onRefreshUser={loadMe}
            onNavigate={handleNavigate}
            onOpenProfile={handleOpenProfile}
          />
        )}

        {(['saved', 'memories', 'activity'] as const).includes(activeTab as any) && (
          <SavedAndActivityView
            mode={activeTab as any}
            currentUser={user}
            onOpenProfile={handleOpenProfile}
            onNavigate={handleNavigate}
          />
        )}

        {isBusinessWorkspace && (
          <div className="flex flex-col lg:flex-row min-h-[calc(100vh-56px)]">
            <aside className="w-full lg:w-[300px] xl:w-[340px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:overflow-y-auto fb-scrollbar">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h1 className="text-[22px] font-bold text-[#050505]">Professional Tools</h1>
                  <p className="hidden lg:block text-[13px] text-[#65676B]">
                    {me.professionalProfile?.is_active ? t(lang, 'proModeOn') : 'Creator & Business Management'}
                  </p>
                </div>
              </div>
              <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
                {businessNavItems.map((item) => (
                  <div key={item.id} className="shrink-0 lg:w-full">
                    <FbSidebarItem
                      icon={item.icon}
                      label={item.label}
                      active={activeTab === item.id}
                      onClick={() => handleNavigate(item.id)}
                    />
                  </div>
                ))}
              </nav>
            </aside>

            <div className="flex-1 min-w-0 p-3 sm:p-6 pb-20">
              <div className="mx-auto max-w-[1080px] space-y-4">
                {bootstrap.paymentMode !== 'live' && (
                  <div className="fb-card border border-[#CED0D4] bg-[#E7F3FF] px-4 py-2.5 text-[13px] font-medium text-[#050505]">
                    {t(lang, 'testModeBanner')}
                  </div>
                )}

                {activeTab === 'pro' && <CreatorDashboardView mode="pro" lang={lang} onRefreshUser={loadMe} onNavigate={handleNavigate} />}
                {activeTab === 'studio' && <CreatorDashboardView mode="studio" lang={lang} onRefreshUser={loadMe} onNavigate={handleNavigate} />}
                {activeTab === 'content_perf' && <CreatorDashboardView mode="content" lang={lang} onRefreshUser={loadMe} onNavigate={handleNavigate} />}
                {activeTab === 'audience' && <CreatorDashboardView mode="audience" lang={lang} onRefreshUser={loadMe} onNavigate={handleNavigate} />}
                {activeTab === 'monetization' && <MonetizationView lang={lang} currentUser={user} onRefreshUser={loadMe} initialTab="programs" onNavigate={handleNavigate} />}
                {activeTab === 'subscriptions' && <MonetizationView lang={lang} currentUser={user} onRefreshUser={loadMe} initialTab="subscriptions" onNavigate={handleNavigate} />}
                {activeTab === 'gifts' && <MonetizationView lang={lang} currentUser={user} onRefreshUser={loadMe} initialTab="gifts" onNavigate={handleNavigate} />}
                {activeTab === 'earnings' && <EarningsPayoutsView lang={lang} />}
                {activeTab === 'ads' && <AdsBusinessView mode="ads" lang={lang} />}
                {activeTab === 'business' && <AdsBusinessView mode="business" lang={lang} />}
                {activeTab === 'support' && <SupportView currentUser={user} />}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR (< 768px) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 h-12 bg-white border-t border-[#CED0D4]">
        <button
          type="button"
          onClick={() => handleNavigate('feed')}
          className={`relative flex flex-col items-center justify-center ${activeTab === 'feed' ? 'text-[#0866FF]' : 'text-[#65676B]'}`}
          aria-label="Home"
        >
          {activeTab === 'feed' && <span className="absolute top-0 inset-x-3 h-[2.5px] bg-[#0866FF] rounded-b" />}
          <Home className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => handleNavigate('friends')}
          className={`relative flex flex-col items-center justify-center ${activeTab === 'friends' ? 'text-[#0866FF]' : 'text-[#65676B]'}`}
          aria-label="Friends"
        >
          {activeTab === 'friends' && <span className="absolute top-0 inset-x-3 h-[2.5px] bg-[#0866FF] rounded-b" />}
          <Users className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => handleNavigate('watch')}
          className={`relative flex flex-col items-center justify-center ${activeTab === 'watch' ? 'text-[#0866FF]' : 'text-[#65676B]'}`}
          aria-label="Video"
        >
          {activeTab === 'watch' && <span className="absolute top-0 inset-x-3 h-[2.5px] bg-[#0866FF] rounded-b" />}
          <Tv className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={handleOpenNotifications}
          className={`relative flex flex-col items-center justify-center ${openMenu === 'notifications' ? 'text-[#0866FF]' : 'text-[#65676B]'}`}
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadNotifs > 0 && (
            <span className="absolute top-1.5 right-5 h-2 w-2 rounded-full bg-[#E41E3F]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'mobile_drawer' ? 'none' : 'mobile_drawer')}
          className={`flex flex-col items-center justify-center ${openMenu === 'mobile_drawer' ? 'text-[#0866FF]' : 'text-[#65676B]'}`}
          aria-label="Menu"
        >
          <MenuIcon className="h-5 w-5" />
        </button>
      </nav>

      {/* Mobile Full Menu Drawer (Zero Admin UI for Public Users) */}
      {openMenu === 'mobile_drawer' && (
        <div className="md:hidden fixed inset-x-0 top-14 bottom-12 z-50 overflow-y-auto bg-[#F0F2F5] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[22px] font-bold text-[#050505]">Menu</h2>
            <button type="button" onClick={() => setOpenMenu('none')} className="rounded-full bg-[#E4E6EB] p-1.5">
              <X className="h-5 w-5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleOpenProfile(user.username || user.id)}
            className="fb-card rounded-lg w-full p-3 flex items-center gap-3 text-left"
          >
            <Avatar src={user.avatar_url} name={user.full_name} size={40} />
            <div>
              <div className="font-semibold text-[16px] text-[#050505]">{user.full_name}</div>
              <div className="text-[13px] text-[#65676B]">See your profile</div>
            </div>
          </button>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'messenger', label: 'Messenger', icon: MessageCircle },
              { id: 'groups', label: 'Groups', icon: Users },
              { id: 'marketplace', label: 'Marketplace', icon: Store },
              { id: 'saved', label: 'Saved', icon: Bookmark },
              { id: 'memories', label: 'Memories', icon: History },
              { id: 'activity', label: 'Recent Activity', icon: Activity },
              { id: 'notifications', label: 'Notifications', icon: Bell },
              { id: 'events', label: 'Events', icon: Calendar },
              { id: 'pages', label: 'Pages', icon: Flag },
              { id: 'pro', label: 'Pro Dashboard', icon: BarChart3 },
              { id: 'studio', label: 'Creator Studio', icon: Clapperboard },
              { id: 'monetization', label: 'Monetization', icon: DollarSign },
              { id: 'earnings', label: 'Earnings', icon: Wallet },
              { id: 'ads', label: 'Ads Manager', icon: Megaphone },
              { id: 'settings', label: 'Settings', icon: Settings },
              { id: 'support', label: 'Support', icon: LifeBuoy },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className="fb-card rounded-lg p-3 flex items-center gap-2.5 text-left"
                >
                  <Icon className="h-5 w-5 text-[#0866FF] shrink-0" />
                  <span className="text-[14px] font-semibold text-[#050505] truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="fb-card rounded-lg p-3 space-y-3">
            <button
              type="button"
              onClick={handleToggleProQuick}
              className="flex w-full items-center justify-between text-[14px] font-semibold text-[#050505]"
            >
              <span>Professional Mode</span>
              <span className="text-[#0866FF]">
                {me.professionalProfile?.is_active ? 'Active' : 'Turn On'}
              </span>
            </button>
            <div className="border-t border-[#CED0D4] pt-2.5 flex items-center justify-between">
              <span className="text-[14px] font-semibold text-[#050505]">Language</span>
              <div className="flex rounded-md bg-[#F0F2F5] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSwitchLang('en')}
                  className={`rounded px-2.5 py-1 ${lang === 'en' ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B]'}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchLang('bn')}
                  className={`rounded px-2.5 py-1 ${lang === 'bn' ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B]'}`}
                >
                  বাংলা
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-md bg-[#E4E6EB] py-2.5 text-[15px] font-semibold text-[#050505]"
          >
            {t(lang, 'signOut')}
          </button>
        </div>
      )}
    </div>
  );
}
