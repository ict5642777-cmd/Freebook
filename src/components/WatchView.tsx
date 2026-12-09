import React, { useEffect, useRef, useState } from 'react';
import {
  Tv,
  Radio,
  Film,
  Clapperboard,
  Bookmark,
  BookmarkCheck,
  Search,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  ThumbsUp,
  MessageCircle,
  Share2,
  MoreHorizontal,
  Globe,
  Send,
  Plus,
  X,
  ArrowLeft,
  Copy,
  Gift,
  Flag,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  Avatar,
  FbSidebarItem,
  REACTIONS,
  ReactionBadgeIcon,
  VerifiedBadge,
  formatRelativeTime,
  getReactionMeta,
} from './FbShared';

function isDirectVideoFile(url?: string | null) {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

function formatTimecode(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

function WatchVideoPlayer({
  post,
  theater = false,
  onToggleTheater,
  onRecordView,
}: {
  post: any;
  theater?: boolean;
  onToggleTheater?: () => void;
  onRecordView: (postId: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.25 | 1.5 | 2>(1);
  const [duration, setDuration] = useState(post.media_type === 'reel' ? 45 : 165);
  const [currentTime, setCurrentTime] = useState(0);
  const [viewSent, setViewSent] = useState(false);
  const [brokenMedia, setBrokenMedia] = useState(false);

  const directVideo = isDirectVideoFile(post.media_url);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setViewSent(false);
    setBrokenMedia(false);
  }, [post.id]);

  // Simulated timer for image-poster creator videos
  useEffect(() => {
    if (!playing || directVideo) return;
    const id = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + speed;
        if (next >= duration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing, directVideo, speed, duration]);

  function handlePlayPause() {
    if (!viewSent) {
      setViewSent(true);
      onRecordView(post.id);
    }
    if (directVideo && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setPlaying(true);
      } else {
        videoRef.current.pause();
        setPlaying(false);
      }
      return;
    }
    setPlaying((p) => !p);
  }

  function handleCycleSpeed() {
    const order: Array<1 | 1.25 | 1.5 | 2> = [1, 1.25, 1.5, 2];
    const next = order[(order.indexOf(speed) + 1) % order.length];
    setSpeed(next);
    if (directVideo && videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  }

  function handleSeek(val: number) {
    setCurrentTime(val);
    if (directVideo && videoRef.current) {
      videoRef.current.currentTime = val;
    }
  }

  const heightClass = theater
    ? 'h-[320px] sm:h-[460px] lg:h-[520px]'
    : post.media_type === 'reel'
    ? 'h-[400px] sm:h-[480px]'
    : 'h-[260px] sm:h-[380px]';

  return (
    <div className={`relative w-full overflow-hidden bg-black select-none group ${heightClass}`}>
      {post.media_url && !brokenMedia ? (
        directVideo ? (
          <video
            ref={videoRef}
            src={post.media_url}
            muted={muted}
            playsInline
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 120)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setPlaying(false)}
            onClick={handlePlayPause}
            className="h-full w-full object-contain cursor-pointer"
          />
        ) : (
          <img
            src={post.media_url}
            alt={post.content?.slice(0, 60) || 'Freebook video'}
            referrerPolicy="no-referrer"
            onError={() => setBrokenMedia(true)}
            onClick={handlePlayPause}
            className={`h-full w-full cursor-pointer transition-transform duration-700 ${
              theater ? 'object-contain' : 'object-cover'
            } ${playing ? 'scale-[1.015] opacity-95' : 'opacity-85'}`}
          />
        )
      ) : (
        <div
          onClick={handlePlayPause}
          className="flex h-full w-full cursor-pointer flex-col items-center justify-center bg-gradient-to-br from-[#1C1E21] via-[#242526] to-[#18191A] text-white p-6 text-center"
        >
          <Tv className="h-12 w-12 text-[#0866FF] mb-2" />
          <p className="max-w-md text-[15px] text-white/85 line-clamp-3">{post.content}</p>
        </div>
      )}

      {/* Top left Live / Reel / HD badge */}
      <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
        {post.media_type === 'reel' && (
          <span className="rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
            Reel
          </span>
        )}
        {playing && (
          <span className="rounded bg-[#0866FF] px-2 py-0.5 text-[11px] font-semibold text-white">
            Playing
          </span>
        )}
      </div>

      {/* Center Play Overlay when paused */}
      {!playing && (
        <button
          type="button"
          onClick={handlePlayPause}
          aria-label="Play video"
          className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/30"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/65 text-white ring-2 ring-white/90 shadow-xl transition-transform group-hover:scale-105">
            <Play className="ml-1 h-8 w-8 fill-white text-white" />
          </span>
        </button>
      )}

      {/* Bottom Facebook Watch Control Bar */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pt-8 pb-2.5 text-white">
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.floor(duration))}
          value={Math.floor(currentTime)}
          onChange={(e) => handleSeek(Number(e.target.value))}
          aria-label="Seek video"
          className="mb-2 h-1 w-full cursor-pointer accent-[#0866FF]"
        />
        <div className="flex items-center justify-between gap-2 text-[12px] font-medium">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handlePlayPause}
              aria-label={playing ? 'Pause' : 'Play'}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15"
            >
              {playing ? <Pause className="h-4 w-4 fill-white" /> : <Play className="h-4 w-4 fill-white" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setMuted((m) => !m);
                if (directVideo && videoRef.current) videoRef.current.muted = !muted;
              }}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <span className="tabular-nums text-white/90">
              {formatTimecode(currentTime)} / {formatTimecode(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCycleSpeed}
              className="rounded px-2 py-1 text-[12px] font-semibold hover:bg-white/15 tabular-nums"
              title="Playback speed"
            >
              {speed}x
            </button>
            {onToggleTheater && (
              <button
                type="button"
                onClick={onToggleTheater}
                aria-label={theater ? 'Exit theater mode' : 'Open theater player'}
                title={theater ? 'Back to feed' : 'Theater player'}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15"
              >
                {theater ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WatchView({
  currentUser,
  onOpenProfile,
  onNavigate,
}: {
  currentUser: any;
  onOpenProfile: (userId: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const [section, setSection] = useState<'home' | 'live' | 'reels' | 'shows' | 'saved'>('home');
  const [videos, setVideos] = useState<any[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [followedIds, setFollowedIds] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [selectedAuthorId, setSelectedAuthorId] = useState<string | null>(null);
  const [theaterPostId, setTheaterPostId] = useState<string | null>(null);
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [openTrayId, setOpenTrayId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  // Upload Video Modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [newContent, setNewContent] = useState('');
  const [newMediaType, setNewMediaType] = useState<'video' | 'reel'>('video');
  const [newMediaUrl, setNewMediaUrl] = useState('/src/assets/images/cover_creator_studio_1796709436030.jpg');
  const [uploading, setUploading] = useState(false);

  async function loadVideos() {
    setLoading(true);
    try {
      const [feedRes, savedRes] = await Promise.all([apiFetch('/api/feed'), apiFetch('/api/saved')]);
      const allPosts = feedRes.posts || [];
      const vidPosts = allPosts.filter((p: any) => p.media_type === 'video' || p.media_type === 'reel');
      setVideos(vidPosts);
      setSavedIds(new Set((savedRes.posts || []).map((p: any) => p.id)));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadVideos();
  }, []);

  async function handleReact(postId: string, reactionType: string) {
    setOpenTrayId(null);
    await apiFetch(`/api/posts/${postId}/react`, {
      method: 'POST',
      body: JSON.stringify({ reactionType }),
    });
    await loadVideos();
  }

  async function handleCommentSubmit(e: React.FormEvent, postId: string) {
    e.preventDefault();
    const text = (commentInputs[postId] || '').trim();
    if (!text) return;
    await apiFetch(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: text }),
    });
    setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    setExpandedComments((prev) => ({ ...prev, [postId]: true }));
    await loadVideos();
  }

  async function handleShare(post: any) {
    await apiFetch(`/api/posts/${post.id}/share`, {
      method: 'POST',
      body: JSON.stringify({ caption: `Shared video from ${post.author_name}` }),
    });
    setFeedback(`Shared ${post.author_name}'s video to your timeline.`);
    await loadVideos();
  }

  async function handleSaveToggle(postId: string) {
    setOpenMenuId(null);
    const res = await apiFetch(`/api/posts/${postId}/save`, { method: 'POST' });
    setFeedback(res.saved ? 'Video saved to your Saved videos.' : 'Removed from Saved videos.');
    await loadVideos();
  }

  async function handleFollowCreator(authorId: string, authorName: string) {
    if (authorId === currentUser.id) return;
    const res = await apiFetch(`/api/users/${authorId}/follow`, { method: 'POST' });
    setFollowedIds((prev) => ({ ...prev, [authorId]: Boolean(res.following) }));
    setFeedback(res.following ? `Following ${authorName}.` : `Unfollowed ${authorName}.`);
  }

  async function handleRecordView(postId: string) {
    try {
      await apiFetch(`/api/posts/${postId}/view`, {
        method: 'POST',
        body: JSON.stringify({ watchSeconds: 15 }),
      });
      setVideos((prev) =>
        prev.map((v) =>
          v.id === postId ? { ...v, views_count: Number(v.views_count || 0) + 1 } : v
        )
      );
    } catch {
      // ignore non-fatal tracking error
    }
  }

  async function handleUploadVideo(e: React.FormEvent) {
    e.preventDefault();
    if (!newContent.trim()) return;
    setUploading(true);
    try {
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          content: newContent.trim(),
          mediaType: newMediaType,
          mediaUrl: newMediaUrl.trim() || undefined,
          audience: 'public',
          status: 'published',
        }),
      });
      setNewContent('');
      setUploadOpen(false);
      setFeedback(`Published your ${newMediaType} to Freebook Video.`);
      await loadVideos();
    } finally {
      setUploading(false);
    }
  }

  // Unique video creators for sidebar quick list
  const uniqueCreators = Array.from(
    new Map(
      videos.map((v) => [
        v.author_id,
        {
          id: v.author_id,
          name: v.author_name,
          avatar: v.author_avatar,
          verified: v.author_verified,
        },
      ])
    ).values()
  );

  const filteredVideos = videos.filter((v) => {
    if (section === 'reels' && v.media_type !== 'reel') return false;
    if (section === 'shows' && !v.page_name) return false;
    if (section === 'saved' && !v.is_saved && !savedIds.has(v.id)) return false;
    if (section === 'live' && v.media_type !== 'video') return false;
    if (selectedAuthorId && v.author_id !== selectedAuthorId) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        v.content?.toLowerCase().includes(q) ||
        v.author_name?.toLowerCase().includes(q) ||
        v.page_name?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const theaterPost = theaterPostId ? videos.find((v) => v.id === theaterPostId) || null : null;
  const recommendedVideos = videos.filter((v) => v.id !== theaterPostId);

  const sidebarTabs = [
    { id: 'home', label: 'Home', icon: Tv },
    { id: 'live', label: 'Live', icon: Radio },
    { id: 'reels', label: 'Reels', icon: Film },
    { id: 'shows', label: 'Shows', icon: Clapperboard },
    { id: 'saved', label: 'Saved videos', icon: Bookmark },
  ] as const;

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-56px)]">
      {openMenuId && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setOpenMenuId(null)}
          aria-hidden="true"
        />
      )}

      {/* FACEBOOK WATCH LEFT SIDEBAR */}
      <aside className="w-full md:w-[300px] lg:w-[340px] shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#CED0D4] p-3 sm:p-4 md:sticky md:top-14 md:h-[calc(100vh-56px)] md:overflow-y-auto fb-scrollbar">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-[24px] font-bold text-[#050505]">Video</h1>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
          >
            <Plus className="h-4 w-4" />
            <span>Post video</span>
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#65676B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search videos"
            className="w-full rounded-full bg-[#F0F2F5] py-2 pl-9 pr-8 text-[14px] text-[#050505] placeholder-[#65676B] outline-none focus:ring-1 focus:ring-[#0866FF]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-2 rounded-full p-0.5 text-[#65676B] hover:bg-[#E4E6EB]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
          {sidebarTabs.map((tab) => (
            <div key={tab.id} className="shrink-0 md:w-full">
              <FbSidebarItem
                icon={tab.icon}
                label={tab.label}
                active={section === tab.id && !selectedAuthorId}
                onClick={() => {
                  setSection(tab.id);
                  setSelectedAuthorId(null);
                  setTheaterPostId(null);
                }}
              />
            </div>
          ))}
        </nav>

        {uniqueCreators.length > 0 && (
          <div className="hidden md:block mt-4 border-t border-[#CED0D4] pt-3 space-y-1">
            <div className="px-2 pb-1 text-[15px] font-semibold text-[#65676B]">
              Creators you watch
            </div>
            {uniqueCreators.map((c: any) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedAuthorId(selectedAuthorId === c.id ? null : c.id);
                  setTheaterPostId(null);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${
                  selectedAuthorId === c.id ? 'bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
                }`}
              >
                <Avatar src={c.avatar} name={c.name} size={36} />
                <div className="min-w-0 flex items-center gap-1">
                  <span
                    className={`truncate text-[14px] font-semibold ${
                      selectedAuthorId === c.id ? 'text-[#0866FF]' : 'text-[#050505]'
                    }`}
                  >
                    {c.name}
                  </span>
                  {Boolean(c.verified) && <VerifiedBadge size={13} />}
                </div>
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* MAIN WATCH WORKSPACE */}
      <div className="flex-1 p-0 sm:p-5 lg:p-6 pb-24">
        <div className="mx-auto max-w-[1120px] space-y-4">
          {feedback && (
            <div className="fb-card px-4 py-2.5 flex items-center justify-between text-[14px] font-medium text-[#0866FF] bg-[#E7F3FF]">
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback('')}
                className="font-semibold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid gap-5 xl:grid-cols-12">
              <div className="xl:col-span-8 space-y-4">
                {[1, 2].map((n) => (
                  <div key={n} className="fb-card h-96 animate-pulse" />
                ))}
              </div>
              <div className="xl:col-span-4 fb-card h-80 animate-pulse" />
            </div>
          ) : theaterPost ? (
            /* THEATER PLAYER MODE */
            <div className="space-y-5">
              <div className="flex items-center justify-between px-3 sm:px-0">
                <button
                  type="button"
                  onClick={() => setTheaterPostId(null)}
                  className="fb-btn-secondary flex items-center gap-2 px-3.5 py-2 text-[14px]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to Video Feed</span>
                </button>
                <span className="text-[13px] font-medium text-[#65676B] tabular-nums">
                  {Number(theaterPost.views_count || 0).toLocaleString()} views
                </span>
              </div>

              <div className="fb-card overflow-hidden grid lg:grid-cols-12">
                {/* Left Theater Video Stage */}
                <div className="lg:col-span-8 bg-black flex items-center">
                  <WatchVideoPlayer
                    post={theaterPost}
                    theater
                    onToggleTheater={() => setTheaterPostId(null)}
                    onRecordView={handleRecordView}
                  />
                </div>

                {/* Right Video Details, Reactions & Comments */}
                <div className="lg:col-span-4 bg-white border-t lg:border-t-0 lg:border-l border-[#CED0D4] flex flex-col max-h-[560px]">
                  <div className="p-4 border-b border-[#E4E6EB] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(theaterPost.author_id)}
                        className="flex items-center gap-2.5 text-left min-w-0"
                      >
                        <Avatar
                          src={theaterPost.author_avatar}
                          name={theaterPost.author_name}
                          size={40}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-[15px] font-semibold text-[#050505] hover:underline truncate">
                            <span>{theaterPost.author_name}</span>
                            {Boolean(theaterPost.author_verified) && <VerifiedBadge size={14} />}
                          </div>
                          <div className="text-[12px] text-[#65676B] flex items-center gap-1">
                            <span>{formatRelativeTime(theaterPost.created_at)}</span>
                            <span aria-hidden="true">·</span>
                            <Globe className="h-3 w-3" />
                          </div>
                        </div>
                      </button>

                      {theaterPost.author_id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() =>
                            handleFollowCreator(theaterPost.author_id, theaterPost.author_name)
                          }
                          className="text-[13px] font-semibold text-[#0866FF] hover:underline shrink-0"
                        >
                          {followedIds[theaterPost.author_id] ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </div>

                    <p className="text-[14px] leading-snug text-[#050505]">
                      {theaterPost.content}
                    </p>

                    {/* Reactions & Counts */}
                    <div className="flex items-center justify-between text-[13px] text-[#65676B] pt-1">
                      <div className="flex items-center gap-1.5">
                        <div className="flex -space-x-1">
                          <ReactionBadgeIcon type="like" size={18} />
                          <ReactionBadgeIcon type="love" size={18} />
                        </div>
                        <span className="tabular-nums">
                          {Number(theaterPost.reactions_count || 0).toLocaleString()}
                        </span>
                      </div>
                      <span className="tabular-nums">
                        {Number(theaterPost.comments_count || 0)} comments ·{' '}
                        {Number(theaterPost.shares_count || 0)} shares
                      </span>
                    </div>

                    {/* Theater Action Buttons */}
                    <div className="relative border-t border-[#E4E6EB] pt-1.5 grid grid-cols-3 gap-1">
                      <div
                        className="relative"
                        onMouseEnter={() => setOpenTrayId(`theater_${theaterPost.id}`)}
                        onMouseLeave={() => setOpenTrayId(null)}
                      >
                        {openTrayId === `theater_${theaterPost.id}` && (
                          <div className="absolute bottom-full left-0 z-30 mb-1 flex items-center gap-1 rounded-full border border-[#E4E6EB] bg-white px-2 py-1.5 shadow-xl">
                            {REACTIONS.map((r) => (
                              <button
                                key={r.key}
                                type="button"
                                title={r.label}
                                onClick={() => handleReact(theaterPost.id, r.key)}
                                className="flex h-8 w-8 items-center justify-center rounded-full text-xl transition-transform hover:scale-125"
                              >
                                {r.emoji}
                              </button>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleReact(theaterPost.id, theaterPost.viewer_reaction || 'like')
                          }
                          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md text-[14px] font-semibold hover:bg-[#F2F2F2]"
                          style={{
                            color: theaterPost.viewer_reaction
                              ? getReactionMeta(theaterPost.viewer_reaction).color
                              : '#65676B',
                          }}
                        >
                          {theaterPost.viewer_reaction ? (
                            <>
                              <span>{getReactionMeta(theaterPost.viewer_reaction).emoji}</span>
                              <span>{getReactionMeta(theaterPost.viewer_reaction).label}</span>
                            </>
                          ) : (
                            <>
                              <ThumbsUp className="h-4 w-4" />
                              <span>Like</span>
                            </>
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          document.getElementById(`theater-comment-${theaterPost.id}`)?.focus()
                        }
                        className="flex h-9 items-center justify-center gap-1.5 rounded-md text-[14px] font-semibold text-[#65676B] hover:bg-[#F2F2F2]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Comment</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(theaterPost)}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-md text-[14px] font-semibold text-[#65676B] hover:bg-[#F2F2F2]"
                      >
                        <Share2 className="h-4 w-4" />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {/* Theater Comments List */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 fb-scrollbar">
                    {(theaterPost.comments || []).length === 0 ? (
                      <p className="py-6 text-center text-[13px] text-[#65676B]">
                        No comments yet. Start the conversation!
                      </p>
                    ) : (
                      (theaterPost.comments || []).map((c: any) => (
                        <div key={c.id} className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(c.user_id)}
                            className="shrink-0 mt-0.5"
                          >
                            <Avatar src={c.author_avatar} name={c.author_name} size={32} />
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="inline-block rounded-2xl bg-[#F0F2F5] px-3 py-2">
                              <button
                                type="button"
                                onClick={() => onOpenProfile(c.user_id)}
                                className="block text-[13px] font-semibold text-[#050505] hover:underline text-left"
                              >
                                {c.author_name}
                              </button>
                              <p className="text-[14px] text-[#050505]">{c.body}</p>
                            </div>
                            <div className="mt-1 px-2 text-[11px] text-[#65676B]">
                              {formatRelativeTime(c.created_at)}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Theater Comment Composer */}
                  <form
                    onSubmit={(e) => handleCommentSubmit(e, theaterPost.id)}
                    className="border-t border-[#CED0D4] p-3 flex items-center gap-2"
                  >
                    <Avatar
                      src={currentUser.avatar_url}
                      name={currentUser.full_name}
                      size={32}
                    />
                    <div className="flex flex-1 items-center rounded-full bg-[#F0F2F5] px-3 py-1.5">
                      <input
                        id={`theater-comment-${theaterPost.id}`}
                        type="text"
                        value={commentInputs[theaterPost.id] || ''}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({
                            ...prev,
                            [theaterPost.id]: e.target.value,
                          }))
                        }
                        placeholder="Write a comment..."
                        className="w-full bg-transparent text-[14px] text-[#050505] placeholder-[#65676B] outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!(commentInputs[theaterPost.id] || '').trim()}
                        className="ml-1 text-[#0866FF] disabled:text-[#BCC0C4]"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Up Next Recommended Videos */}
              {recommendedVideos.length > 0 && (
                <div className="space-y-3 px-3 sm:px-0">
                  <h2 className="text-[18px] font-bold text-[#050505]">Up next</h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {recommendedVideos.map((rv) => (
                      <button
                        key={rv.id}
                        type="button"
                        onClick={() => setTheaterPostId(rv.id)}
                        className="fb-card overflow-hidden text-left group flex flex-col"
                      >
                        <div className="relative h-40 w-full bg-black overflow-hidden">
                          {rv.media_url ? (
                            <img
                              src={rv.media_url}
                              alt={rv.content?.slice(0, 40) || 'Recommended video'}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-200"
                            />
                          ) : (
                            <div className="h-full w-full bg-[#242526]" />
                          )}
                          <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                            {rv.media_type === 'reel' ? '0:45' : '2:45'}
                          </span>
                        </div>
                        <div className="p-3 space-y-1">
                          <div className="text-[14px] font-semibold text-[#050505] line-clamp-2">
                            {rv.content}
                          </div>
                          <div className="text-[12px] text-[#65676B]">
                            {rv.author_name} · {Number(rv.views_count || 0).toLocaleString()} views
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* VIDEO FEED + RIGHT RECOMMENDATIONS RAIL */
            <div className="grid gap-5 xl:grid-cols-12 items-start">
              {/* Center Video Feed */}
              <div className="xl:col-span-8 space-y-4">
                {filteredVideos.length === 0 ? (
                  <div className="fb-card p-10 text-center space-y-3">
                    <Tv className="mx-auto h-10 w-10 text-[#65676B]" />
                    <div className="text-[17px] font-semibold text-[#050505]">
                      No videos found in this view
                    </div>
                    <p className="text-[14px] text-[#65676B]">
                      Try another filter or share a new video or reel to Freebook Watch.
                    </p>
                    <button
                      type="button"
                      onClick={() => setUploadOpen(true)}
                      className="fb-btn-primary px-4 py-2 text-[14px]"
                    >
                      Post a video
                    </button>
                  </div>
                ) : (
                  filteredVideos.map((post) => {
                    const reactionMeta = post.viewer_reaction
                      ? getReactionMeta(post.viewer_reaction)
                      : null;
                    const comments = post.comments || [];
                    const showComments = Boolean(expandedComments[post.id]) || comments.length > 0;
                    const isSaved = Boolean(post.is_saved) || savedIds.has(post.id);

                    return (
                      <article key={post.id} className="fb-card overflow-visible">
                        {/* Video Post Header */}
                        <div className="flex items-start justify-between px-4 pt-3.5 pb-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(post.author_id)}
                              className="shrink-0"
                            >
                              <Avatar
                                src={post.author_avatar}
                                name={post.author_name}
                                size={40}
                              />
                            </button>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[15px]">
                                <button
                                  type="button"
                                  onClick={() => onOpenProfile(post.author_id)}
                                  className="font-semibold text-[#050505] hover:underline"
                                >
                                  {post.author_name}
                                </button>
                                {Boolean(post.author_verified) && <VerifiedBadge size={14} />}
                                {post.author_id !== currentUser.id && (
                                  <>
                                    <span className="text-[#65676B]" aria-hidden="true">
                                      ·
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleFollowCreator(post.author_id, post.author_name)
                                      }
                                      className="font-semibold text-[#0866FF] hover:underline text-[14px]"
                                    >
                                      {followedIds[post.author_id] ? 'Following' : 'Follow'}
                                    </button>
                                  </>
                                )}
                              </div>
                              <div className="flex items-center gap-1 text-[13px] text-[#65676B]">
                                <span>{formatRelativeTime(post.created_at)}</span>
                                <span aria-hidden="true">·</span>
                                <Globe className="h-3.5 w-3.5" />
                                {post.page_name && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{post.page_name}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId(openMenuId === post.id ? null : post.id)
                              }
                              aria-label="Video options"
                              className="flex h-9 w-9 items-center justify-center rounded-full text-[#65676B] hover:bg-[#F2F2F2]"
                            >
                              <MoreHorizontal className="h-5 w-5" />
                            </button>

                            {openMenuId === post.id && (
                              <div className="fb-popover absolute right-0 top-10 z-30 w-56 p-1.5 space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setTheaterPostId(post.id);
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                                >
                                  <Maximize2 className="h-4 w-4 text-[#0866FF]" />
                                  <span>Open theater player</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveToggle(post.id)}
                                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                                >
                                  {isSaved ? (
                                    <BookmarkCheck className="h-4 w-4 text-[#0866FF]" />
                                  ) : (
                                    <Bookmark className="h-4 w-4 text-[#65676B]" />
                                  )}
                                  <span>{isSaved ? 'Unsave video' : 'Save video'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    if (navigator.clipboard) {
                                      navigator.clipboard
                                        .writeText(`${window.location.origin}/#watch/${post.id}`)
                                        .catch(() => {});
                                    }
                                    setFeedback('Video link copied to clipboard.');
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                                >
                                  <Copy className="h-4 w-4 text-[#65676B]" />
                                  <span>Copy link</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Video Caption */}
                        {post.content && (
                          <div className="px-4 pb-3 text-[15px] leading-[1.35] text-[#050505]">
                            {post.content}
                          </div>
                        )}

                        {/* Interactive Facebook Video Player */}
                        <WatchVideoPlayer
                          post={post}
                          onToggleTheater={() => setTheaterPostId(post.id)}
                          onRecordView={handleRecordView}
                        />

                        {/* Reactions & Views Summary */}
                        <div className="flex items-center justify-between px-4 py-2.5 text-[14px] text-[#65676B]">
                          <div className="flex items-center gap-1.5">
                            {Number(post.reactions_count || 0) > 0 && (
                              <div className="flex -space-x-1">
                                <ReactionBadgeIcon type="like" size={18} />
                                <ReactionBadgeIcon type="love" size={18} />
                              </div>
                            )}
                            <span className="tabular-nums">
                              {Number(post.reactions_count || 0).toLocaleString()} reactions
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 text-[13px] tabular-nums">
                            <span>{Number(post.comments_count || 0)} comments</span>
                            <span>{Number(post.shares_count || 0)} shares</span>
                            <span>{Number(post.views_count || 0).toLocaleString()} views</span>
                          </div>
                        </div>

                        {/* Action Bar: Like, Comment, Share */}
                        <div className="mx-4 border-t border-[#CED0D4] py-1 grid grid-cols-3 gap-1">
                          <div
                            className="relative"
                            onMouseEnter={() => setOpenTrayId(post.id)}
                            onMouseLeave={() => setOpenTrayId(null)}
                          >
                            {openTrayId === post.id && (
                              <div className="absolute bottom-full left-0 z-30 mb-1 flex items-center gap-1 rounded-full border border-[#E4E6EB] bg-white px-2 py-1.5 shadow-xl">
                                {REACTIONS.map((r) => (
                                  <button
                                    key={r.key}
                                    type="button"
                                    title={r.label}
                                    onClick={() => handleReact(post.id, r.key)}
                                    className="flex h-9 w-9 items-center justify-center rounded-full text-2xl transition-transform hover:scale-125"
                                  >
                                    {r.emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                handleReact(post.id, post.viewer_reaction || 'like')
                              }
                              className="flex h-10 w-full items-center justify-center gap-2 rounded-md text-[14px] font-semibold transition-colors hover:bg-[#F2F2F2]"
                              style={{ color: reactionMeta ? reactionMeta.color : '#65676B' }}
                            >
                              {reactionMeta ? (
                                <>
                                  <span className="text-[17px] leading-none">
                                    {reactionMeta.emoji}
                                  </span>
                                  <span>{reactionMeta.label}</span>
                                </>
                              ) : (
                                <>
                                  <ThumbsUp className="h-[18px] w-[18px]" />
                                  <span>Like</span>
                                </>
                              )}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setExpandedComments((prev) => ({
                                ...prev,
                                [post.id]: true,
                              }));
                              setTimeout(() => {
                                document.getElementById(`watch-comment-${post.id}`)?.focus();
                              }, 50);
                            }}
                            className="flex h-10 items-center justify-center gap-2 rounded-md text-[14px] font-semibold text-[#65676B] hover:bg-[#F2F2F2]"
                          >
                            <MessageCircle className="h-[18px] w-[18px]" />
                            <span>Comment</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleShare(post)}
                            className="flex h-10 items-center justify-center gap-2 rounded-md text-[14px] font-semibold text-[#65676B] hover:bg-[#F2F2F2]"
                          >
                            <Share2 className="h-[18px] w-[18px]" />
                            <span>Share</span>
                          </button>
                        </div>

                        {/* Video Comments */}
                        {showComments && (
                          <div className="mx-4 border-t border-[#E4E6EB] py-3 space-y-2.5">
                            {comments.map((c: any) => (
                              <div key={c.id} className="flex items-start gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenProfile(c.user_id)}
                                  className="shrink-0 mt-0.5"
                                >
                                  <Avatar
                                    src={c.author_avatar}
                                    name={c.author_name}
                                    size={32}
                                  />
                                </button>
                                <div className="min-w-0">
                                  <div className="inline-block rounded-2xl bg-[#F0F2F5] px-3 py-2">
                                    <button
                                      type="button"
                                      onClick={() => onOpenProfile(c.user_id)}
                                      className="block text-[13px] font-semibold text-[#050505] hover:underline text-left"
                                    >
                                      {c.author_name}
                                    </button>
                                    <p className="text-[14px] text-[#050505]">{c.body}</p>
                                  </div>
                                  <div className="mt-0.5 px-2 text-[11px] text-[#65676B]">
                                    {formatRelativeTime(c.created_at)}
                                  </div>
                                </div>
                              </div>
                            ))}

                            <form
                              onSubmit={(e) => handleCommentSubmit(e, post.id)}
                              className="flex items-center gap-2 pt-1"
                            >
                              <Avatar
                                src={currentUser.avatar_url}
                                name={currentUser.full_name}
                                size={32}
                              />
                              <div className="flex flex-1 items-center rounded-full bg-[#F0F2F5] px-3 py-1.5">
                                <input
                                  id={`watch-comment-${post.id}`}
                                  type="text"
                                  value={commentInputs[post.id] || ''}
                                  onChange={(e) =>
                                    setCommentInputs((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Write a comment..."
                                  className="w-full bg-transparent text-[14px] text-[#050505] placeholder-[#65676B] outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={!(commentInputs[post.id] || '').trim()}
                                  className="ml-1 text-[#0866FF] disabled:text-[#BCC0C4]"
                                >
                                  <Send className="h-4 w-4" />
                                </button>
                              </div>
                            </form>
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>

              {/* Right Rail: Video Recommendations */}
              <aside className="xl:col-span-4 space-y-4 px-3 sm:px-0 xl:sticky xl:top-[72px]">
                <div className="fb-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[18px] font-bold text-[#050505]">
                      Recommended videos
                    </h2>
                    <span className="text-[12px] font-semibold text-[#65676B] tabular-nums">
                      {recommendedVideos.length} videos
                    </span>
                  </div>

                  {recommendedVideos.length === 0 ? (
                    <p className="text-[14px] text-[#65676B]">
                      More creator videos will appear here as you explore Freebook.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {recommendedVideos.map((rv) => (
                        <button
                          key={rv.id}
                          type="button"
                          onClick={() => setTheaterPostId(rv.id)}
                          className="flex w-full items-start gap-3 rounded-lg p-1.5 text-left hover:bg-[#F2F2F2] transition-colors group"
                        >
                          <div className="relative h-[72px] w-[124px] shrink-0 overflow-hidden rounded-lg bg-black">
                            {rv.media_url ? (
                              <img
                                src={rv.media_url}
                                alt={rv.content?.slice(0, 40) || 'Recommended video'}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-200"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-[#242526] text-white">
                                <Play className="h-5 w-5" />
                              </div>
                            )}
                            <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                              {rv.media_type === 'reel' ? '0:45' : '2:45'}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[14px] font-semibold text-[#050505] leading-snug line-clamp-2">
                              {rv.content}
                            </div>
                            <div className="mt-1 text-[12px] text-[#65676B] truncate">
                              {rv.author_name}
                            </div>
                            <div className="text-[12px] text-[#65676B] tabular-nums">
                              {Number(rv.views_count || 0).toLocaleString()} views ·{' '}
                              {formatRelativeTime(rv.created_at)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="fb-card p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-[16px] font-bold text-[#050505]">
                    <Clapperboard className="h-5 w-5 text-[#0866FF]" />
                    <span>Creator Studio</span>
                  </div>
                  <p className="text-[13px] text-[#65676B]">
                    Publish scheduled videos, track watch time, and manage monetization insights.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('studio')}
                    className="fb-btn-tint w-full py-2 text-[14px]"
                  >
                    Open Creator Studio
                  </button>
                </div>
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* POST VIDEO / REEL MODAL */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleUploadVideo}
            className="w-full max-w-md rounded-lg bg-white shadow-2xl overflow-hidden"
          >
            <div className="relative border-b border-[#CED0D4] py-3.5 text-center">
              <h3 className="text-[20px] font-bold text-[#050505]">Post a video</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="absolute right-3 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#65676B] hover:bg-[#D8DADF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['video', 'reel'] as const).map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => setNewMediaType(mt)}
                    className={`rounded-md py-2 text-[14px] font-semibold capitalize ${
                      newMediaType === mt
                        ? 'bg-[#E7F3FF] text-[#0866FF]'
                        : 'bg-[#F0F2F5] text-[#65676B]'
                    }`}
                  >
                    {mt}
                  </button>
                ))}
              </div>

              <div>
                <label className="text-[13px] font-semibold text-[#050505]">
                  Title & description
                </label>
                <textarea
                  rows={3}
                  required
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Describe your video or reel..."
                  className="fb-input mt-1 w-full p-2.5 text-[14px]"
                />
              </div>

              <div>
                <label className="text-[13px] font-semibold text-[#050505]">
                  Video / Thumbnail URL
                </label>
                <input
                  type="text"
                  value={newMediaUrl}
                  onChange={(e) => setNewMediaUrl(e.target.value)}
                  placeholder="/src/assets/images/... or https://...mp4"
                  className="fb-input mt-1 w-full px-3 py-2 text-[13px]"
                />
              </div>

              <button
                type="submit"
                disabled={!newContent.trim() || uploading}
                className="fb-btn-primary w-full py-2.5 text-[15px] disabled:bg-[#E4E6EB] disabled:text-[#BCC0C4]"
              >
                {uploading ? 'Publishing...' : 'Publish video'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
