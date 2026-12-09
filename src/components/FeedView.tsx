import React, { useEffect, useState } from 'react';
import {
  Users,
  BarChart3,
  History,
  Bookmark,
  Tv,
  Store,
  Calendar,
  Flag,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  DollarSign,
  Wallet,
  Megaphone,
  Building2,
  LifeBuoy,
  Settings,
  Plus,
  ChevronRight,
  ChevronLeft,
  Gift as GiftIcon,
  ExternalLink,
  X,
  Search,
  Rss,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang, t } from '../lib/i18n';
import { Avatar, VerifiedBadge, formatRelativeTime } from './FbShared';
import { PostCard } from './PostCard';

const FEELINGS = ['happy 😊', 'excited 🤩', 'inspired ✨', 'grateful 🙏', 'creative 🎨', 'focused 💻'];

export function FeedView({
  lang,
  currentUser,
  onNavigate,
  onOpenProfile,
  onOpenMessenger,
  onRefreshUser,
  externalComposerSignal,
}: {
  lang: Lang;
  currentUser: any;
  onNavigate: (tab: string) => void;
  onOpenProfile: (userId: string) => void;
  onOpenMessenger: (peerId: string) => void;
  onRefreshUser: () => void;
  externalComposerSignal?: number;
}) {
  const [posts, setPosts] = useState<any[]>([]);
  const [stories, setStories] = useState<any[]>([]);
  const [ads, setAds] = useState<any[]>([]);
  const [gifts, setGifts] = useState<any[]>([]);
  const [friendRequests, setFriendRequests] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [showMoreLeft, setShowMoreLeft] = useState(false);
  const [contactFilterOpen, setContactFilterOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Create Post Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [content, setContent] = useState('');
  const [mediaType, setMediaType] = useState<'text' | 'image' | 'video' | 'reel'>('text');
  const [mediaUrl, setMediaUrl] = useState('');
  const [audience, setAudience] = useState<'public' | 'friends' | 'only_me'>('public');
  const [feeling, setFeeling] = useState('');
  const [location, setLocation] = useState('');
  const [isSubOnly, setIsSubOnly] = useState(false);

  // Stories
  const storiesScrollRef = React.useRef<HTMLDivElement>(null);
  const [activeStory, setActiveStory] = useState<any | null>(null);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [storyText, setStoryText] = useState('');
  const [storyImageUrl, setStoryImageUrl] = useState('/src/assets/images/story_dhaka_street_1796710864952.jpg');

  // Gift & Report modals
  const [giftTargetPost, setGiftTargetPost] = useState<any | null>(null);
  const [reportTarget, setReportTarget] = useState<any | null>(null);
  const [reportReason, setReportReason] = useState('');

  async function loadFeed() {
    setLoading(true);
    try {
      const [feedData, giftData, friendsData, threadsData, groupsData] = await Promise.all([
        apiFetch('/api/feed'),
        apiFetch('/api/gifts/catalog'),
        apiFetch('/api/friends').catch(() => ({ incomingRequests: [], friends: [] })),
        apiFetch('/api/messenger/threads').catch(() => ({ peers: [] })),
        apiFetch('/api/groups').catch(() => ({ groups: [] })),
      ]);
      setPosts(feedData.posts || []);
      setStories(feedData.stories || []);
      setAds(feedData.sponsoredAds || []);
      setGifts(giftData.gifts || []);
      setFriendRequests(friendsData.incomingRequests || []);
      setContacts(threadsData.peers || []);
      setGroups(groupsData.groups || []);
    } catch (err: any) {
      setFeedbackMsg(err?.message || 'Unable to load feed right now.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeed();
  }, []);

  useEffect(() => {
    if (externalComposerSignal && externalComposerSignal > 0) {
      setMediaType('text');
      setComposerOpen(true);
    }
  }, [externalComposerSignal]);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    await apiFetch('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        content,
        mediaType,
        mediaUrl: mediaUrl.trim() || undefined,
        audience,
        feeling: feeling || undefined,
        location: location.trim() || undefined,
        status: 'published',
        isSubscriberOnly: isSubOnly,
      }),
    });
    setContent('');
    setMediaUrl('');
    setFeeling('');
    setLocation('');
    setIsSubOnly(false);
    setComposerOpen(false);
    await loadFeed();
  }

  async function handlePublishStory(e: React.FormEvent) {
    e.preventDefault();
    if (!storyText.trim() && !storyImageUrl.trim()) return;
    await apiFetch('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        content: storyText.trim() || 'Shared a story',
        mediaType: 'story',
        mediaUrl: storyImageUrl.trim() || undefined,
        status: 'published',
      }),
    });
    setStoryText('');
    setCreateStoryOpen(false);
    await loadFeed();
  }

  async function handleRespondFriend(friendshipId: string, action: 'accept' | 'decline') {
    await apiFetch(`/api/friends/${friendshipId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    await loadFeed();
  }

  async function handleAdClick(ad: any) {
    const res = await apiFetch('/api/ads/track', {
      method: 'POST',
      body: JSON.stringify({ campaignId: ad.campaign_id, eventType: 'click' }),
    });
    setFeedbackMsg(
      res.valid
        ? `Tracked valid ad click on "${ad.headline}" ($${res.charge.toFixed(2)} CPC).`
        : `Invalid traffic guard: ${res.reason}`
    );
    await loadFeed();
  }

  async function handleSendGift(gift: any) {
    if (!giftTargetPost) return;
    try {
      await apiFetch('/api/gifts/send', {
        method: 'POST',
        body: JSON.stringify({
          creatorId: giftTargetPost.author_id,
          giftId: gift.id,
          postId: giftTargetPost.id,
        }),
      });
      setFeedbackMsg(`Sent ${gift.name_en} (${gift.star_cost} Stars) to ${giftTargetPost.author_name}.`);
      setGiftTargetPost(null);
      onRefreshUser();
    } catch (err: any) {
      setFeedbackMsg(err.message);
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim()) return;
    await apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'post',
        targetId: reportTarget.id,
        reason: reportReason,
        category: 'policy',
      }),
    });
    setReportTarget(null);
    setReportReason('');
    setFeedbackMsg('Moderation report submitted for review.');
  }

  const firstName = currentUser.full_name?.split(' ')[0] || 'there';

  const leftPrimaryItems = [
    { id: 'friends', label: t(lang, 'navFriends'), icon: Users, color: '#1B74E4' },
    { id: 'memories', label: t(lang, 'navMemories'), icon: History, color: '#1B74E4' },
    { id: 'saved', label: t(lang, 'navSaved'), icon: Bookmark, color: '#B43EC9' },
    { id: 'groups', label: t(lang, 'navGroups'), icon: Users, color: '#1877F2' },
    { id: 'watch', label: t(lang, 'navWatch'), icon: Tv, color: '#2ABBA7' },
    { id: 'marketplace', label: t(lang, 'navMarketplace'), icon: Store, color: '#1877F2' },
    { id: 'feeds_reload', label: 'Feeds', icon: Rss, color: '#0866FF' },
    { id: 'events', label: t(lang, 'navEvents'), icon: Calendar, color: '#F3425F' },
    { id: 'pro', label: t(lang, 'navProDashboard'), icon: BarChart3, color: '#0866FF' },
  ];

  const leftSecondaryItems = [
    { id: 'studio', label: t(lang, 'navStudio'), icon: Clapperboard, color: '#0866FF' },
    { id: 'monetization', label: t(lang, 'navMonetization'), icon: DollarSign, color: '#31A24C' },
    { id: 'earnings', label: t(lang, 'navEarnings'), icon: Wallet, color: '#0866FF' },
    { id: 'ads', label: t(lang, 'navAds'), icon: Megaphone, color: '#1877F2' },
    { id: 'business', label: t(lang, 'navBusiness'), icon: Building2, color: '#4B4F56' },
    { id: 'pages', label: t(lang, 'navPages'), icon: Flag, color: '#F5533D' },
    { id: 'settings', label: 'Settings', icon: Settings, color: '#65676B' },
    { id: 'support', label: t(lang, 'navSupport'), icon: LifeBuoy, color: '#65676B' },
  ];

  const birthdays = contacts.filter((c) => c.birthday);
  const filteredContacts = contacts.filter(
    (c) => !contactSearch.trim() || c.full_name.toLowerCase().includes(contactSearch.toLowerCase())
  );

  // Story cards fill the 590px desktop column cleanly when 4 total cards exist, or scroll cleanly when more exist
  const storyCardWidthClass =
    stories.length <= 3
      ? 'w-[108px] sm:flex-1 sm:min-w-[120px] sm:max-w-[144px]'
      : 'w-[108px] sm:w-[114px]';

  return (
    <div className="w-full px-0 sm:px-4 pt-3 sm:pt-4 pb-20 flex justify-between gap-4">
      {/* LEFT SIDEBAR (280px–310px sticky directly on #F0F2F5 canvas) */}
      <aside className="hidden xl:flex w-[280px] 2xl:w-[310px] shrink-0 flex-col justify-between sticky top-[72px] h-[calc(100vh-84px)] overflow-y-auto fb-scrollbar pr-1">
        <div className="space-y-0.5">
          {/* Current User Profile Shortcut */}
          <button
            type="button"
            onClick={() => onOpenProfile(currentUser.id)}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#E4E6EB]/75 transition-colors"
          >
            <Avatar src={currentUser.avatar_url} name={currentUser.full_name} size={36} />
            <span className="truncate text-[15px] font-medium text-[#050505]">{currentUser.full_name}</span>
          </button>

          {leftPrimaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => (item.id === 'feeds_reload' ? loadFeed() : onNavigate(item.id))}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#E4E6EB]/75 transition-colors"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                  <Icon className="h-[22px] w-[22px]" style={{ color: item.color }} strokeWidth={2.1} />
                </span>
                <span className="truncate text-[15px] font-medium text-[#050505]">{item.label}</span>
              </button>
            );
          })}

          {showMoreLeft &&
            leftSecondaryItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#E4E6EB]/75 transition-colors"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                    <Icon className="h-[21px] w-[21px]" style={{ color: item.color }} strokeWidth={2} />
                  </span>
                  <span className="truncate text-[15px] font-medium text-[#050505]">{item.label}</span>
                </button>
              );
            })}

          <button
            type="button"
            onClick={() => setShowMoreLeft((v) => !v)}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#E4E6EB]/75 transition-colors"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]">
              {showMoreLeft ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
            </span>
            <span className="text-[15px] font-medium text-[#050505]">
              {showMoreLeft ? 'See less' : 'See more'}
            </span>
          </button>

          {/* Your Shortcuts */}
          {groups.length > 0 && (
            <div className="mt-3 border-t border-[#CED0D4] pt-3">
              <div className="px-2 pb-1.5 text-[17px] font-semibold text-[#65676B]">Your shortcuts</div>
              {groups.slice(0, 3).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onNavigate('groups')}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#E4E6EB]/75"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E7F3FF] font-bold text-[#0866FF] text-xs">
                    {g.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="truncate text-[15px] font-medium text-[#050505]">{g.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <footer className="px-2 pt-4 pb-2 text-[13px] text-[#65676B] leading-snug">
          Privacy · Terms · Advertising · Ad Choices · Cookies · More · Freebook © 2026
        </footer>
      </aside>

      {/* CENTER NEWS FEED (Facebook-proportioned 590px–640px column) */}
      <div className="w-full max-w-[590px] 2xl:max-w-[640px] mx-auto space-y-3 sm:space-y-4">
        {feedbackMsg && (
          <div className="fb-card px-4 py-2.5 flex items-center justify-between text-[13px] font-medium text-[#0866FF] bg-[#E7F3FF]">
            <span>{feedbackMsg}</span>
            <button type="button" onClick={() => setFeedbackMsg('')} className="ml-4 font-semibold hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Stories Carousel (White strip on mobile, floating cards on desktop) */}
        <div className="relative bg-white py-3 px-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.08)] sm:bg-transparent sm:p-0 sm:shadow-none">
          <div
            ref={storiesScrollRef}
            className="flex gap-2 overflow-x-auto no-scrollbar"
            style={{ scrollbarWidth: 'none' }}
          >
            {/* Create Story Card */}
            <button
              type="button"
              onClick={() => setCreateStoryOpen(true)}
              className={`group relative h-[196px] sm:h-[212px] ${storyCardWidthClass} shrink-0 overflow-hidden rounded-xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)] border border-[#E4E6EB]/70 sm:border-0 text-center flex flex-col`}
            >
              <div className="h-[144px] sm:h-[156px] w-full overflow-hidden bg-[#E4E6EB]">
                {currentUser.avatar_url ? (
                  <img
                    src={currentUser.avatar_url}
                    alt={currentUser.full_name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#0866FF]/10 text-2xl font-bold text-[#0866FF]">
                    {currentUser.full_name.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="relative flex-1 bg-white pt-4 pb-1.5 px-1 flex items-end justify-center">
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 flex h-10 w-10 items-center justify-center rounded-full border-4 border-white bg-[#0866FF] text-white">
                  <Plus className="h-5 w-5" strokeWidth={2.6} />
                </span>
                <span className="text-[13px] font-semibold text-[#050505] leading-tight">Create story</span>
              </div>
            </button>

            {/* Friend Stories */}
            {stories.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStory(st)}
                className={`group relative h-[196px] sm:h-[212px] ${storyCardWidthClass} shrink-0 overflow-hidden rounded-xl bg-[#242526] shadow-[0_1px_2px_rgba(0,0,0,0.12)] text-left`}
              >
                {st.media_url ? (
                  <img
                    src={st.media_url}
                    alt={st.author_name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="h-full w-full bg-[#0866FF]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                <div className="absolute left-2.5 top-2.5 rounded-full ring-[3px] ring-[#0866FF] bg-white">
                  <Avatar src={st.author_avatar} name={st.author_name} size={34} />
                </div>
                <div className="absolute inset-x-2.5 bottom-2.5 text-[13px] font-semibold leading-tight text-white line-clamp-2">
                  {st.author_name}
                </div>
              </button>
            ))}
          </div>

          {stories.length > 3 && (
            <>
              <button
                type="button"
                aria-label="Scroll stories left"
                onClick={() => storiesScrollRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white text-[#65676B] shadow-md hover:bg-[#F2F2F2]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Scroll stories right"
                onClick={() => storiesScrollRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white text-[#65676B] shadow-md hover:bg-[#F2F2F2]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Create Post Card */}
        <div className="fb-card px-4 pt-3 pb-2.5">
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => onOpenProfile(currentUser.id)} className="shrink-0">
              <Avatar src={currentUser.avatar_url} name={currentUser.full_name} size={40} />
            </button>
            <button
              type="button"
              onClick={() => {
                setMediaType('text');
                setComposerOpen(true);
              }}
              className="flex-1 h-10 rounded-full bg-[#F0F2F5] px-4 text-left text-[16px] sm:text-[17px] text-[#65676B] hover:bg-[#E4E6EB]/75 transition-colors truncate"
            >
              What's on your mind, {firstName}?
            </button>
          </div>
          <div className="mt-3 border-t border-[#E4E6EB] pt-2 grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                setMediaType('video');
                setComposerOpen(true);
              }}
              className="flex h-10 items-center justify-center gap-2 rounded-lg text-[13px] sm:text-[15px] font-semibold text-[#65676B] hover:bg-[#F2F2F2] whitespace-nowrap"
            >
              {/* Facebook Live Video icon */}
              <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none">
                <rect x="2" y="5" width="15" height="14" rx="3" fill="#F3425F" />
                <path d="M17 10L22 7.5V16.5L17 14V10Z" fill="#F3425F" />
                <circle cx="9.5" cy="12" r="2.2" fill="white" />
              </svg>
              <span>Live video</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMediaType('image');
                setComposerOpen(true);
              }}
              className="flex h-10 items-center justify-center gap-2 rounded-lg text-[13px] sm:text-[15px] font-semibold text-[#65676B] hover:bg-[#F2F2F2] whitespace-nowrap"
            >
              {/* Facebook Photo/Video icon */}
              <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none">
                <rect x="3" y="4" width="18" height="16" rx="3" fill="#45BD62" />
                <circle cx="8.5" cy="9.5" r="1.8" fill="white" />
                <path d="M5.5 17.5L10.5 12L14 15.5L16.5 13L19.5 17.5H5.5Z" fill="white" />
              </svg>
              <span>Photo/video</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMediaType('text');
                setFeeling('happy 😊');
                setComposerOpen(true);
              }}
              className="flex h-10 items-center justify-center gap-2 rounded-lg text-[13px] sm:text-[15px] font-semibold text-[#65676B] hover:bg-[#F2F2F2] whitespace-nowrap"
            >
              {/* Facebook Feeling/Activity icon */}
              <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none">
                <circle cx="12" cy="12" r="9.5" fill="#F7B928" />
                <circle cx="9" cy="10" r="1.3" fill="#5A3E00" />
                <circle cx="15" cy="10" r="1.3" fill="#5A3E00" />
                <path d="M8.5 14C9.4 15.7 10.6 16.5 12 16.5C13.4 16.5 14.6 15.7 15.5 14" stroke="#5A3E00" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
              <span>Feeling/activity</span>
            </button>
          </div>
        </div>

        {/* Feed Posts */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="fb-card h-56 animate-pulse" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="fb-card p-10 text-center text-[15px] text-[#65676B]">
            No posts in your feed yet. Create a post or add friends to see updates here.
          </div>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              onRefresh={loadFeed}
              onOpenProfile={onOpenProfile}
              onOpenGiftModal={setGiftTargetPost}
              onOpenReportModal={setReportTarget}
              onNavigate={onNavigate}
              onFeedback={setFeedbackMsg}
            />
          ))
        )}
      </div>

      {/* RIGHT SIDEBAR (280px–310px sticky directly on #F0F2F5 canvas) */}
      <aside className="hidden lg:block w-[280px] xl:w-[300px] 2xl:w-[310px] shrink-0 sticky top-[72px] h-[calc(100vh-84px)] overflow-y-auto fb-scrollbar pl-1 space-y-3">
        {/* Sponsored */}
        <div>
          <div className="flex items-center justify-between px-2 pb-2">
            <h2 className="text-[17px] font-semibold text-[#65676B]">{t(lang, 'sponsored')}</h2>
            <button type="button" onClick={() => onNavigate('ads')} className="text-[13px] font-medium text-[#0866FF] hover:underline">
              Create ad
            </button>
          </div>
          {ads.length === 0 ? (
            <div className="px-2 text-[13px] text-[#65676B]">No active sponsored campaigns.</div>
          ) : (
            <div className="space-y-1">
              {ads.slice(0, 2).map((ad) => (
                <button
                  key={ad.campaign_id}
                  type="button"
                  onClick={() => handleAdClick(ad)}
                  className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-[#E4E6EB]/75 transition-colors"
                >
                  {ad.media_url && (
                    <img
                      src={ad.media_url}
                      alt={ad.headline}
                      referrerPolicy="no-referrer"
                      className="h-[104px] w-[104px] shrink-0 rounded-lg object-cover bg-white"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium leading-snug text-[#050505] line-clamp-2">
                      {ad.headline}
                    </div>
                    <div className="mt-0.5 text-[13px] text-[#65676B] truncate">{ad.advertiser_name}</div>
                    <div className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-[#0866FF]">
                      <span>{ad.call_to_action || 'Learn More'}</span>
                      <ExternalLink className="h-3 w-3" />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Friend Requests */}
        <div className="border-t border-[#CED0D4] pt-3">
          <div className="flex items-center justify-between px-2 pb-1.5">
            <h2 className="text-[17px] font-semibold text-[#65676B]">Friend requests</h2>
            <button type="button" onClick={() => onNavigate('friends')} className="text-[14px] text-[#0866FF] hover:underline">
              See all
            </button>
          </div>
          {friendRequests.length === 0 ? (
            <div className="px-2 py-1 text-[13px] text-[#65676B]">
              No pending requests ·{' '}
              <button type="button" onClick={() => onNavigate('friends')} className="text-[#0866FF] font-medium hover:underline">
                Find friends
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              {friendRequests.slice(0, 2).map((req) => (
                <div key={req.friendship_id} className="rounded-lg p-2 hover:bg-[#E4E6EB]/55">
                  <div className="flex items-start gap-3">
                    <button type="button" onClick={() => onOpenProfile(req.id)} className="shrink-0">
                      <Avatar src={req.avatar_url} name={req.full_name} size={48} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(req.id)}
                        className="text-[15px] font-semibold text-[#050505] hover:underline truncate block"
                      >
                        {req.full_name}
                      </button>
                      <div className="text-[13px] text-[#65676B]">{req.city || 'Freebook Member'}</div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleRespondFriend(req.friendship_id, 'accept')}
                          className="rounded-md bg-[#0866FF] py-1.5 text-[14px] font-semibold text-white hover:bg-[#0055E5]"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondFriend(req.friendship_id, 'decline')}
                          className="rounded-md bg-[#E4E6EB] py-1.5 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Birthdays */}
        <div className="border-t border-[#CED0D4] pt-3">
          <h2 className="px-2 pb-1.5 text-[17px] font-semibold text-[#65676B]">Birthdays</h2>
          {birthdays.length > 0 ? (
            <button
              type="button"
              onClick={() => onOpenMessenger(birthdays[0].id)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-[#E4E6EB]/75"
            >
              <GiftIcon className="h-7 w-7 shrink-0 text-[#0866FF]" />
              <span className="text-[14px] text-[#050505] leading-snug">
                <strong>{birthdays[0].full_name}</strong> has a birthday celebration soon.
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 px-2 py-1.5 text-[14px] text-[#65676B]">
              <GiftIcon className="h-6 w-6 shrink-0 text-[#0866FF]" />
              <span>No birthdays today.</span>
            </div>
          )}
        </div>

        {/* Contacts */}
        <div className="border-t border-[#CED0D4] pt-3">
          <div className="flex items-center justify-between px-2 pb-1.5">
            <h2 className="text-[17px] font-semibold text-[#65676B]">Contacts</h2>
            <button
              type="button"
              onClick={() => setContactFilterOpen((v) => !v)}
              aria-label="Search contacts"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#65676B] hover:bg-[#E4E6EB]"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
          {contactFilterOpen && (
            <div className="px-2 pb-2">
              <input
                type="text"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                placeholder="Search contacts..."
                className="w-full rounded-full bg-white px-3 py-1.5 text-[13px] text-[#050505] border border-[#CED0D4] outline-none focus:border-[#0866FF]"
              />
            </div>
          )}
          <div className="space-y-0.5">
            {filteredContacts.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => onOpenMessenger(person.id)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#E4E6EB]/75 transition-colors"
              >
                <Avatar src={person.avatar_url} name={person.full_name} size={36} online />
                <span className="truncate text-[15px] font-medium text-[#050505] flex items-center gap-1">
                  <span>{person.full_name}</span>
                  {Boolean(person.is_verified) && <VerifiedBadge size={13} />}
                </span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Create Post Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handlePublish} className="w-full max-w-[500px] rounded-lg bg-white shadow-2xl overflow-hidden">
            <div className="relative border-b border-[#CED0D4] py-3.5 text-center">
              <h3 className="text-[20px] font-bold text-[#050505]">Create post</h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="absolute right-3 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#65676B] hover:bg-[#D8DADF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <Avatar src={currentUser.avatar_url} name={currentUser.full_name} size={40} />
                <div>
                  <div className="text-[15px] font-semibold text-[#050505]">
                    {currentUser.full_name}
                    {feeling && <span className="font-normal text-[#65676B]"> is feeling {feeling}</span>}
                  </div>
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as any)}
                    className="mt-0.5 rounded bg-[#E4E6EB] px-2 py-0.5 text-[12px] font-semibold text-[#050505] outline-none"
                  >
                    <option value="public">Public</option>
                    <option value="friends">Friends</option>
                    <option value="only_me">Only me</option>
                  </select>
                </div>
              </div>

              <textarea
                rows={4}
                autoFocus
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={`What's on your mind, ${firstName}?`}
                className="w-full resize-none text-[18px] text-[#050505] placeholder-[#65676B] outline-none"
              />

              <div className="rounded-lg border border-[#CED0D4] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-[#050505]">Add to your post</span>
                  <div className="flex items-center gap-1.5">
                    {(['text', 'image', 'video', 'reel'] as const).map((mt) => (
                      <button
                        key={mt}
                        type="button"
                        onClick={() => setMediaType(mt)}
                        className={`rounded-md px-2.5 py-1 text-[12px] font-semibold capitalize ${
                          mediaType === mt ? 'bg-[#E7F3FF] text-[#0866FF]' : 'bg-[#F0F2F5] text-[#65676B]'
                        }`}
                      >
                        {mt}
                      </button>
                    ))}
                  </div>
                </div>

                {mediaType !== 'text' && (
                  <input
                    type="text"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder="Media URL (https://... or /src/assets/images/...)"
                    className="w-full rounded-md border border-[#CED0D4] px-3 py-1.5 text-[13px] outline-none focus:border-[#0866FF]"
                  />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={feeling}
                    onChange={(e) => setFeeling(e.target.value)}
                    className="rounded-md border border-[#CED0D4] px-2.5 py-1.5 text-[13px] text-[#050505] outline-none"
                  >
                    <option value="">Feeling (optional)</option>
                    {FEELINGS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Check in location"
                    className="rounded-md border border-[#CED0D4] px-2.5 py-1.5 text-[13px] outline-none focus:border-[#0866FF]"
                  />
                </div>

                <label className="flex items-center gap-2 text-[13px] text-[#65676B]">
                  <input
                    type="checkbox"
                    checked={isSubOnly}
                    onChange={(e) => setIsSubOnly(e.target.checked)}
                    className="rounded border-[#CED0D4] text-[#0866FF]"
                  />
                  <span>{t(lang, 'subscriberOnly')}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={!content.trim()}
                className="w-full rounded-md bg-[#0866FF] py-2.5 text-[15px] font-semibold text-white hover:bg-[#0055E5] disabled:bg-[#E4E6EB] disabled:text-[#BCC0C4]"
              >
                {t(lang, 'publishPost')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Story Viewer Modal */}
      {activeStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <div className="relative w-full max-w-[380px] h-[640px] max-h-[90vh] overflow-hidden rounded-xl bg-[#18191A] shadow-2xl">
            {activeStory.media_url && (
              <img
                src={activeStory.media_url}
                alt={activeStory.author_name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            )}
            <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 to-transparent p-4">
              <div className="h-1 w-full rounded-full bg-white/30 mb-3">
                <div className="h-full w-full rounded-full bg-white" />
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    const id = activeStory.author_id;
                    setActiveStory(null);
                    onOpenProfile(id);
                  }}
                  className="flex items-center gap-2.5 text-left"
                >
                  <Avatar src={activeStory.author_avatar} name={activeStory.author_name} size={36} />
                  <div>
                    <div className="text-[14px] font-semibold text-white">{activeStory.author_name}</div>
                    <div className="text-[12px] text-white/80">{formatRelativeTime(activeStory.created_at)}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStory(null)}
                  className="rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 text-white">
              <p className="text-[15px] leading-snug">{activeStory.content}</p>
            </div>
          </div>
        </div>
      )}

      {/* Create Story Modal */}
      {createStoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handlePublishStory} className="w-full max-w-md rounded-lg bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#CED0D4] pb-3">
              <h3 className="text-[20px] font-bold text-[#050505]">Create Story</h3>
              <button type="button" onClick={() => setCreateStoryOpen(false)} className="rounded-full bg-[#E4E6EB] p-1.5">
                <X className="h-5 w-5 text-[#65676B]" />
              </button>
            </div>
            <textarea
              rows={3}
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              placeholder="Write something on your story..."
              className="w-full rounded-lg border border-[#CED0D4] p-3 text-[15px] outline-none focus:border-[#0866FF]"
            />
            <div>
              <label className="text-[13px] font-semibold text-[#050505]">Story Background / Image URL</label>
              <input
                type="text"
                value={storyImageUrl}
                onChange={(e) => setStoryImageUrl(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#CED0D4] px-3 py-2 text-[13px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateStoryOpen(false)}
                className="rounded-md bg-[#E4E6EB] px-4 py-2 text-[14px] font-semibold text-[#050505]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0866FF] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5]"
              >
                Share to Story
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Gift Modal */}
      {giftTargetPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#CED0D4] pb-3">
              <h3 className="text-[18px] font-bold text-[#050505]">Send Stars to {giftTargetPost.author_name}</h3>
              <button type="button" onClick={() => setGiftTargetPost(null)} className="rounded-full bg-[#E4E6EB] p-1.5">
                <X className="h-4 w-4 text-[#65676B]" />
              </button>
            </div>
            <p className="mt-2 text-[13px] text-[#65676B]">
              Your balance: <span className="font-semibold text-[#0866FF] tabular-nums">{currentUser.star_balance} Stars</span>
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {gifts.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleSendGift(g)}
                  className="rounded-lg border border-[#CED0D4] p-3 text-left transition-colors hover:border-[#0866FF] hover:bg-[#E7F3FF]/50"
                >
                  <div className="text-[15px] font-semibold text-[#050505]">{lang === 'bn' ? g.name_bn : g.name_en}</div>
                  <div className="mt-1 text-[13px] font-semibold text-[#0866FF] tabular-nums">
                    {g.star_cost} Stars (${g.usd_value.toFixed(2)})
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSubmitReport} className="w-full max-w-md rounded-lg bg-white p-5 shadow-2xl">
            <h3 className="text-[18px] font-bold text-[#050505]">Report Post</h3>
            <p className="mt-1 text-[13px] text-[#65676B]">Submit a moderation or copyright report for trust & safety review.</p>
            <textarea
              rows={3}
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the policy or copyright issue..."
              className="mt-3 w-full rounded-lg border border-[#CED0D4] px-3 py-2 text-[14px] outline-none focus:border-[#0866FF]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="rounded-md bg-[#E4E6EB] px-4 py-2 text-[14px] font-semibold text-[#050505]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
