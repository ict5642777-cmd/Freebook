import React, { useEffect, useState } from 'react';
import {
  Tv,
  Store,
  Users,
  Bookmark,
  History,
  Calendar,
  Flag,
  Plus,
  Check,
  MapPin,
  Star,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, VerifiedBadge } from './FbShared';
import { PostCard } from './PostCard';

export function ExploreTabsView({
  mode,
  currentUser,
  onOpenProfile,
  onNavigate,
  onRefreshUser,
}: {
  mode: 'watch' | 'marketplace' | 'groups' | 'saved' | 'memories' | 'events' | 'pages';
  currentUser: any;
  onOpenProfile: (userId: string) => void;
  onNavigate: (tab: string) => void;
  onRefreshUser: () => void;
}) {
  const [posts, setPosts] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [pages, setPages] = useState<any[]>([]);
  const [creators, setCreators] = useState<any[]>([]);
  const [gifts, setGifts] = useState<any[]>([]);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupPrivacy, setNewGroupPrivacy] = useState<'Public' | 'Private'>('Public');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadTabData() {
    setLoading(true);
    try {
      if (mode === 'watch' || mode === 'memories') {
        const res = await apiFetch('/api/feed');
        const all = res.posts || [];
        if (mode === 'watch') {
          setPosts(all.filter((p: any) => p.media_type === 'video' || p.media_type === 'reel'));
        } else {
          setPosts(all.filter((p: any) => p.author_id === currentUser.id));
        }
      } else if (mode === 'saved') {
        const res = await apiFetch('/api/saved');
        setPosts(res.posts || []);
      } else if (mode === 'groups') {
        const res = await apiFetch('/api/groups');
        setGroups(res.groups || []);
      } else if (mode === 'events') {
        const res = await apiFetch('/api/events');
        setEvents(res.events || []);
      } else if (mode === 'pages') {
        const res = await apiFetch('/api/pages');
        setPages(res.pages || []);
      } else if (mode === 'marketplace') {
        const [cRes, gRes] = await Promise.all([apiFetch('/api/creators'), apiFetch('/api/gifts/catalog')]);
        setCreators(cRes.creators || []);
        setGifts(gRes.gifts || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTabData();
  }, [mode]);

  async function handleJoinGroup(groupId: string) {
    await apiFetch(`/api/groups/${groupId}/join`, { method: 'POST' });
    await loadTabData();
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    await apiFetch('/api/groups', {
      method: 'POST',
      body: JSON.stringify({ name: newGroupName.trim(), privacy: newGroupPrivacy }),
    });
    setNewGroupName('');
    await loadTabData();
  }

  async function handleRsvp(eventId: string) {
    await apiFetch(`/api/events/${eventId}/rsvp`, { method: 'POST' });
    setFeedback('RSVP confirmed! Added to your upcoming events.');
    await loadTabData();
  }

  async function handleBuyStarsPack(stars: number, usd: number) {
    await apiFetch('/api/stars/purchase', {
      method: 'POST',
      body: JSON.stringify({ starsAmount: stars, amountUsd: usd, providerKey: 'stripe' }),
    });
    setFeedback(`Purchased ${stars} Freebook Stars (Test Mode).`);
    onRefreshUser();
  }

  const headerMeta: Record<string, { title: string; subtitle: string; icon: any }> = {
    watch: { title: 'Video', subtitle: 'Creator videos, tutorials, and reels across Freebook', icon: Tv },
    marketplace: { title: 'Marketplace', subtitle: 'Creator memberships, Stars bundles, and digital offerings', icon: Store },
    groups: { title: 'Groups', subtitle: 'Discover and join creator and engineering communities', icon: Users },
    saved: { title: 'Saved', subtitle: 'Posts and videos you saved for later', icon: Bookmark },
    memories: { title: 'Memories', subtitle: 'Posts and milestones you shared on Freebook', icon: History },
    events: { title: 'Events', subtitle: 'Upcoming creator summits, workshops, and live events', icon: Calendar },
    pages: { title: 'Pages', subtitle: 'Verified creator and business pages on Freebook', icon: Flag },
  };

  const sidebarItems = [
    { id: 'watch', label: 'Video', icon: Tv },
    { id: 'marketplace', label: 'Marketplace', icon: Store },
    { id: 'groups', label: 'Groups', icon: Users },
    { id: 'saved', label: 'Saved', icon: Bookmark },
    { id: 'memories', label: 'Memories', icon: History },
    { id: 'events', label: 'Events', icon: Calendar },
    { id: 'pages', label: 'Pages', icon: Flag },
  ] as const;

  const meta = headerMeta[mode];

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-56px)]">
      {/* Consistent Left Sidebar */}
      <aside className="w-full md:w-[300px] lg:w-[340px] shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#CED0D4] p-3 sm:p-4 md:sticky md:top-14 md:h-[calc(100vh-56px)] md:overflow-y-auto fb-scrollbar">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-[24px] font-bold text-[#050505]">{meta.title}</h1>
          {mode === 'marketplace' && (
            <span className="text-[13px] font-semibold text-[#0866FF] tabular-nums">
              {currentUser.star_balance?.toLocaleString() || 0} ★
            </span>
          )}
        </div>
        <p className="hidden md:block mb-3 text-[13px] text-[#65676B]">{meta.subtitle}</p>
        <nav className="flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
          {sidebarItems.map((item) => (
            <div key={item.id} className="shrink-0 md:w-full">
              <FbSidebarItem
                icon={item.icon}
                label={item.label}
                active={mode === item.id}
                onClick={() => onNavigate(item.id)}
              />
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex-1 p-0 sm:p-6 pb-20">
        <div className="mx-auto max-w-[820px] space-y-4">
          {feedback && (
            <div className="fb-card px-4 py-3 flex items-center justify-between text-[14px] text-[#0866FF] bg-[#E7F3FF]">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback('')} className="font-semibold hover:underline">
                Dismiss
              </button>
            </div>
          )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-lg bg-white" />
          ))}
        </div>
      ) : (
        <>
          {(mode === 'watch' || mode === 'saved' || mode === 'memories') && (
            <div className="mx-auto max-w-[680px] space-y-4">
              {posts.length === 0 ? (
                <div className="fb-card p-8 text-center text-[15px] text-[#65676B]">
                  {mode === 'saved'
                    ? 'You have no saved posts yet. Click the ··· menu on any post to save it.'
                    : mode === 'memories'
                    ? 'No past posts found on your timeline yet.'
                    : 'No videos available yet.'}
                </div>
              ) : (
                posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUser={currentUser}
                    onRefresh={loadTabData}
                    onOpenProfile={onOpenProfile}
                    onNavigate={onNavigate}
                    onFeedback={setFeedback}
                  />
                ))
              )}
            </div>
          )}

          {mode === 'groups' && (
            <div className="space-y-4">
              <form onSubmit={handleCreateGroup} className="fb-card p-4 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Create a new group (e.g. Dhaka Filmmakers)..."
                  className="flex-1 min-w-[200px] rounded-full bg-[#F0F2F5] px-4 py-2 text-[14px] text-[#050505] outline-none"
                />
                <select
                  value={newGroupPrivacy}
                  onChange={(e) => setNewGroupPrivacy(e.target.value as any)}
                  className="rounded-md bg-[#F0F2F5] px-3 py-2 text-[14px] text-[#050505] outline-none"
                >
                  <option value="Public">Public Group</option>
                  <option value="Private">Private Group</option>
                </select>
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create Group</span>
                </button>
              </form>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {groups.map((g) => (
                  <div key={g.id} className="fb-card overflow-hidden flex flex-col justify-between">
                    <div className="h-28 bg-gradient-to-r from-[#0866FF]/15 via-[#E7F3FF] to-[#E4E6EB] p-4 flex items-end">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[#0866FF]">
                        {g.privacy} Group
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h3 className="text-[17px] font-bold text-[#050505]">{g.name}</h3>
                        <p className="mt-0.5 text-[13px] text-[#65676B]">
                          {Number(g.members_count || 0).toLocaleString()} members · Managed by {g.owner_name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJoinGroup(g.id)}
                        className={`w-full rounded-md py-2 text-[14px] font-semibold ${
                          g.is_member
                            ? 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                            : 'bg-[#E7F3FF] text-[#0866FF] hover:bg-[#DCEBFF]'
                        }`}
                      >
                        {g.is_member ? 'Joined' : 'Join Group'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mode === 'events' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {events.map((ev) => (
                <div key={ev.id} className="fb-card overflow-hidden flex flex-col justify-between">
                  {ev.cover_url && (
                    <img
                      src={ev.cover_url}
                      alt={ev.title}
                      referrerPolicy="no-referrer"
                      className="h-44 w-full object-cover"
                    />
                  )}
                  <div className="p-4 space-y-2">
                    <div className="text-[13px] font-bold uppercase text-[#D92D20]">
                      {new Date(ev.event_date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <h3 className="text-[18px] font-bold text-[#050505]">{ev.title}</h3>
                    <p className="text-[14px] text-[#65676B]">{ev.description}</p>
                    <div className="flex items-center gap-2 text-[13px] text-[#65676B]">
                      <MapPin className="h-4 w-4 shrink-0" />
                      <span>{ev.location}</span>
                      <span>·</span>
                      <span className="tabular-nums">{ev.attendees_count} going</span>
                    </div>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => handleRsvp(ev.id)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#E7F3FF] py-2 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
                      >
                        <Check className="h-4 w-4" />
                        <span>Interested / Going</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mode === 'pages' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {pages.map((pg) => (
                <div key={pg.id} className="fb-card p-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(pg.owner_user_id)}
                    className="flex items-center gap-3 text-left min-w-0"
                  >
                    <Avatar src={pg.owner_avatar} name={pg.name} size={52} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-bold text-[16px] text-[#050505] truncate">
                        <span>{pg.name}</span>
                        {Boolean(pg.owner_verified) && <VerifiedBadge size={14} />}
                      </div>
                      <div className="text-[13px] text-[#65676B]">
                        {pg.category} · {Number(pg.followers_count || 0).toLocaleString()} followers
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenProfile(pg.owner_user_id)}
                    className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF] shrink-0"
                  >
                    Visit
                  </button>
                </div>
              ))}
            </div>
          )}

          {mode === 'marketplace' && (
            <div className="space-y-4">
              <div className="fb-card p-4">
                <h2 className="text-[18px] font-bold text-[#050505] mb-3">Freebook Stars Bundles</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { stars: 100, price: 1.99, label: 'Starter Pack' },
                    { stars: 500, price: 8.99, label: 'Supporter Pack' },
                    { stars: 1200, price: 19.99, label: 'Superfan Pack' },
                  ].map((pack) => (
                    <div key={pack.stars} className="rounded-lg border border-[#CED0D4] p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-[16px] font-bold text-[#050505]">
                          <Star className="h-5 w-5 fill-[#F7B125] text-[#F7B125]" />
                          <span className="tabular-nums">{pack.stars.toLocaleString()} Stars</span>
                        </div>
                        <p className="text-[13px] text-[#65676B]">{pack.label}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBuyStarsPack(pack.stars, pack.price)}
                        className="w-full rounded-md bg-[#0866FF] py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] tabular-nums"
                      >
                        Buy for ${pack.price.toFixed(2)}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="fb-card p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[18px] font-bold text-[#050505]">Creator Subscriptions & Virtual Gifts</h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('monetization')}
                    className="text-[14px] font-semibold text-[#0866FF] hover:underline"
                  >
                    Open Monetization Center
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {creators.map((c) => (
                    <div key={c.id} className="rounded-lg border border-[#CED0D4] p-3.5 flex items-center justify-between gap-3">
                      <button type="button" onClick={() => onOpenProfile(c.id)} className="flex items-center gap-3 text-left min-w-0">
                        <Avatar src={c.avatar_url} name={c.full_name} size={48} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 font-bold text-[15px] text-[#050505] truncate">
                            <span>{c.full_name}</span>
                            {Boolean(c.is_verified) && <VerifiedBadge size={14} />}
                          </div>
                          <div className="text-[13px] text-[#65676B] truncate">{c.category}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('monetization')}
                        className="rounded-md bg-[#E7F3FF] px-3 py-1.5 text-[13px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] shrink-0 tabular-nums"
                      >
                        ${Number(c.subscription_price_usd || 4.99).toFixed(2)}/mo
                      </button>
                    </div>
                  ))}
                </div>
                {gifts.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-[#CED0D4] flex flex-wrap gap-2 text-[13px] text-[#65676B]">
                    <span>Available post gifts:</span>
                    {gifts.map((g) => (
                      <span key={g.id} className="font-medium text-[#050505]">
                        {g.name_en} ({g.star_cost} ★)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
        </div>
      </div>
    </div>
  );
}
