import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  MapPin,
  Calendar,
  Plus,
  Pencil,
  UserPlus,
  UserCheck,
  MessageCircle,
  BarChart3,
  Camera,
  X,
  Check,
  Clock,
  Users,
  Globe,
  MoreHorizontal,
  Search,
  List,
  LayoutGrid,
  SlidersHorizontal,
  Image as ImageIcon,
  Share2,
  UserMinus,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, VerifiedBadge, formatRelativeTime } from './FbShared';
import { PostCard } from './PostCard';

const PRESET_COVERS = [
  '/src/assets/images/cover_profile_urban_1796710866199.jpg',
  '/src/assets/images/cover_creator_studio_1796709436030.jpg',
  '/src/assets/images/story_dhaka_street_1796710864952.jpg',
];

const PRESET_AVATARS = [
  '/src/assets/images/avatar_creator_alex_1796709435588.jpg',
  '/src/assets/images/avatar_creator_nadia_1796709435008.jpg',
  '/src/assets/images/avatar_tariq_engineer_1796710865025.jpg',
];

const FEELINGS = ['happy 😊', 'creative 🎨', 'motivated 🚀', 'grateful 🙏', 'focused 🎯'];

export function ProfileView({
  profileId,
  currentUser,
  onOpenProfile,
  onOpenMessenger,
  onNavigate,
  onRefreshUser,
}: {
  profileId: string;
  currentUser: any;
  onOpenProfile: (userId: string) => void;
  onOpenMessenger: (peerId: string) => void;
  onNavigate: (tab: string) => void;
  onRefreshUser: () => void;
}) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [profileTab, setProfileTab] = useState<'posts' | 'about' | 'friends' | 'photos' | 'videos'>('posts');
  const [aboutSection, setAboutSection] = useState<'overview' | 'work' | 'places' | 'contact'>('overview');

  // Interactive states
  const [feedback, setFeedback] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [coverMenuOpen, setCoverMenuOpen] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
  const [editingBioInline, setEditingBioInline] = useState(false);
  const [inlineBio, setInlineBio] = useState('');

  // Timeline filter & view mode
  const [postFilter, setPostFilter] = useState<'all' | 'photos' | 'videos'>('all');
  const [timelineView, setTimelineView] = useState<'list' | 'grid'>('list');
  const [friendSearch, setFriendSearch] = useState('');

  // Edit profile form
  const [form, setForm] = useState({
    fullName: '',
    bio: '',
    work: '',
    city: '',
    avatarUrl: '',
    coverUrl: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Create Post Modal (own profile)
  const [composerOpen, setComposerOpen] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postAudience, setPostAudience] = useState<'public' | 'friends' | 'only_me'>('public');
  const [postMediaType, setPostMediaType] = useState<'text' | 'image' | 'video' | 'reel'>('text');
  const [postMediaUrl, setPostMediaUrl] = useState('');
  const [postFeeling, setPostFeeling] = useState('');
  const [postLocation, setPostLocation] = useState('');
  const [publishingPost, setPublishingPost] = useState(false);

  // Create Story Modal (own profile)
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [storyText, setStoryText] = useState('');
  const [storyImageUrl, setStoryImageUrl] = useState('/src/assets/images/story_camera_rig_1796710867759.jpg');

  // Photo / Media Lightbox
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    caption?: string;
    createdAt?: string;
  } | null>(null);

  const isOwn = currentUser?.id === profileId;

  async function loadProfile() {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/profile/${profileId}`);
      setData(res);
      setForm({
        fullName: res.user.full_name || '',
        bio: res.user.bio || '',
        work: res.user.work || '',
        city: res.user.city || '',
        avatarUrl: res.user.avatar_url || '',
        coverUrl: res.user.cover_url || '',
      });
      setInlineBio(res.user.bio || '');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfile();
    setProfileTab('posts');
    setAboutSection('overview');
    setPostFilter('all');
    setTimelineView('list');
    setFriendSearch('');
    setEditingBioInline(false);
    setCoverMenuOpen(false);
    setHeaderMoreOpen(false);
  }, [profileId]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setEditOpen(false);
      setFeedback('Profile updated.');
      await loadProfile();
      onRefreshUser();
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveInlineBio(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({ ...form, bio: inlineBio }),
    });
    setEditingBioInline(false);
    setFeedback('Bio updated.');
    await loadProfile();
    onRefreshUser();
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    if (!postContent.trim()) return;
    setPublishingPost(true);
    try {
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          content: postContent.trim(),
          audience: postAudience,
          mediaType: postMediaType,
          mediaUrl: postMediaUrl.trim() || undefined,
          feeling: postFeeling || undefined,
          location: postLocation.trim() || undefined,
          status: 'published',
        }),
      });
      setPostContent('');
      setPostMediaUrl('');
      setPostFeeling('');
      setPostLocation('');
      setPostMediaType('text');
      setComposerOpen(false);
      setFeedback('Your post is live on your timeline.');
      await loadProfile();
    } finally {
      setPublishingPost(false);
    }
  }

  async function handlePublishStory(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        content: storyText.trim() || 'Shared a new story update',
        audience: 'public',
        mediaType: 'story',
        mediaUrl: storyImageUrl.trim() || undefined,
        status: 'published',
      }),
    });
    setStoryText('');
    setCreateStoryOpen(false);
    setFeedback('Added to your Freebook story.');
    onRefreshUser();
  }

  async function handleToggleProMode() {
    setHeaderMoreOpen(false);
    const active = Boolean(data?.professionalProfile?.is_active);
    await apiFetch('/api/professional/toggle', {
      method: 'POST',
      body: JSON.stringify({ isActive: !active }),
    });
    setFeedback(!active ? 'Professional Mode turned on.' : 'Professional Mode turned off.');
    await loadProfile();
    onRefreshUser();
  }

  const resolvedUserId = data?.user?.id || profileId;

  async function handleFollowToggle() {
    await apiFetch(`/api/users/${resolvedUserId}/follow`, { method: 'POST' });
    await loadProfile();
  }

  async function handleFriendAction(forceRemove = false) {
    if (forceRemove && data.friendshipId) {
      await apiFetch(`/api/friends/${data.friendshipId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action: 'remove' }),
      });
    } else if (data.friendshipStatus === 'none') {
      await apiFetch('/api/friends/request', {
        method: 'POST',
        body: JSON.stringify({ userId: resolvedUserId }),
      });
    } else if (data.friendshipStatus === 'incoming_pending' && data.friendshipId) {
      await apiFetch(`/api/friends/${data.friendshipId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action: 'accept' }),
      });
    } else if (data.friendshipId) {
      await apiFetch(`/api/friends/${data.friendshipId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action: 'remove' }),
      });
    }
    setHeaderMoreOpen(false);
    await loadProfile();
  }

  function handleCopyProfileLink() {
    setHeaderMoreOpen(false);
    const slug = data?.user?.username || resolvedUserId;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(`${window.location.origin}/profile/${slug}`).catch(() => {});
    }
    setFeedback('Profile link copied to clipboard.');
  }

  if (loading || !data) {
    return (
      <div className="pb-16">
        <div className="bg-white shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
          <div className="mx-auto max-w-[1095px]">
            <div className="h-[220px] sm:h-[360px] animate-pulse bg-[#E4E6EB] sm:rounded-b-lg" />
            <div className="px-4 sm:px-8 pb-6 pt-4 flex flex-col sm:flex-row items-center sm:items-end gap-5">
              <div className="-mt-20 sm:-mt-12 h-[144px] w-[144px] sm:h-[168px] sm:w-[168px] rounded-full ring-4 ring-white bg-[#D8DADF] animate-pulse" />
              <div className="space-y-2 flex-1 w-full max-w-xs">
                <div className="h-7 w-48 rounded bg-[#E4E6EB] animate-pulse mx-auto sm:mx-0" />
                <div className="h-4 w-32 rounded bg-[#F0F2F5] animate-pulse mx-auto sm:mx-0" />
              </div>
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-[1095px] px-0 sm:px-4 pt-4 grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 h-64 fb-card animate-pulse" />
          <div className="lg:col-span-7 h-64 fb-card animate-pulse" />
        </div>
      </div>
    );
  }

  const user = data.user;
  const prof = data.professionalProfile;
  const posts: any[] = data.posts || [];
  const friends: any[] = data.friends || [];
  const photoPosts = posts.filter((p) => p.media_url && p.media_type === 'image');
  const videoPosts = posts.filter((p) => p.media_type === 'video' || p.media_type === 'reel');

  const filteredPosts =
    postFilter === 'photos'
      ? photoPosts
      : postFilter === 'videos'
      ? videoPosts
      : posts;

  const filteredFriends = friends.filter(
    (f) => !friendSearch.trim() || f.full_name.toLowerCase().includes(friendSearch.toLowerCase())
  );

  const firstName = currentUser?.full_name?.split(' ')[0] || 'there';

  return (
    <div className="pb-20">
      {/* Click-outside dismissal for small profile menus */}
      {(coverMenuOpen || headerMoreOpen) && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => {
            setCoverMenuOpen(false);
            setHeaderMoreOpen(false);
          }}
          aria-hidden="true"
        />
      )}

      {/* TOP WHITE PROFILE HEADER SURFACE */}
      <div className="bg-white shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
        {/* Subtle ambient header wash behind cover on wide screens */}
        <div className="bg-gradient-to-b from-[#E4E6EB]/70 via-[#F0F2F5]/30 to-white">
          <div className="mx-auto max-w-[1095px]">
            {/* COVER PHOTO SECTION */}
            <div className="relative h-[210px] sm:h-[348px] lg:h-[404px] w-full overflow-hidden bg-[#E4E6EB] sm:rounded-b-lg">
              {user.cover_url ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxMedia({
                      url: user.cover_url,
                      caption: `${user.full_name}'s cover photo`,
                    })
                  }
                  className="block h-full w-full text-left focus:outline-none"
                  aria-label="View cover photo"
                >
                  <img
                    src={user.cover_url}
                    alt={`${user.full_name} cover`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#D8E5FF] via-[#E7F3FF] to-[#E4E6EB] text-[#65676B]">
                  <ImageIcon className="h-12 w-12 opacity-40" />
                </div>
              )}

              {/* Subtle bottom scrim for cover action button legibility */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/35 via-black/10 to-transparent" />

              {isOwn && (
                <div className="absolute bottom-3.5 right-3.5 z-30">
                  <button
                    type="button"
                    onClick={() => setCoverMenuOpen((v) => !v)}
                    className="flex items-center gap-1.5 rounded-md bg-white px-3 py-2 text-[14px] font-semibold text-[#050505] shadow-md hover:bg-[#F2F2F2] transition-colors whitespace-nowrap"
                  >
                    <Camera className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">Edit cover photo</span>
                  </button>

                  {coverMenuOpen && (
                    <div className="fb-popover absolute right-0 bottom-11 z-40 w-56 p-1.5 space-y-0.5">
                      {user.cover_url && (
                        <button
                          type="button"
                          onClick={() => {
                            setCoverMenuOpen(false);
                            setLightboxMedia({
                              url: user.cover_url,
                              caption: `${user.full_name}'s cover photo`,
                            });
                          }}
                          className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                        >
                          <ImageIcon className="h-4 w-4 text-[#65676B]" />
                          <span>View cover photo</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCoverMenuOpen(false);
                          setEditOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                      >
                        <Camera className="h-4 w-4 text-[#65676B]" />
                        <span>Choose cover photo</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* PROFILE PICTURE + IDENTITY + ACTION BUTTONS + TABS */}
        <div className="mx-auto max-w-[1095px] px-4 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-4">
            {/* Left: Profile Picture + Name + Friend Count + Mini Avatars */}
            <div className="flex flex-col md:flex-row items-center md:items-end gap-3 sm:gap-5">
              {/* Profile Picture */}
              <div className="-mt-[74px] sm:-mt-[88px] md:-mt-[34px] relative shrink-0 z-10">
                <button
                  type="button"
                  onClick={() => {
                    if (user.avatar_url) {
                      setLightboxMedia({
                        url: user.avatar_url,
                        caption: `${user.full_name}'s profile picture`,
                      });
                    }
                  }}
                  className="block rounded-full ring-4 ring-white bg-white shadow-sm focus:outline-none"
                  aria-label="View profile picture"
                >
                  <div className="hidden sm:block">
                    <Avatar src={user.avatar_url} name={user.full_name} size={168} />
                  </div>
                  <div className="sm:hidden">
                    <Avatar src={user.avatar_url} name={user.full_name} size={136} />
                  </div>
                </button>
                {isOwn && (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    aria-label="Update profile picture"
                    className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505] ring-2 ring-white hover:bg-[#D8DADF] transition-colors"
                  >
                    <Camera className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Name & Counts */}
              <div className="text-center md:text-left pb-1 min-w-0">
                <div className="flex items-center justify-center md:justify-start gap-2">
                  <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight text-[#050505] truncate">
                    {user.full_name}
                  </h1>
                  {Boolean(user.is_verified) && <VerifiedBadge size={20} />}
                </div>

                <div className="mt-1 flex flex-wrap items-center justify-center md:justify-start gap-1.5 text-[15px] font-semibold text-[#65676B]">
                  <button
                    type="button"
                    onClick={() => setProfileTab('friends')}
                    className="hover:underline tabular-nums"
                  >
                    {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
                  </button>
                  {Number(user.followers_count || 0) > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {Number(user.followers_count).toLocaleString()} followers
                      </span>
                    </>
                  )}
                  {prof?.is_active && prof?.category && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-normal">{prof.category}</span>
                    </>
                  )}
                </div>

                {friends.length > 0 && (
                  <div className="mt-2 flex items-center justify-center md:justify-start -space-x-2">
                    {friends.slice(0, 7).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onOpenProfile(f.id)}
                        className="rounded-full ring-2 ring-white transition-transform hover:scale-105 hover:z-10"
                        title={f.full_name}
                      >
                        <Avatar src={f.avatar_url} name={f.full_name} size={32} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Profile Action Buttons */}
            <div className="relative flex flex-wrap items-center justify-center md:justify-end gap-2 pb-1">
              {isOwn ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCreateStoryOpen(true)}
                    className="fb-btn-primary flex h-9 items-center gap-1.5 px-4 text-[14px] whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.5} />
                    <span>Add to story</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="fb-btn-secondary flex h-9 items-center gap-1.5 px-4 text-[14px] whitespace-nowrap shrink-0"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>Edit profile</span>
                  </button>
                  {prof?.is_active && (
                    <button
                      type="button"
                      onClick={() => onNavigate('pro')}
                      className="fb-btn-tint flex h-9 items-center gap-1.5 px-4 text-[14px] whitespace-nowrap shrink-0"
                    >
                      <BarChart3 className="h-4 w-4" />
                      <span>View dashboard</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleFriendAction(false)}
                    className={`flex h-9 items-center gap-1.5 rounded-md px-4 text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      data.friendshipStatus === 'friends' || data.friendshipStatus === 'outgoing_pending'
                        ? 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                        : 'bg-[#0866FF] text-white hover:bg-[#0055E5]'
                    }`}
                  >
                    {data.friendshipStatus === 'friends' ? (
                      <>
                        <UserCheck className="h-4 w-4" />
                        <span>Friends</span>
                      </>
                    ) : data.friendshipStatus === 'incoming_pending' ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Confirm Request</span>
                      </>
                    ) : data.friendshipStatus === 'outgoing_pending' ? (
                      <>
                        <Clock className="h-4 w-4" />
                        <span>Request Sent</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        <span>Add friend</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenMessenger(user.id)}
                    className={`flex h-9 items-center gap-1.5 rounded-md px-4 text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      data.friendshipStatus === 'friends'
                        ? 'bg-[#0866FF] text-white hover:bg-[#0055E5]'
                        : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                    }`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Message</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFollowToggle}
                    className="fb-btn-secondary h-9 px-4 text-[14px] whitespace-nowrap shrink-0"
                  >
                    {data.isFollowing ? 'Following' : 'Follow'}
                  </button>
                </>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setHeaderMoreOpen((v) => !v)}
                  aria-label="More profile options"
                  className="fb-btn-secondary flex h-9 w-11 items-center justify-center"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>

                {headerMoreOpen && (
                  <div className="fb-popover absolute right-0 top-11 z-40 w-60 p-1.5 space-y-0.5">
                    {isOwn && (
                      <>
                        <button
                          type="button"
                          onClick={handleToggleProMode}
                          className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                        >
                          <Sparkles className="h-4 w-4 text-[#0866FF]" />
                          <span>
                            {prof?.is_active ? 'Turn off Professional Mode' : 'Turn on Professional Mode'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderMoreOpen(false);
                            onNavigate('studio');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                        >
                          <BarChart3 className="h-4 w-4 text-[#65676B]" />
                          <span>Creator Studio</span>
                        </button>
                      </>
                    )}
                    {!isOwn && data.friendshipStatus === 'friends' && (
                      <button
                        type="button"
                        onClick={() => handleFriendAction(true)}
                        className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#D92D20] hover:bg-[#F2F2F2]"
                      >
                        <UserMinus className="h-4 w-4" />
                        <span>Unfriend</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyProfileLink}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                    >
                      <Share2 className="h-4 w-4 text-[#65676B]" />
                      <span>Copy profile link</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* PROFILE NAVIGATION TABS */}
          <div className="border-t border-[#CED0D4] pt-1 flex items-center justify-between gap-2">
            <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: 'posts', label: 'Posts' },
                { id: 'about', label: 'About' },
                { id: 'friends', label: 'Friends' },
                { id: 'photos', label: 'Photos' },
                { id: 'videos', label: 'Videos' },
              ].map((tb) => {
                const active = profileTab === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setProfileTab(tb.id as any)}
                    className={`relative px-4 py-3.5 text-[15px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                      active ? 'text-[#0866FF]' : 'text-[#65676B] hover:bg-[#F2F2F2]'
                    }`}
                  >
                    {tb.label}
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-[#0866FF]" />
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setProfileTab('about')}
              aria-label="Profile details"
              className="hidden sm:flex h-9 w-11 shrink-0 items-center justify-center rounded-md bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* MAIN PROFILE BODY */}
      <div className="mx-auto max-w-[1095px] px-0 sm:px-4 pt-4 space-y-4">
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

        {/* TAB 1: POSTS (INTRO + PHOTOS + FRIENDS LEFT | TIMELINE RIGHT) */}
        {profileTab === 'posts' && (
          <div className="grid gap-4 lg:grid-cols-12 items-start">
            {/* LEFT COLUMN: INTRO, PHOTOS PREVIEW, FRIENDS PREVIEW */}
            <div className="space-y-4 lg:col-span-5">
              {/* Intro Card */}
              <div className="fb-card p-4 space-y-3">
                <h2 className="text-[20px] font-bold text-[#050505]">Intro</h2>

                {editingBioInline ? (
                  <form onSubmit={handleSaveInlineBio} className="space-y-2">
                    <textarea
                      rows={3}
                      maxLength={160}
                      value={inlineBio}
                      onChange={(e) => setInlineBio(e.target.value)}
                      placeholder="Describe who you are..."
                      className="fb-input w-full p-2.5 text-center text-[15px]"
                      autoFocus
                    />
                    <div className="flex items-center justify-between text-[12px] text-[#65676B]">
                      <span className="tabular-nums">{160 - inlineBio.length} characters remaining</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBioInline(false);
                            setInlineBio(user.bio || '');
                          }}
                          className="fb-btn-secondary px-3 py-1.5 text-[13px]"
                        >
                          Cancel
                        </button>
                        <button type="submit" className="fb-btn-primary px-3.5 py-1.5 text-[13px]">
                          Save
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <>
                    {user.bio ? (
                      <p className="text-center text-[15px] leading-snug text-[#050505]">{user.bio}</p>
                    ) : isOwn ? (
                      <p className="text-center text-[14px] text-[#65676B]">Add a short bio to tell people more about yourself.</p>
                    ) : null}
                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => setEditingBioInline(true)}
                        className="fb-btn-secondary w-full py-2 text-[14px]"
                      >
                        {user.bio ? 'Edit bio' : 'Add bio'}
                      </button>
                    )}
                  </>
                )}

                <div className="space-y-3 pt-1 text-[15px] text-[#050505]">
                  {prof?.is_active && (
                    <div className="flex items-center gap-3">
                      <Sparkles className="h-5 w-5 text-[#65676B] shrink-0" />
                      <span>
                        Profile · <strong className="font-semibold">{prof.category || 'Digital creator'}</strong>
                      </span>
                    </div>
                  )}
                  {user.work && (
                    <div className="flex items-center gap-3">
                      <Briefcase className="h-5 w-5 text-[#65676B] shrink-0" />
                      <span>{user.work}</span>
                    </div>
                  )}
                  {user.city && (
                    <div className="flex items-center gap-3">
                      <MapPin className="h-5 w-5 text-[#65676B] shrink-0" />
                      <span>
                        Lives in <strong className="font-semibold">{user.city}</strong>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <Clock className="h-5 w-5 text-[#65676B] shrink-0" />
                    <span>
                      Joined{' '}
                      {new Date(user.created_at).toLocaleDateString(undefined, {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  {Number(user.followers_count || 0) > 0 && (
                    <div className="flex items-center gap-3">
                      <Users className="h-5 w-5 text-[#65676B] shrink-0" />
                      <span>
                        Followed by{' '}
                        <strong className="font-semibold tabular-nums">
                          {Number(user.followers_count).toLocaleString()} people
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {isOwn && (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="fb-btn-secondary w-full py-2 text-[14px]"
                  >
                    Edit details
                  </button>
                )}
              </div>

              {/* Photos Preview Card */}
              <div className="fb-card p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[20px] font-bold text-[#050505]">Photos</h2>
                  <button
                    type="button"
                    onClick={() => setProfileTab('photos')}
                    className="rounded-md px-2.5 py-1.5 text-[15px] text-[#0866FF] hover:bg-[#F2F2F2]"
                  >
                    See all photos
                  </button>
                </div>
                {photoPosts.length === 0 ? (
                  <p className="text-[14px] text-[#65676B]">No photos shared yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-lg">
                    {photoPosts.slice(0, 9).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setLightboxMedia({
                            url: p.media_url,
                            caption: p.content,
                            createdAt: p.created_at,
                          })
                        }
                        className="group relative aspect-square w-full overflow-hidden bg-[#E4E6EB]"
                      >
                        <img
                          src={p.media_url}
                          alt={p.content?.slice(0, 40) || 'Profile photo'}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Friends Preview Card */}
              <div className="fb-card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] font-bold text-[#050505]">Friends</h2>
                  <button
                    type="button"
                    onClick={() => setProfileTab('friends')}
                    className="rounded-md px-2.5 py-1.5 text-[15px] text-[#0866FF] hover:bg-[#F2F2F2]"
                  >
                    See all friends
                  </button>
                </div>
                <p className="text-[15px] text-[#65676B] mb-3 tabular-nums">
                  {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
                </p>
                {friends.length === 0 ? (
                  <p className="text-[14px] text-[#65676B]">No friends to show yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-x-2.5 gap-y-3">
                    {friends.slice(0, 9).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onOpenProfile(f.id)}
                        className="text-left group"
                      >
                        <div className="aspect-square w-full overflow-hidden rounded-lg bg-[#E4E6EB]">
                          {f.avatar_url ? (
                            <img
                              src={f.avatar_url}
                              alt={f.full_name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[#65676B]">
                              {f.full_name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="mt-1 truncate text-[13px] font-semibold text-[#050505] group-hover:underline">
                          {f.full_name}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <footer className="hidden lg:block px-1 text-[13px] text-[#65676B] leading-snug">
                Privacy · Terms · Advertising · Ad Choices · Cookies · More · Freebook © 2026
              </footer>
            </div>

            {/* RIGHT COLUMN: PERSONAL TIMELINE (COMPOSER + POSTS FILTER + POSTS) */}
            <div className="space-y-4 lg:col-span-7">
              {isOwn && (
                <div className="fb-card px-4 pt-3 pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar src={currentUser.avatar_url} name={currentUser.full_name} size={40} />
                    <button
                      type="button"
                      onClick={() => {
                        setPostMediaType('text');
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
                        setPostMediaType('video');
                        setComposerOpen(true);
                      }}
                      className="flex h-10 items-center justify-center gap-2 rounded-lg text-[13px] sm:text-[15px] font-semibold text-[#65676B] hover:bg-[#F2F2F2] whitespace-nowrap"
                    >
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
                        setPostMediaType('image');
                        setComposerOpen(true);
                      }}
                      className="flex h-10 items-center justify-center gap-2 rounded-lg text-[13px] sm:text-[15px] font-semibold text-[#65676B] hover:bg-[#F2F2F2] whitespace-nowrap"
                    >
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
                        setPostMediaType('text');
                        setPostFeeling('happy 😊');
                        setComposerOpen(true);
                      }}
                      className="flex h-10 items-center justify-center gap-2 rounded-lg text-[13px] sm:text-[15px] font-semibold text-[#65676B] hover:bg-[#F2F2F2] whitespace-nowrap"
                    >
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
              )}

              {/* Facebook Posts Header Bar (Filter + List/Grid View Switcher) */}
              <div className="fb-card px-4 pt-3 pb-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[20px] font-bold text-[#050505]">Posts</h2>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-md bg-[#E4E6EB] px-2.5 py-1.5 text-[14px] font-semibold text-[#050505]">
                      <SlidersHorizontal className="h-4 w-4 text-[#050505]" />
                      <select
                        aria-label="Filter timeline posts"
                        value={postFilter}
                        onChange={(e) => setPostFilter(e.target.value as any)}
                        className="bg-transparent text-[14px] font-semibold text-[#050505] outline-none cursor-pointer"
                      >
                        <option value="all">All posts</option>
                        <option value="photos">Photos</option>
                        <option value="videos">Videos</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 border-t border-[#E4E6EB] pt-1 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setTimelineView('list')}
                    className={`relative flex h-10 items-center justify-center gap-2 rounded-md text-[14px] font-semibold transition-colors ${
                      timelineView === 'list'
                        ? 'text-[#0866FF]'
                        : 'text-[#65676B] hover:bg-[#F2F2F2]'
                    }`}
                  >
                    <List className="h-4 w-4" />
                    <span>List view</span>
                    {timelineView === 'list' && (
                      <span className="absolute inset-x-3 -bottom-1.5 h-[3px] rounded-t bg-[#0866FF]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineView('grid')}
                    className={`relative flex h-10 items-center justify-center gap-2 rounded-md text-[14px] font-semibold transition-colors ${
                      timelineView === 'grid'
                        ? 'text-[#0866FF]'
                        : 'text-[#65676B] hover:bg-[#F2F2F2]'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                    <span>Grid view</span>
                    {timelineView === 'grid' && (
                      <span className="absolute inset-x-3 -bottom-1.5 h-[3px] rounded-t bg-[#0866FF]" />
                    )}
                  </button>
                </div>
              </div>

              {/* Timeline Posts */}
              {filteredPosts.length === 0 ? (
                <div className="fb-card p-10 text-center text-[15px] text-[#65676B]">
                  {postFilter === 'all'
                    ? 'No posts shared on this timeline yet.'
                    : `No ${postFilter} found on this timeline.`}
                </div>
              ) : timelineView === 'list' ? (
                filteredPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUser={currentUser}
                    onRefresh={loadProfile}
                    onOpenProfile={onOpenProfile}
                    onNavigate={onNavigate}
                    onFeedback={setFeedback}
                  />
                ))
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredPosts.map((post) => (
                    <div
                      key={post.id}
                      className="fb-card overflow-hidden flex flex-col justify-between"
                    >
                      {post.media_url && post.media_type === 'image' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxMedia({
                              url: post.media_url,
                              caption: post.content,
                              createdAt: post.created_at,
                            })
                          }
                          className="h-44 w-full overflow-hidden bg-[#F0F2F5]"
                        >
                          <img
                            src={post.media_url}
                            alt={post.content?.slice(0, 40) || 'Post media'}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover hover:scale-105 transition-transform duration-200"
                          />
                        </button>
                      ) : (
                        <div className="h-44 bg-[#F0F2F5] p-4 flex items-center justify-center text-center">
                          <p className="text-[15px] font-medium text-[#050505] line-clamp-5">
                            {post.content}
                          </p>
                        </div>
                      )}
                      <div className="p-3 space-y-2">
                        {post.media_url && post.content && (
                          <p className="text-[14px] text-[#050505] line-clamp-2">{post.content}</p>
                        )}
                        <div className="flex items-center justify-between text-[12px] text-[#65676B]">
                          <span>{formatRelativeTime(post.created_at)}</span>
                          <span className="tabular-nums">
                            {Number(post.reactions_count || 0)} reactions · {Number(post.comments_count || 0)} comments
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTimelineView('list')}
                          className="w-full rounded-md bg-[#F0F2F5] py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#E4E6EB]"
                        >
                          Open in timeline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ABOUT */}
        {profileTab === 'about' && (
          <div className="fb-card overflow-hidden grid lg:grid-cols-12">
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 space-y-1">
              <h2 className="px-3 py-2 text-[20px] font-bold text-[#050505]">About</h2>
              {[
                { id: 'overview', label: 'Overview' },
                { id: 'work', label: 'Work and education' },
                { id: 'places', label: 'Places lived' },
                { id: 'contact', label: 'Contact and basic info' },
              ].map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setAboutSection(sec.id as any)}
                  className={`flex w-full items-center rounded-lg px-3 py-2.5 text-left text-[15px] font-semibold transition-colors ${
                    aboutSection === sec.id
                      ? 'bg-[#E7F3FF] text-[#0866FF]'
                      : 'text-[#65676B] hover:bg-[#F2F2F2]'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 p-5 sm:p-6 space-y-5">
              {(aboutSection === 'overview' || aboutSection === 'work') && (
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Briefcase className="mt-0.5 h-6 w-6 text-[#65676B] shrink-0" />
                    <div>
                      <div className="text-[15px] text-[#050505]">
                        {user.work || 'No workplace to show'}
                      </div>
                      <div className="text-[13px] text-[#65676B]">Work & Role</div>
                    </div>
                  </div>
                  {isOwn && (
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      aria-label="Edit work"
                      className="rounded-full bg-[#E4E6EB] p-2 text-[#050505] hover:bg-[#D8DADF]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}

              {(aboutSection === 'overview' || aboutSection === 'places') && (
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-6 w-6 text-[#65676B] shrink-0" />
                    <div>
                      <div className="text-[15px] text-[#050505]">
                        Lives in <strong>{user.city || user.country || 'Global'}</strong>
                      </div>
                      <div className="text-[13px] text-[#65676B]">Current city</div>
                    </div>
                  </div>
                  {isOwn && (
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      aria-label="Edit city"
                      className="rounded-full bg-[#E4E6EB] p-2 text-[#050505] hover:bg-[#D8DADF]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}

              {(aboutSection === 'overview' || aboutSection === 'contact') && (
                <>
                  <div className="flex items-start gap-3">
                    <Globe className="mt-0.5 h-6 w-6 text-[#65676B] shrink-0" />
                    <div>
                      <div className="text-[15px] text-[#050505]">
                        {user.language === 'bn' ? 'বাংলা (Bengali) · English' : 'English'}
                      </div>
                      <div className="text-[13px] text-[#65676B]">
                        Languages · @{user.username}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Calendar className="mt-0.5 h-6 w-6 text-[#65676B] shrink-0" />
                    <div>
                      <div className="text-[15px] text-[#050505]">
                        Joined{' '}
                        {new Date(user.created_at).toLocaleDateString(undefined, {
                          month: 'long',
                          year: 'numeric',
                        })}
                      </div>
                      <div className="text-[13px] text-[#65676B]">
                        {user.birthday ? `Birthday: ${user.birthday}` : 'Freebook member'}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="border-t border-[#E4E6EB] pt-4">
                <div className="text-[13px] font-semibold text-[#65676B] mb-1">Bio</div>
                <p className="text-[15px] text-[#050505]">{user.bio || 'No bio added yet.'}</p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FRIENDS */}
        {profileTab === 'friends' && (
          <div className="fb-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-bold text-[#050505]">Friends</h2>
                <p className="text-[14px] text-[#65676B] tabular-nums">
                  {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
                </p>
              </div>
              <div className="flex h-9 w-full sm:w-64 items-center rounded-full bg-[#F0F2F5] px-3">
                <Search className="h-4 w-4 text-[#65676B] shrink-0" />
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Search Friends"
                  className="ml-2 w-full bg-transparent text-[14px] text-[#050505] placeholder-[#65676B] outline-none"
                />
              </div>
            </div>

            {filteredFriends.length === 0 ? (
              <p className="py-6 text-center text-[15px] text-[#65676B]">No friends match your search.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredFriends.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#E4E6EB] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(f.id)}
                      className="flex items-center gap-3 text-left min-w-0 group"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#E4E6EB]">
                        {f.avatar_url ? (
                          <img
                            src={f.avatar_url}
                            alt={f.full_name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[#65676B]">
                            {f.full_name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 font-semibold text-[16px] text-[#050505] group-hover:underline truncate">
                          <span className="truncate">{f.full_name}</span>
                          {Boolean(f.is_verified) && <VerifiedBadge size={14} />}
                        </div>
                        <div className="text-[13px] text-[#65676B] truncate">
                          {f.city || `@${f.username}`}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMessenger(f.id)}
                      className="fb-btn-secondary px-3 py-1.5 text-[14px] shrink-0"
                    >
                      Message
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PHOTOS */}
        {profileTab === 'photos' && (
          <div className="fb-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[20px] font-bold text-[#050505]">Photos</h2>
              <span className="text-[14px] text-[#65676B] tabular-nums">
                {photoPosts.length} {photoPosts.length === 1 ? 'photo' : 'photos'}
              </span>
            </div>
            {photoPosts.length === 0 ? (
              <p className="py-6 text-center text-[15px] text-[#65676B]">No photos shared yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {photoPosts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setLightboxMedia({
                        url: p.media_url,
                        caption: p.content,
                        createdAt: p.created_at,
                      })
                    }
                    className="group relative aspect-square w-full overflow-hidden rounded-lg bg-[#E4E6EB]"
                  >
                    <img
                      src={p.media_url}
                      alt={p.content?.slice(0, 40) || 'Photo'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: VIDEOS */}
        {profileTab === 'videos' && (
          <div className="mx-auto max-w-[680px] space-y-4">
            <div className="fb-card px-4 py-3 flex items-center justify-between">
              <h2 className="text-[20px] font-bold text-[#050505]">Videos</h2>
              <span className="text-[14px] text-[#65676B] tabular-nums">
                {videoPosts.length} {videoPosts.length === 1 ? 'video' : 'videos'}
              </span>
            </div>
            {videoPosts.length === 0 ? (
              <div className="fb-card p-8 text-center text-[15px] text-[#65676B]">
                No videos uploaded yet.
              </div>
            ) : (
              videoPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  onRefresh={loadProfile}
                  onOpenProfile={onOpenProfile}
                  onNavigate={onNavigate}
                  onFeedback={setFeedback}
                />
              ))
            )}
          </div>
        )}
      </div>

      {/* EDIT PROFILE MODAL */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-[680px] rounded-lg bg-white shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="relative border-b border-[#CED0D4] py-4 text-center shrink-0">
              <h3 className="text-[20px] font-bold text-[#050505]">Edit profile</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="absolute right-4 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#65676B] hover:bg-[#D8DADF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-6 fb-scrollbar">
              {/* Profile Picture Picker */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[17px] font-bold text-[#050505]">Profile picture</h4>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <Avatar src={form.avatarUrl} name={form.fullName || user.full_name} size={84} />
                  <div className="flex-1 min-w-[200px] space-y-2">
                    <div className="flex items-center gap-2">
                      {PRESET_AVATARS.map((url) => (
                        <button
                          key={url}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, avatarUrl: url }))}
                          className={`rounded-full p-0.5 transition-all ${
                            form.avatarUrl === url ? 'ring-2 ring-[#0866FF]' : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          <Avatar src={url} name="Preset" size={44} />
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={form.avatarUrl}
                      onChange={(e) => setForm((f) => ({ ...f, avatarUrl: e.target.value }))}
                      placeholder="Custom avatar URL (/src/assets/images/... or https://...)"
                      className="fb-input w-full px-3 py-1.5 text-[13px]"
                    />
                  </div>
                </div>
              </div>

              {/* Cover Photo Picker */}
              <div className="space-y-3 border-t border-[#E4E6EB] pt-5">
                <h4 className="text-[17px] font-bold text-[#050505]">Cover photo</h4>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_COVERS.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, coverUrl: url }))}
                      className={`overflow-hidden rounded-lg border-2 ${
                        form.coverUrl === url ? 'border-[#0866FF]' : 'border-transparent'
                      }`}
                    >
                      <img src={url} alt="Preset cover" referrerPolicy="no-referrer" className="h-24 w-full object-cover" />
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={form.coverUrl}
                  onChange={(e) => setForm((f) => ({ ...f, coverUrl: e.target.value }))}
                  placeholder="Custom cover photo URL"
                  className="fb-input w-full px-3 py-1.5 text-[13px]"
                />
              </div>

              {/* Bio & Intro Details */}
              <div className="space-y-3 border-t border-[#E4E6EB] pt-5">
                <h4 className="text-[17px] font-bold text-[#050505]">Intro details</h4>
                <div>
                  <label className="text-[14px] font-semibold text-[#050505]">Full name</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="fb-input mt-1 w-full px-3 py-2 text-[15px]"
                  />
                </div>
                <div>
                  <label className="text-[14px] font-semibold text-[#050505]">Bio</label>
                  <textarea
                    rows={2}
                    value={form.bio}
                    onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                    className="fb-input mt-1 w-full px-3 py-2 text-[15px]"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[14px] font-semibold text-[#050505]">Work & Role</label>
                    <input
                      type="text"
                      value={form.work}
                      onChange={(e) => setForm((f) => ({ ...f, work: e.target.value }))}
                      className="fb-input mt-1 w-full px-3 py-2 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="text-[14px] font-semibold text-[#050505]">Current City</label>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                      className="fb-input mt-1 w-full px-3 py-2 text-[15px]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#CED0D4] px-5 py-3.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="fb-btn-secondary px-4 py-2 text-[14px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="fb-btn-primary px-5 py-2 text-[14px]"
              >
                {savingProfile ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE POST MODAL (TIMELINE COMPOSER) */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handlePublishPost}
            className="w-full max-w-[500px] rounded-lg bg-white shadow-2xl overflow-hidden"
          >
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
                    {postFeeling && (
                      <span className="font-normal text-[#65676B]"> is feeling {postFeeling}</span>
                    )}
                  </div>
                  <select
                    value={postAudience}
                    onChange={(e) => setPostAudience(e.target.value as any)}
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
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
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
                        onClick={() => setPostMediaType(mt)}
                        className={`rounded-md px-2.5 py-1 text-[12px] font-semibold capitalize ${
                          postMediaType === mt
                            ? 'bg-[#E7F3FF] text-[#0866FF]'
                            : 'bg-[#F0F2F5] text-[#65676B]'
                        }`}
                      >
                        {mt}
                      </button>
                    ))}
                  </div>
                </div>

                {postMediaType !== 'text' && (
                  <input
                    type="text"
                    value={postMediaUrl}
                    onChange={(e) => setPostMediaUrl(e.target.value)}
                    placeholder="Media URL (/src/assets/images/... or https://...)"
                    className="fb-input w-full px-3 py-1.5 text-[13px]"
                  />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={postFeeling}
                    onChange={(e) => setPostFeeling(e.target.value)}
                    className="fb-input px-2.5 py-1.5 text-[13px]"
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
                    value={postLocation}
                    onChange={(e) => setPostLocation(e.target.value)}
                    placeholder="Check in location"
                    className="fb-input px-2.5 py-1.5 text-[13px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!postContent.trim() || publishingPost}
                className="w-full rounded-md bg-[#0866FF] py-2.5 text-[15px] font-semibold text-white hover:bg-[#0055E5] disabled:bg-[#E4E6EB] disabled:text-[#BCC0C4]"
              >
                {publishingPost ? 'Posting...' : 'Post'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE STORY MODAL */}
      {createStoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handlePublishStory}
            className="w-full max-w-md rounded-lg bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#CED0D4] pb-3">
              <h3 className="text-[20px] font-bold text-[#050505]">Create story</h3>
              <button
                type="button"
                onClick={() => setCreateStoryOpen(false)}
                className="rounded-full bg-[#E4E6EB] p-1.5"
              >
                <X className="h-5 w-5 text-[#65676B]" />
              </button>
            </div>
            <textarea
              rows={3}
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              placeholder="Write something for your story..."
              className="fb-input w-full p-3 text-[15px]"
            />
            <div>
              <label className="text-[13px] font-semibold text-[#050505]">Story image URL</label>
              <input
                type="text"
                value={storyImageUrl}
                onChange={(e) => setStoryImageUrl(e.target.value)}
                className="fb-input mt-1 w-full px-3 py-2 text-[13px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateStoryOpen(false)}
                className="fb-btn-secondary px-4 py-2 text-[14px]"
              >
                Cancel
              </button>
              <button type="submit" className="fb-btn-primary px-5 py-2 text-[14px]">
                Share to story
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PHOTO / MEDIA LIGHTBOX MODAL */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="relative max-w-4xl w-full flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              aria-label="Close photo"
              className="fixed right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxMedia.url}
              alt={lightboxMedia.caption || 'Profile media'}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain shadow-2xl"
            />
            {(lightboxMedia.caption || lightboxMedia.createdAt) && (
              <div className="mt-3 max-w-2xl text-center text-white">
                {lightboxMedia.caption && (
                  <p className="text-[15px] leading-snug">{lightboxMedia.caption}</p>
                )}
                {lightboxMedia.createdAt && (
                  <p className="mt-1 text-[12px] text-white/70">
                    {formatRelativeTime(lightboxMedia.createdAt)}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
