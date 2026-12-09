import React, { useEffect, useState } from 'react';
import {
  Search,
  Users,
  FileText,
  Tv,
  Store,
  Flag,
  LayoutGrid,
  Calendar,
  SlidersHorizontal,
  MapPin,
  MessageCircle,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, VerifiedBadge } from './FbShared';
import { PostCard } from './PostCard';

const SEARCH_TYPES = [
  { id: 'all', label: 'All', icon: Search },
  { id: 'posts', label: 'Posts', icon: FileText },
  { id: 'people', label: 'People', icon: Users },
  { id: 'videos', label: 'Videos', icon: Tv },
  { id: 'marketplace', label: 'Marketplace', icon: Store },
  { id: 'pages', label: 'Pages', icon: Flag },
  { id: 'groups', label: 'Groups', icon: LayoutGrid },
  { id: 'events', label: 'Events', icon: Calendar },
] as const;

export function SearchResultsView({
  query,
  currentUser,
  onQueryChange,
  onOpenProfile,
  onOpenMessenger,
  onNavigate,
}: {
  query: string;
  currentUser: any;
  onQueryChange: (q: string) => void;
  onOpenProfile: (userId: string) => void;
  onOpenMessenger: (peerId?: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [locationFilter, setLocationFilter] = useState('');
  const [sortBy, setSortBy] = useState<'relevance' | 'recent'>('relevance');
  const [results, setResults] = useState<any>({
    users: [],
    posts: [],
    pages: [],
    groups: [],
    events: [],
    marketplace: [],
  });
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function runSearch() {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ users: [], posts: [], pages: [], groups: [], events: [], marketplace: [] });
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('q', trimmed);
      params.set('type', typeFilter);
      if (verifiedOnly) params.set('verifiedOnly', 'true');
      if (locationFilter.trim()) params.set('location', locationFilter.trim());
      params.set('sort', sortBy);

      const res = await apiFetch(`/api/search?${params.toString()}`);
      setResults({
        users: res.users || [],
        posts: res.posts || [],
        pages: res.pages || [],
        groups: res.groups || [],
        events: res.events || [],
        marketplace: res.marketplace || [],
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      runSearch();
    }, 150);
    return () => clearTimeout(timer);
  }, [query, typeFilter, verifiedOnly, locationFilter, sortBy]);

  const totalMatches =
    (results.users?.length || 0) +
    (results.posts?.length || 0) +
    (results.pages?.length || 0) +
    (results.groups?.length || 0) +
    (results.events?.length || 0) +
    (results.marketplace?.length || 0);

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-56px)] bg-[#F0F2F5]">
      {/* Left Search Filters Sidebar */}
      <aside className="w-full lg:w-[320px] xl:w-[360px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:overflow-y-auto fb-scrollbar">
        <h1 className="text-[24px] font-bold text-[#050505]">Search results</h1>
        {query.trim() && (
          <p className="text-[13px] text-[#65676B] mb-3 truncate">Showing results for “{query.trim()}”</p>
        )}

        <div className="relative mb-3 lg:hidden">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#65676B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search Freebook"
            className="h-9 w-full rounded-full bg-[#F0F2F5] pl-9 pr-8 text-[14px] text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65676B]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="text-[15px] font-semibold text-[#050505] mb-1.5">Filters</div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
          {SEARCH_TYPES.map((tItem) => (
            <div key={tItem.id} className="shrink-0 lg:w-full">
              <FbSidebarItem
                icon={tItem.icon}
                label={tItem.label}
                active={typeFilter === tItem.id}
                onClick={() => setTypeFilter(tItem.id)}
              />
            </div>
          ))}
        </nav>

        <div className="my-3 border-t border-[#CED0D4]" />

        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#050505]">
            <SlidersHorizontal className="h-4 w-4 text-[#65676B]" />
            <span>Refine results</span>
          </div>

          <label className="flex items-center justify-between gap-2 text-[14px] text-[#050505] cursor-pointer">
            <span>Verified accounts & pages</span>
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="h-4 w-4 accent-[#0866FF]"
            />
          </label>

          <div>
            <label className="block text-[12px] font-semibold text-[#65676B] mb-1">Location</label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#65676B]" />
              <input
                type="text"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                placeholder="City (e.g. Dhaka, Los Angeles)"
                className="w-full rounded-md bg-[#F0F2F5] pl-8 pr-3 py-1.5 text-[13px] text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#65676B] mb-1">Sort posts by</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="w-full rounded-md bg-[#F0F2F5] px-2.5 py-1.5 text-[13px] font-medium text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
            >
              <option value="relevance">Top matches</option>
              <option value="recent">Most recent</option>
            </select>
          </div>
        </div>
      </aside>

      {/* Results Column */}
      <div className="flex-1 min-w-0 p-3 sm:p-6 pb-20">
        <div className="mx-auto max-w-[720px] space-y-4">
          {feedback && (
            <div className="fb-card flex items-center justify-between bg-[#E7F3FF] px-4 py-2.5 text-[14px] text-[#050505]">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback('')} className="font-semibold text-[#0866FF]">
                Dismiss
              </button>
            </div>
          )}

          {!query.trim() ? (
            <div className="fb-card p-10 text-center space-y-2">
              <Search className="h-10 w-10 mx-auto text-[#65676B]" />
              <h2 className="text-[18px] font-bold text-[#050505]">Search Freebook</h2>
              <p className="text-[14px] text-[#65676B]">
                Type a name, topic, video, product, page, group, or event in the search bar above.
              </p>
            </div>
          ) : loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="fb-card h-32 animate-pulse bg-white" />
              ))}
            </div>
          ) : totalMatches === 0 ? (
            <div className="fb-card p-10 text-center space-y-2">
              <Search className="h-10 w-10 mx-auto text-[#65676B]" />
              <h2 className="text-[18px] font-bold text-[#050505]">No results found</h2>
              <p className="text-[14px] text-[#65676B]">
                We couldn&apos;t find anything matching “{query}”. Try different keywords or clear your filters.
              </p>
            </div>
          ) : (
            <>
              {/* People Results */}
              {results.users?.length > 0 && (
                <section className="fb-card p-4 space-y-3">
                  <h2 className="text-[18px] font-bold text-[#050505]">People</h2>
                  <div className="space-y-2.5">
                    {results.users.map((u: any) => (
                      <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg p-1.5 hover:bg-[#F2F2F2]">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.id)}
                          className="flex items-center gap-3 text-left min-w-0 flex-1"
                        >
                          <Avatar src={u.avatar_url} name={u.full_name} size={56} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-bold text-[16px] text-[#050505] truncate">
                              <span>{u.full_name}</span>
                              {Boolean(u.is_verified) && <VerifiedBadge size={14} />}
                            </div>
                            <div className="text-[13px] text-[#65676B] truncate">
                              {[u.work, u.city].filter(Boolean).join(' · ') || `@${u.username}`}
                            </div>
                            <div className="text-[12px] text-[#65676B] tabular-nums">
                              {Number(u.followers_count || 0).toLocaleString()} followers
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => onOpenMessenger(u.id)}
                              className="rounded-md bg-[#E7F3FF] px-3 py-1.5 text-[13px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] inline-flex items-center gap-1"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Message</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenProfile(u.id)}
                            className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                          >
                            View profile
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Marketplace Results */}
              {results.marketplace?.length > 0 && (
                <section className="fb-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[18px] font-bold text-[#050505]">Marketplace</h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('marketplace')}
                      className="text-[14px] font-semibold text-[#0866FF] hover:underline"
                    >
                      Open Marketplace
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {results.marketplace.map((m: any) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onNavigate('marketplace')}
                        className="text-left group"
                      >
                        <div className="aspect-[4/3] overflow-hidden rounded-lg bg-[#F0F2F5]">
                          <img
                            src={m.image_url}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform"
                          />
                        </div>
                        <div className="pt-1.5">
                          <div className="text-[15px] font-bold text-[#050505] tabular-nums">
                            ${Number(m.price_usd).toLocaleString()}
                          </div>
                          <div className="text-[13px] text-[#050505] truncate">{m.title}</div>
                          <div className="text-[12px] text-[#65676B] truncate">{m.location}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Pages & Groups & Events */}
              {(results.pages?.length > 0 || results.groups?.length > 0 || results.events?.length > 0) && (
                <section className="fb-card p-4 space-y-3">
                  <h2 className="text-[18px] font-bold text-[#050505]">Pages, Groups & Events</h2>
                  <div className="space-y-2">
                    {results.pages?.map((pg: any) => (
                      <div key={pg.id} className="flex items-center justify-between gap-3 rounded-lg p-2 hover:bg-[#F2F2F2]">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar src={pg.avatar_url} name={pg.name} size={46} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-bold text-[15px] text-[#050505] truncate">
                              <span>{pg.name}</span>
                              {Boolean(pg.is_verified) && <VerifiedBadge size={14} />}
                            </div>
                            <div className="text-[13px] text-[#65676B] truncate">
                              Page · {pg.category} · {Number(pg.followers_count || 0).toLocaleString()} followers
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('pages')}
                          className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF] shrink-0"
                        >
                          Visit Page
                        </button>
                      </div>
                    ))}

                    {results.groups?.map((g: any) => (
                      <div key={g.id} className="flex items-center justify-between gap-3 rounded-lg p-2 hover:bg-[#F2F2F2]">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#E7F3FF] flex items-center justify-center">
                            {g.cover_url ? (
                              <img src={g.cover_url} alt={g.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                            ) : (
                              <LayoutGrid className="h-5 w-5 text-[#0866FF]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[15px] text-[#050505] truncate">{g.name}</div>
                            <div className="text-[13px] text-[#65676B] capitalize">
                              Group · {g.privacy} · {Number(g.members_count || 0).toLocaleString()} members
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('groups')}
                          className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF] shrink-0"
                        >
                          Open Group
                        </button>
                      </div>
                    ))}

                    {results.events?.map((ev: any) => (
                      <div key={ev.id} className="flex items-center justify-between gap-3 rounded-lg p-2 hover:bg-[#F2F2F2]">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#E7F3FF] flex items-center justify-center">
                            {ev.cover_url ? (
                              <img src={ev.cover_url} alt={ev.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                            ) : (
                              <Calendar className="h-5 w-5 text-[#D92D20]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[15px] text-[#050505] truncate">{ev.title}</div>
                            <div className="text-[13px] text-[#65676B] truncate">
                              Event · {ev.event_date} · {ev.location}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('events')}
                          className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF] shrink-0"
                        >
                          View Event
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Matching Posts & Videos */}
              {results.posts?.length > 0 && (
                <section className="space-y-4">
                  <h2 className="px-1 text-[18px] font-bold text-[#050505]">
                    {typeFilter === 'videos' ? 'Videos' : 'Posts'}
                  </h2>
                  {results.posts.map((post: any) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      currentUser={currentUser}
                      onRefresh={runSearch}
                      onOpenProfile={onOpenProfile}
                      onNavigate={onNavigate}
                      onFeedback={setFeedback}
                    />
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
