import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  History,
  Activity,
  Tv,
  FileText,
  Store,
  Heart,
  MessageCircle,
  Users,
  Trash2,
  Share2,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { FbSidebarItem, formatRelativeTime } from './FbShared';
import { PostCard } from './PostCard';

export function SavedAndActivityView({
  mode,
  currentUser,
  onOpenProfile,
  onNavigate,
}: {
  mode: 'saved' | 'memories' | 'activity';
  currentUser: any;
  onOpenProfile: (userId: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const [savedFilter, setSavedFilter] = useState<'all' | 'posts' | 'videos' | 'marketplace'>('all');
  const [activityFilter, setActivityFilter] = useState<'all' | 'posts' | 'comments' | 'reactions' | 'saved' | 'connections' | 'marketplace'>('all');

  const [savedPosts, setSavedPosts] = useState<any[]>([]);
  const [savedListings, setSavedListings] = useState<any[]>([]);
  const [memoryPosts, setMemoryPosts] = useState<any[]>([]);
  const [memoryStats, setMemoryStats] = useState<any>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  async function loadData() {
    setLoading(true);
    try {
      if (mode === 'saved') {
        const res = await apiFetch('/api/saved');
        setSavedPosts(res.posts || []);
        setSavedListings(res.savedListings || []);
      } else if (mode === 'memories') {
        const res = await apiFetch('/api/memories');
        setMemoryPosts(res.posts || []);
        setMemoryStats(res.stats || null);
      } else {
        const res = await apiFetch('/api/activity');
        setActivities(res.activities || []);
      }
    } catch (err: any) {
      setFeedback(err?.message || 'Unable to load this section right now.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [mode]);

  async function handleUnsavePost(postId: string) {
    await apiFetch(`/api/posts/${postId}/save`, { method: 'POST' });
    setFeedback('Removed from Saved.');
    loadData();
  }

  async function handleUnsaveListing(listingId: string) {
    await apiFetch(`/api/marketplace/listings/${listingId}/save`, { method: 'POST' });
    setFeedback('Removed listing from Saved.');
    loadData();
  }

  async function handleShareMemory(postId: string) {
    await apiFetch(`/api/posts/${postId}/share`, {
      method: 'POST',
      body: JSON.stringify({ repostToFeed: true, caption: 'Looking back on this Freebook memory.' }),
    });
    setFeedback('Shared memory to your News Feed!');
  }

  const filteredSavedPosts = savedPosts.filter((p) => {
    if (savedFilter === 'marketplace') return false;
    if (savedFilter === 'videos') return p.media_type === 'video' || p.media_type === 'reel';
    if (savedFilter === 'posts') return p.media_type !== 'video' && p.media_type !== 'reel';
    return true;
  });

  const showSavedListings = savedFilter === 'all' || savedFilter === 'marketplace';
  const filteredActivities = activities.filter((a) => activityFilter === 'all' || a.category === activityFilter);

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-56px)] bg-[#F0F2F5]">
      {/* Consistent Left Sidebar */}
      <aside className="w-full lg:w-[300px] xl:w-[340px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:overflow-y-auto fb-scrollbar">
        <h1 className="text-[24px] font-bold text-[#050505] mb-3">
          {mode === 'saved' ? 'Saved' : mode === 'memories' ? 'Memories' : 'Activity log'}
        </h1>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar mb-3">
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem icon={Bookmark} label="Saved items" active={mode === 'saved'} onClick={() => onNavigate('saved')} />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem icon={History} label="Memories" active={mode === 'memories'} onClick={() => onNavigate('memories')} />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem icon={Activity} label="Recent activity" active={mode === 'activity'} onClick={() => onNavigate('activity')} />
          </div>
        </nav>

        <div className="border-t border-[#CED0D4] pt-3">
          {mode === 'saved' && (
            <div className="space-y-1">
              <div className="px-2 pb-1 text-[13px] font-semibold text-[#65676B]">Collections</div>
              {[
                { id: 'all', label: `All saved (${savedPosts.length + savedListings.length})`, icon: Bookmark },
                { id: 'posts', label: 'Posts & Articles', icon: FileText },
                { id: 'videos', label: 'Videos & Reels', icon: Tv },
                { id: 'marketplace', label: `Marketplace (${savedListings.length})`, icon: Store },
              ].map((col) => (
                <FbSidebarItem
                  key={col.id}
                  icon={col.icon}
                  label={col.label}
                  active={savedFilter === col.id}
                  onClick={() => setSavedFilter(col.id as any)}
                />
              ))}
            </div>
          )}

          {mode === 'memories' && memoryStats && (
            <div className="space-y-2 px-1">
              <div className="text-[13px] font-semibold text-[#65676B]">Your timeline summary</div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-[#F0F2F5] p-2.5">
                  <div className="text-[18px] font-bold text-[#050505] tabular-nums">{memoryStats.total_posts}</div>
                  <div className="text-[12px] text-[#65676B]">Posts</div>
                </div>
                <div className="rounded-lg bg-[#F0F2F5] p-2.5">
                  <div className="text-[18px] font-bold text-[#050505] tabular-nums">{memoryStats.total_reactions}</div>
                  <div className="text-[12px] text-[#65676B]">Reactions</div>
                </div>
              </div>
            </div>
          )}

          {mode === 'activity' && (
            <div className="space-y-1">
              <div className="px-2 pb-1 text-[13px] font-semibold text-[#65676B]">Filter activity</div>
              {[
                { id: 'all', label: 'All activity', icon: Activity },
                { id: 'posts', label: 'Your posts', icon: FileText },
                { id: 'comments', label: 'Comments', icon: MessageCircle },
                { id: 'reactions', label: 'Likes & reactions', icon: Heart },
                { id: 'saved', label: 'Saved items', icon: Bookmark },
                { id: 'connections', label: 'Groups & Events', icon: Users },
                { id: 'marketplace', label: 'Marketplace', icon: Store },
              ].map((flt) => (
                <FbSidebarItem
                  key={flt.id}
                  icon={flt.icon}
                  label={flt.label}
                  active={activityFilter === flt.id}
                  onClick={() => setActivityFilter(flt.id as any)}
                />
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 p-3 sm:p-6 pb-20">
        <div className="mx-auto max-w-[740px] space-y-4">
          {feedback && (
            <div className="fb-card flex items-center justify-between bg-[#E7F3FF] px-4 py-2.5 text-[14px] text-[#050505]">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback('')} className="font-semibold text-[#0866FF]">
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="fb-card h-36 animate-pulse bg-white" />
              ))}
            </div>
          ) : mode === 'saved' ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-bold text-[#050505]">All saved items</h2>
              </div>

              {showSavedListings && savedListings.length > 0 && (
                <div className="fb-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[17px] font-bold text-[#050505]">Saved Marketplace listings</h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('marketplace')}
                      className="text-[13px] font-semibold text-[#0866FF] hover:underline"
                    >
                      Browse Marketplace
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {savedListings.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#CED0D4] p-3"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate('marketplace')}
                          className="flex items-center gap-3 text-left min-w-0 flex-1"
                        >
                          <img
                            src={item.image_url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-16 w-20 shrink-0 rounded-lg object-cover bg-[#F0F2F5]"
                          />
                          <div className="min-w-0">
                            <div className="text-[15px] font-bold text-[#050505] truncate">{item.title}</div>
                            <div className="text-[14px] font-semibold text-[#0866FF] tabular-nums">
                              ${Number(item.price_usd).toLocaleString()}
                            </div>
                            <div className="text-[12px] text-[#65676B] truncate">
                              Saved from {item.seller_name} · {item.location}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onNavigate('marketplace')}
                            className="inline-flex items-center gap-1 rounded-md bg-[#E7F3FF] px-3 py-1.5 text-[13px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUnsaveListing(item.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {filteredSavedPosts.length === 0 && (!showSavedListings || savedListings.length === 0) ? (
                <div className="fb-card p-10 text-center space-y-2">
                  <Bookmark className="h-10 w-10 mx-auto text-[#65676B]" />
                  <h3 className="text-[18px] font-bold text-[#050505]">No saved items yet</h3>
                  <p className="text-[14px] text-[#65676B]">
                    Save posts, videos, and Marketplace listings to revisit them here anytime.
                  </p>
                </div>
              ) : (
                filteredSavedPosts.map((post) => (
                  <div key={post.id} className="space-y-1.5">
                    <div className="flex items-center justify-between px-2 text-[12px] text-[#65676B]">
                      <span>Saved {formatRelativeTime(post.saved_at)}</span>
                      <button
                        type="button"
                        onClick={() => handleUnsavePost(post.id)}
                        className="font-semibold text-[#0866FF] hover:underline"
                      >
                        Unsave
                      </button>
                    </div>
                    <PostCard
                      post={post}
                      currentUser={currentUser}
                      onRefresh={loadData}
                      onOpenProfile={onOpenProfile}
                      onNavigate={onNavigate}
                      onFeedback={setFeedback}
                    />
                  </div>
                ))
              )}
            </>
          ) : mode === 'memories' ? (
            <>
              <div className="fb-card overflow-hidden">
                <div className="bg-gradient-to-r from-[#0866FF] to-[#1877F2] px-5 py-6 text-white">
                  <div className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wide opacity-90">
                    <Sparkles className="h-4 w-4" />
                    <span>Memories on Freebook</span>
                  </div>
                  <h2 className="mt-1 text-[22px] font-bold">On This Timeline</h2>
                  <p className="mt-0.5 text-[14px] text-white/90">
                    Look back at the stories, studio updates, and milestones you&apos;ve shared.
                  </p>
                </div>
              </div>

              {memoryPosts.length === 0 ? (
                <div className="fb-card p-10 text-center text-[15px] text-[#65676B]">
                  Share your first post to start building Freebook Memories.
                </div>
              ) : (
                memoryPosts.map((post) => (
                  <div key={post.id} className="space-y-1.5">
                    <div className="flex items-center justify-between px-2 text-[13px] text-[#65676B]">
                      <span className="font-semibold text-[#050505]">
                        From {new Date(post.created_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleShareMemory(post.id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#0866FF] hover:underline"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share memory</span>
                      </button>
                    </div>
                    <PostCard
                      post={post}
                      currentUser={currentUser}
                      onRefresh={loadData}
                      onOpenProfile={onOpenProfile}
                      onNavigate={onNavigate}
                      onFeedback={setFeedback}
                    />
                  </div>
                ))
              )}
            </>
          ) : (
            /* RECENT ACTIVITY */
            <div className="fb-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[20px] font-bold text-[#050505]">Recent activity</h2>
                  <p className="text-[13px] text-[#65676B]">
                    Your posts, comments, reactions, saved items, and community updates.
                  </p>
                </div>
              </div>

              {filteredActivities.length === 0 ? (
                <div className="py-10 text-center text-[14px] text-[#65676B]">
                  No activity recorded in this category yet.
                </div>
              ) : (
                <div className="divide-y divide-[#CED0D4]/60">
                  {filteredActivities.map((act) => (
                    <div key={act.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-semibold text-[#050505]">{act.title}</div>
                        {act.detail && (
                          <p className="mt-0.5 text-[13px] text-[#65676B] line-clamp-1">{act.detail}</p>
                        )}
                        <div className="mt-0.5 text-[12px] text-[#65676B]">
                          {formatRelativeTime(act.created_at)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (act.targetTab === 'profile') onOpenProfile(currentUser.id);
                          else onNavigate(act.targetTab);
                        }}
                        className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF] shrink-0"
                      >
                        View
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
