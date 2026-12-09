import React, { useState } from 'react';
import {
  ThumbsUp,
  MessageCircle,
  Share2,
  MoreHorizontal,
  X,
  Globe,
  Users,
  Lock,
  Bookmark,
  BookmarkCheck,
  Gift,
  Flag,
  Trash2,
  Pencil,
  Play,
  Check,
  Copy,
  Send,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  Avatar,
  REACTIONS,
  ReactionBadgeIcon,
  VerifiedBadge,
  formatRelativeTime,
  getReactionMeta,
} from './FbShared';

export interface PostCardProps {
  post: any;
  currentUser: any;
  onRefresh: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenGiftModal?: (post: any) => void;
  onOpenReportModal?: (post: any) => void;
  onNavigate?: (tab: string) => void;
  onFeedback?: (msg: string) => void;
}

export function PostCard({
  post,
  currentUser,
  onRefresh,
  onOpenProfile,
  onOpenGiftModal,
  onOpenReportModal,
  onNavigate,
  onFeedback,
}: PostCardProps) {
  const [expandedText, setExpandedText] = useState(false);
  const [showReactionTray, setShowReactionTray] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [shareCaption, setShareCaption] = useState('');
  const [commentText, setCommentText] = useState('');
  const [showAllComments, setShowAllComments] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content || '');
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [brokenMedia, setBrokenMedia] = useState(false);

  const commentInputRef = React.useRef<HTMLInputElement>(null);
  const isOwner = currentUser?.id === post.author_id;
  const isStaff = ['super_admin', 'admin'].includes(currentUser?.role);

  const activeReaction = post.viewer_reaction ? getReactionMeta(post.viewer_reaction) : null;
  const comments: any[] = Array.isArray(post.comments) ? post.comments : [];
  const visibleComments = showAllComments ? comments : comments.slice(-2);

  const reactionTypesToShow: string[] =
    Array.isArray(post.reaction_breakdown) && post.reaction_breakdown.length > 0
      ? post.reaction_breakdown.slice(0, 3).map((r: any) => r.reaction_type)
      : post.likes_count > 0
      ? ['like']
      : [];

  const longContent = (post.content || '').length > 240;
  const displayContent =
    longContent && !expandedText ? `${String(post.content).slice(0, 240)}...` : post.content;

  const gallery: string[] =
    Array.isArray(post.media_urls) && post.media_urls.length > 0
      ? post.media_urls
      : post.media_url
      ? [post.media_url]
      : [];

  const isShortTextOnly =
    post.is_unlocked &&
    !editing &&
    gallery.length === 0 &&
    (post.content || '').trim().length > 0 &&
    (post.content || '').trim().length <= 85;

  async function handleReaction(reactionType?: string) {
    setShowReactionTray(false);
    await apiFetch(`/api/posts/${post.id}/react`, {
      method: 'POST',
      body: JSON.stringify(reactionType ? { reactionType } : {}),
    });
    onRefresh();
  }

  async function handleSubmitComment(e: React.FormEvent) {
    e.preventDefault();
    const body = commentText.trim();
    if (!body) return;
    await apiFetch(`/api/posts/${post.id}/comment`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    setCommentText('');
    onRefresh();
  }

  async function handleSaveToggle() {
    setShowMenu(false);
    const res = await apiFetch(`/api/posts/${post.id}/save`, { method: 'POST' });
    onFeedback?.(res.saved ? 'Saved post to your Saved collection.' : 'Removed from Saved.');
    onRefresh();
  }

  async function handleHidePost() {
    setShowMenu(false);
    await apiFetch(`/api/posts/${post.id}/hide`, { method: 'POST' });
    onFeedback?.('Post hidden from your feed.');
    onRefresh();
  }

  async function handleDeletePost() {
    setShowMenu(false);
    await apiFetch(`/api/posts/${post.id}`, { method: 'DELETE' });
    onFeedback?.('Post deleted.');
    onRefresh();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editContent.trim()) return;
    await apiFetch(`/api/posts/${post.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ content: editContent.trim() }),
    });
    setEditing(false);
    onRefresh();
  }

  async function handleWatchPlay() {
    setVideoPlaying(true);
    await apiFetch(`/api/posts/${post.id}/view`, {
      method: 'POST',
      body: JSON.stringify({ watchSeconds: 45 }),
    }).catch(() => {});
    onFeedback?.(`Playing ${post.author_name}'s video (+45s verified watch time recorded).`);
    onRefresh();
  }

  async function handleShareRepost(repostToFeed: boolean) {
    await apiFetch(`/api/posts/${post.id}/share`, {
      method: 'POST',
      body: JSON.stringify({ repostToFeed, caption: shareCaption }),
    });
    setShowShareMenu(false);
    setShareCaption('');
    onFeedback?.(repostToFeed ? 'Shared to your Freebook feed!' : 'Share count updated.');
    onRefresh();
  }

  function handleCopyLink() {
    navigator.clipboard?.writeText(`${window.location.origin}/?post=${post.id}`).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  const audienceIcon =
    post.audience === 'only_me' ? (
      <Lock className="h-3 w-3" />
    ) : post.audience === 'friends' ? (
      <Users className="h-3 w-3" />
    ) : (
      <Globe className="h-3 w-3" />
    );

  return (
    <article className="fb-card overflow-visible">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-4 pt-3 pb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(post.author_id)}
            className="shrink-0 rounded-full focus:outline-none"
          >
            <Avatar src={post.author_avatar} name={post.author_name} size={40} />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1 text-[15px] leading-[1.3] text-[#050505]">
              <button
                type="button"
                onClick={() => onOpenProfile(post.author_id)}
                className="font-semibold hover:underline text-left"
              >
                {post.author_name}
              </button>
              {Boolean(post.author_verified) && <VerifiedBadge size={14} />}
              {post.feeling && (
                <span className="font-normal text-[#65676B]"> is feeling {post.feeling}</span>
              )}
              {post.location && (
                <span className="font-normal text-[#65676B]"> at {post.location}</span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[13px] leading-none text-[#65676B]">
              <button
                type="button"
                onClick={() => onOpenProfile(post.author_id)}
                className="hover:underline"
              >
                {formatRelativeTime(post.created_at)}
              </button>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center" title={post.audience || 'Public'}>
                {audienceIcon}
              </span>
              {post.page_name && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{post.page_name}</span>
                </>
              )}
              {post.group_name && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{post.group_name}</span>
                </>
              )}
              {Boolean(post.is_subscriber_only) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#0866FF]">Subscribers Only</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative flex items-center gap-0.5 shrink-0 -mr-1.5 -mt-1">
          <button
            type="button"
            onClick={() => setShowMenu((v) => !v)}
            aria-label="More options"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#65676B] transition-colors hover:bg-[#F2F2F2]"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleHidePost}
            aria-label="Hide post"
            title="Hide post"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#65676B] transition-colors hover:bg-[#F2F2F2]"
          >
            <X className="h-5 w-5" />
          </button>

          {showMenu && (
            <div
              onMouseLeave={() => setShowMenu(false)}
              className="absolute right-0 top-10 z-30 w-60 rounded-lg border border-[#E4E6EB] bg-white p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.15)]"
            >
              <button
                type="button"
                onClick={handleSaveToggle}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
              >
                {post.is_saved ? (
                  <BookmarkCheck className="h-4 w-4 text-[#0866FF]" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                <span>{post.is_saved ? 'Unsave post' : 'Save post'}</span>
              </button>
              {onOpenGiftModal && !isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenGiftModal(post);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                >
                  <Gift className="h-4 w-4 text-[#0866FF]" />
                  <span>Send Stars Gift</span>
                </button>
              )}
              {(isOwner || isStaff) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      setEditContent(post.content);
                      setEditing(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>Edit post</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDeletePost}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#D92D20] hover:bg-[#F2F2F2]"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Move to trash</span>
                  </button>
                </>
              )}
              {onOpenReportModal && !isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenReportModal(post);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                >
                  <Flag className="h-4 w-4" />
                  <span>Report post</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      {!post.is_unlocked ? (
        <div className="mx-4 my-2 rounded-lg border border-[#CED0D4] bg-[#F0F2F5] p-6 text-center">
          <Lock className="mx-auto h-7 w-7 text-[#65676B]" />
          <p className="mt-2 text-[15px] font-medium text-[#050505]">{post.content}</p>
          <button
            type="button"
            onClick={() => onNavigate?.('monetization')}
            className="mt-3 rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5]"
          >
            Subscribe (${Number(post.subscription_price_usd || 4.99).toFixed(2)}/mo)
          </button>
        </div>
      ) : (
        <>
          {editing ? (
            <form onSubmit={handleSaveEdit} className="px-4 py-2 space-y-2">
              <textarea
                rows={3}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full rounded-lg border border-[#CED0D4] p-3 text-[15px] text-[#050505] outline-none focus:border-[#0866FF]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-[#0866FF] px-3 py-1.5 text-[13px] font-semibold text-white"
                >
                  Save
                </button>
              </div>
            </form>
          ) : (
            <div
              className={`px-4 pb-3 text-[#050505] whitespace-pre-wrap ${
                isShortTextOnly
                  ? 'text-[21px] sm:text-[23px] leading-[1.32] font-normal'
                  : 'text-[15px] leading-[1.3333]'
              }`}
            >
              {displayContent}
              {longContent && (
                <button
                  type="button"
                  onClick={() => setExpandedText((v) => !v)}
                  className="ml-1 font-semibold text-[#65676B] hover:underline"
                >
                  {expandedText ? 'See less' : 'See more'}
                </button>
              )}
            </div>
          )}

          {/* Media */}
          {gallery.length > 0 && !brokenMedia && (
            <div className="relative border-y border-[#CED0D4]/40 bg-[#F0F2F5]">
              {post.media_type === 'video' || post.media_type === 'reel' ? (
                <div className="relative overflow-hidden bg-black">
                  <img
                    src={gallery[0]}
                    alt={`${post.author_name} video`}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenMedia(true)}
                    className={`w-full object-cover transition-opacity ${
                      post.media_type === 'reel' ? 'max-h-[520px]' : 'max-h-[420px]'
                    } ${videoPlaying ? 'opacity-95' : 'opacity-80'}`}
                  />
                  {!videoPlaying ? (
                    <button
                      type="button"
                      onClick={handleWatchPlay}
                      className="absolute inset-0 flex flex-col items-center justify-center bg-black/20 text-white transition hover:bg-black/30"
                    >
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/65 ring-2 ring-white/90 shadow-lg">
                        <Play className="ml-1 h-8 w-8 fill-white text-white" />
                      </span>
                      <span className="absolute bottom-3 left-3 rounded bg-black/75 px-2.5 py-1 text-[12px] font-semibold">
                        {post.media_type === 'reel' ? 'Reel' : 'Video'} · {post.views_count?.toLocaleString() || 0} views
                      </span>
                    </button>
                  ) : (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-4 py-3 text-white">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span>Playing · {post.views_count?.toLocaleString()} views</span>
                        <button
                          type="button"
                          onClick={() => setVideoPlaying(false)}
                          className="rounded bg-white/20 px-2.5 py-0.5 hover:bg-white/30"
                        >
                          Pause
                        </button>
                      </div>
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/30">
                        <div className="h-full w-2/3 rounded-full bg-[#0866FF]" />
                      </div>
                    </div>
                  )}
                </div>
              ) : gallery.length === 1 ? (
                <img
                  src={gallery[0]}
                  alt="Post attachment"
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenMedia(true)}
                  className="max-h-[540px] w-full object-cover"
                />
              ) : (
                <div className="grid grid-cols-2 gap-0.5 bg-white">
                  {gallery.slice(0, 4).map((url, idx) => (
                    <img
                      key={idx}
                      src={url}
                      alt={`Attachment ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenMedia(true)}
                      className="h-56 w-full object-cover"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Reaction & Engagement Counts Row */}
      {(post.likes_count > 0 || comments.length > 0 || post.comments_count > 0 || post.shares_count > 0 || post.views_count > 0) && (
        <div className="flex items-center justify-between px-4 py-2.5 text-[14px] sm:text-[15px] text-[#65676B]">
          <div className="flex items-center gap-1.5 min-h-[20px]">
            {reactionTypesToShow.length > 0 && (
              <span className="flex items-center -space-x-1">
                {reactionTypesToShow.map((type, idx) => (
                  <ReactionBadgeIcon key={idx} type={type} size={18} />
                ))}
              </span>
            )}
            {post.likes_count > 0 && (
              <span className="tabular-nums text-[14px] hover:underline cursor-pointer">
                {post.likes_count.toLocaleString()}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-[14px] tabular-nums">
            {(post.comments_count > 0 || comments.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setShowAllComments(true);
                  commentInputRef.current?.focus();
                }}
                className="hover:underline"
              >
                {post.comments_count || comments.length} comments
              </button>
            )}
            {post.shares_count > 0 && <span>{post.shares_count.toLocaleString()} shares</span>}
            {post.views_count > 0 && (post.media_type === 'video' || post.media_type === 'reel') && (
              <span>{post.views_count.toLocaleString()} views</span>
            )}
          </div>
        </div>
      )}

      {/* Divider & 3 Equal-Width Action Buttons */}
      <div className="mx-4 border-t border-[#CED0D4]/80" />
      <div className="relative grid grid-cols-3 gap-1 px-3 py-1">
        {/* Like with 7-Reaction Hover Tray */}
        <div
          className="relative"
          onMouseEnter={() => setShowReactionTray(true)}
          onMouseLeave={() => setShowReactionTray(false)}
        >
          {showReactionTray && (
            <div className="absolute bottom-full left-0 z-30 mb-1 flex items-center gap-1 rounded-full border border-[#E4E6EB] bg-white px-2 py-1.5 shadow-[0_2px_12px_rgba(0,0,0,0.18)]">
              {REACTIONS.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => handleReaction(r.key)}
                  title={r.label}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-2xl transition-transform duration-150 hover:-translate-y-1.5 hover:scale-125"
                >
                  {r.emoji}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => handleReaction(post.viewer_reaction ? undefined : 'like')}
            style={activeReaction ? { color: activeReaction.color } : undefined}
            className={`flex h-9 w-full items-center justify-center gap-2 rounded-[4px] text-[15px] font-semibold transition-colors hover:bg-[#F2F2F2] ${
              activeReaction ? '' : 'text-[#65676B]'
            }`}
          >
            {activeReaction ? (
              <span className="text-[18px] leading-none">{activeReaction.emoji}</span>
            ) : (
              <ThumbsUp className="h-[18px] w-[18px]" strokeWidth={1.9} />
            )}
            <span>{activeReaction ? activeReaction.label : 'Like'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => commentInputRef.current?.focus()}
          className="flex h-9 items-center justify-center gap-2 rounded-[4px] text-[15px] font-semibold text-[#65676B] transition-colors hover:bg-[#F2F2F2]"
        >
          <MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.9} />
          <span>Comment</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowShareMenu((v) => !v)}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-[4px] text-[15px] font-semibold text-[#65676B] transition-colors hover:bg-[#F2F2F2]"
          >
            <Share2 className="h-[18px] w-[18px]" strokeWidth={1.9} />
            <span>Share</span>
          </button>
          {showShareMenu && (
            <div className="absolute bottom-full right-0 z-30 mb-1 w-64 rounded-lg border border-[#E4E6EB] bg-white p-2 shadow-[0_6px_20px_rgba(0,0,0,0.15)] space-y-1.5">
              <input
                type="text"
                value={shareCaption}
                onChange={(e) => setShareCaption(e.target.value)}
                placeholder="Say something about this..."
                className="w-full rounded-md bg-[#F0F2F5] px-3 py-1.5 text-[13px] text-[#050505] outline-none"
              />
              <button
                type="button"
                onClick={() => handleShareRepost(true)}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
              >
                <Share2 className="h-4 w-4 text-[#0866FF]" />
                <span>Share now (Feed)</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
              >
                {copiedLink ? <Check className="h-4 w-4 text-[#31A24C]" /> : <Copy className="h-4 w-4" />}
                <span>{copiedLink ? 'Link copied' : 'Copy link'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Comments Section */}
      <div className="mx-4 border-t border-[#CED0D4]/80" />
      <div className="px-4 pt-2.5 pb-3 space-y-2">
        {comments.length > 2 && !showAllComments && (
          <button
            type="button"
            onClick={() => setShowAllComments(true)}
            className="text-[14px] font-semibold text-[#65676B] hover:underline"
          >
            View more comments ({comments.length - 2} more)
          </button>
        )}

        {visibleComments.map((c) => (
          <div key={c.id} className="flex items-start gap-2">
            <button type="button" onClick={() => onOpenProfile(c.user_id)} className="shrink-0 mt-0.5">
              <Avatar src={c.author_avatar} name={c.author_name} size={32} />
            </button>
            <div className="min-w-0 max-w-[calc(100%-40px)]">
              <div className="inline-block rounded-[18px] bg-[#F0F2F5] px-3 py-2 text-[15px] leading-[1.3]">
                <button
                  type="button"
                  onClick={() => onOpenProfile(c.user_id)}
                  className="block text-[13px] font-semibold text-[#050505] hover:underline"
                >
                  {c.author_name}
                </button>
                <span className="text-[15px] text-[#050505] break-words">{c.body}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-3 px-3 text-[12px] text-[#65676B]">
                <span>{formatRelativeTime(c.created_at)}</span>
                <button
                  type="button"
                  onClick={() => commentInputRef.current?.focus()}
                  className="font-semibold hover:underline"
                >
                  Reply
                </button>
              </div>
            </div>
          </div>
        ))}

        <form onSubmit={handleSubmitComment} className="flex items-center gap-2 pt-0.5">
          <Avatar src={currentUser?.avatar_url} name={currentUser?.full_name || 'U'} size={32} />
          <div className="flex flex-1 items-center rounded-full bg-[#F0F2F5] px-3.5 py-2">
            <input
              ref={commentInputRef}
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={`Write a comment...`}
              className="w-full bg-transparent text-[15px] leading-tight text-[#050505] placeholder-[#65676B] outline-none"
            />
            <button
              type="submit"
              disabled={!commentText.trim()}
              aria-label="Post comment"
              className="ml-2 text-[#0866FF] disabled:text-[#BCC0C4] transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </article>
  );
}
