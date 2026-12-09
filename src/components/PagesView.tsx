import React, { useEffect, useState } from 'react';
import {
  Flag,
  Compass,
  Bookmark,
  Settings,
  Search,
  Plus,
  Check,
  Users,
  Globe,
  MessageCircle,
  ArrowLeft,
  X,
  BarChart3,
  Eye,
  FileText,
  Image as ImageIcon,
  PenSquare,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, VerifiedBadge } from './FbShared';
import { PostCard } from './PostCard';

const PRESET_PAGE_COVERS = [
  '/src/assets/images/cover_creator_studio_1796709436030.jpg',
  '/src/assets/images/story_dhaka_street_1796710864952.jpg',
  '/src/assets/images/mkt_audio_interface_1796714452158.jpg',
  '/src/assets/images/cover_profile_urban_1796710866199.jpg',
];

const PRESET_PAGE_AVATARS = [
  '/src/assets/images/avatar_creator_alex_1796709435588.jpg',
  '/src/assets/images/avatar_creator_nadia_1796709435008.jpg',
  '/src/assets/images/ad_creative_tech_1796709435449.jpg',
  '/src/assets/images/avatar_tariq_engineer_1796710865025.jpg',
];

function SafeImg({
  src,
  alt,
  className = '',
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-[#E7F3FF] via-[#F0F2F5] to-[#E4E6EB] text-[#65676B] ${className}`}>
        <ImageIcon className="h-7 w-7 text-[#0866FF]" />
      </div>
    );
  }
  return <img src={src} alt={alt} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={className} />;
}

export function PagesView({
  currentUser,
  onOpenProfile,
  onOpenMessenger,
  onNavigate,
}: {
  currentUser: any;
  onOpenProfile: (userId: string) => void;
  onOpenMessenger: (peerId?: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const [scope, setScope] = useState<'discover' | 'yours' | 'following'>('discover');
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [pageTab, setPageTab] = useState<'posts' | 'about' | 'followers' | 'manage'>('posts');

  const [pages, setPages] = useState<any[]>([]);
  const [pageDetail, setPageDetail] = useState<{ page: any; posts: any[]; followers: any[] } | null>(null);
  const [search, setSearch] = useState('');
  const [followerSearch, setFollowerSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Create Page Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Media & Studio');
  const [newDesc, setNewDesc] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newCover, setNewCover] = useState(PRESET_PAGE_COVERS[0]);
  const [creating, setCreating] = useState(false);

  // Page Post Composer
  const [postText, setPostText] = useState('');
  const [postMediaUrl, setPostMediaUrl] = useState('');
  const [postMediaType, setPostMediaType] = useState<'text' | 'image'>('text');
  const [posting, setPosting] = useState(false);

  // Manage Form
  const [manageForm, setManageForm] = useState({
    name: '',
    category: '',
    description: '',
    website: '',
    coverUrl: '',
    avatarUrl: '',
  });
  const [savingManage, setSavingManage] = useState(false);

  async function loadPages() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/pages');
      setPages(res.pages || []);
    } finally {
      setLoading(false);
    }
  }

  async function loadPageDetail(pid: string) {
    setDetailLoading(true);
    try {
      const res = await apiFetch(`/api/pages/${pid}`);
      setPageDetail(res);
      setManageForm({
        name: res.page.name || '',
        category: res.page.category || '',
        description: res.page.description || '',
        website: res.page.website || '',
        coverUrl: res.page.cover_url || PRESET_PAGE_COVERS[0],
        avatarUrl: res.page.avatar_url || PRESET_PAGE_AVATARS[0],
      });
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadPages();
  }, []);

  useEffect(() => {
    if (selectedPageId) {
      loadPageDetail(selectedPageId);
      setPageTab('posts');
    } else {
      setPageDetail(null);
    }
  }, [selectedPageId]);

  async function handleToggleFollow(pid: string, e?: React.MouseEvent) {
    e?.stopPropagation();
    const res = await apiFetch(`/api/pages/${pid}/follow`, { method: 'POST' });
    setFeedback(res.following ? 'You are now following this Page.' : 'Unfollowed Page.');
    await loadPages();
    if (selectedPageId === pid) {
      await loadPageDetail(pid);
    }
  }

  async function handleCreatePage(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await apiFetch('/api/pages', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          category: newCategory.trim() || 'Digital Creator',
          description: newDesc.trim(),
          website: newWebsite.trim() || undefined,
          coverUrl: newCover,
        }),
      });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setNewWebsite('');
      setFeedback(`Page "${res.page.name}" created.`);
      await loadPages();
      setSelectedPageId(res.page.id);
    } finally {
      setCreating(false);
    }
  }

  async function handlePublishPagePost(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPageId || !postText.trim()) return;
    setPosting(true);
    try {
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          content: postText.trim(),
          pageId: selectedPageId,
          mediaType: postMediaType,
          mediaUrl: postMediaType === 'image' && postMediaUrl.trim() ? postMediaUrl.trim() : undefined,
        }),
      });
      setPostText('');
      setPostMediaUrl('');
      setPostMediaType('text');
      setFeedback('Published update to Page timeline.');
      await loadPageDetail(selectedPageId);
    } finally {
      setPosting(false);
    }
  }

  async function handleSaveManage(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPageId) return;
    setSavingManage(true);
    try {
      await apiFetch(`/api/pages/${selectedPageId}`, {
        method: 'PATCH',
        body: JSON.stringify(manageForm),
      });
      setFeedback('Page settings saved.');
      await loadPages();
      await loadPageDetail(selectedPageId);
    } finally {
      setSavingManage(false);
    }
  }

  const q = search.trim().toLowerCase();
  const visiblePages = pages.filter((pg) => {
    if (scope === 'yours' && !pg.is_owner) return false;
    if (scope === 'following' && !pg.is_following) return false;
    if (q) {
      return (
        pg.name.toLowerCase().includes(q) ||
        (pg.category || '').toLowerCase().includes(q) ||
        (pg.description || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const yourPages = pages.filter((p) => p.is_owner);
  const filteredFollowers = (pageDetail?.followers || []).filter((f) => {
    if (!followerSearch.trim()) return true;
    const fq = followerSearch.trim().toLowerCase();
    return f.full_name.toLowerCase().includes(fq) || (f.city || '').toLowerCase().includes(fq);
  });

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-56px)] bg-[#F0F2F5]">
      {/* LEFT STICKY SIDEBAR */}
      <aside className="w-full lg:w-[320px] xl:w-[360px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:overflow-y-auto fb-scrollbar">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h1 className="text-[24px] font-bold text-[#050505]">Pages</h1>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1 rounded-md bg-[#E7F3FF] px-3 py-1.5 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] lg:hidden"
          >
            <Plus className="h-4 w-4" />
            <span>Create</span>
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#65676B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (selectedPageId) setSelectedPageId(null);
            }}
            placeholder="Search Pages"
            className="h-9 w-full rounded-full bg-[#F0F2F5] pl-9 pr-4 text-[14px] text-[#050505] placeholder-[#65676B] outline-none focus:bg-white focus:ring-2 focus:ring-[#0866FF]"
          />
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Compass}
              label="Discover Pages"
              active={!selectedPageId && scope === 'discover'}
              onClick={() => {
                setSelectedPageId(null);
                setScope('discover');
              }}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Flag}
              label={`Your Pages (${yourPages.length})`}
              active={!selectedPageId && scope === 'yours'}
              onClick={() => {
                setSelectedPageId(null);
                setScope('yours');
              }}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Bookmark}
              label="Followed Pages"
              active={!selectedPageId && scope === 'following'}
              onClick={() => {
                setSelectedPageId(null);
                setScope('following');
              }}
            />
          </div>
        </nav>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="hidden lg:flex mt-3 w-full items-center justify-center gap-1.5 rounded-md bg-[#E7F3FF] px-4 py-2 text-[15px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
        >
          <Plus className="h-4 w-4" />
          <span>Create new Page</span>
        </button>

        {yourPages.length > 0 && (
          <div className="hidden lg:block mt-4 pt-3 border-t border-[#CED0D4]">
            <div className="px-2 mb-2 text-[15px] font-semibold text-[#65676B]">Pages you manage</div>
            <div className="space-y-1">
              {yourPages.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => setSelectedPageId(pg.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${
                    selectedPageId === pg.id ? 'bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
                  }`}
                >
                  <Avatar src={pg.avatar_url || pg.owner_avatar} name={pg.name} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-semibold text-[#050505] truncate">{pg.name}</div>
                    <div className="text-[12px] text-[#65676B] truncate">
                      {Number(pg.followers_count || 0).toLocaleString()} followers
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 min-w-0 pb-20">
        {feedback && (
          <div className="mx-auto max-w-[1040px] px-4 pt-4">
            <div className="fb-card flex items-center justify-between gap-2 bg-[#E7F3FF] px-4 py-2.5 text-[14px] font-medium text-[#050505]">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback('')} className="text-[13px] font-semibold text-[#0866FF] hover:underline">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {selectedPageId && pageDetail?.page ? (
          /* DEDICATED PAGE PROFILE VIEW */
          <div>
            {/* White Facebook Page Header */}
            <div className="bg-white border-b border-[#CED0D4]">
              <div className="mx-auto max-w-[1060px]">
                {/* Cover Photo */}
                <div className="relative h-48 sm:h-72 lg:h-80 w-full overflow-hidden sm:rounded-b-lg bg-[#E4E6EB]">
                  <SafeImg
                    src={pageDetail.page.cover_url}
                    alt={pageDetail.page.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedPageId(null)}
                    className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-black/60 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-black/75"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>All Pages</span>
                  </button>
                </div>

                {/* Page Identity & Primary Actions */}
                <div className="px-4 sm:px-6 pb-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10 sm:-mt-12 relative z-10">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                      <div className="h-28 w-28 sm:h-36 sm:w-36 rounded-full border-4 border-white bg-white overflow-hidden shadow-md shrink-0">
                        <SafeImg
                          src={pageDetail.page.avatar_url || pageDetail.page.owner_avatar}
                          alt={pageDetail.page.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="pb-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h2 className="text-[26px] sm:text-[30px] font-bold text-[#050505] leading-tight">
                            {pageDetail.page.name}
                          </h2>
                          {Boolean(pageDetail.page.is_verified) && <VerifiedBadge size={18} />}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[14px] text-[#65676B]">
                          <span className="font-medium text-[#050505]">{pageDetail.page.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {Number(pageDetail.page.followers_count || 0).toLocaleString()} followers
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {Number(pageDetail.page.page_visits || 0).toLocaleString()} visits
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pb-1">
                      <button
                        type="button"
                        onClick={() => handleToggleFollow(pageDetail.page.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[14px] font-semibold transition-colors ${
                          pageDetail.page.is_following
                            ? 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                            : 'bg-[#0866FF] text-white hover:bg-[#0055E5]'
                        }`}
                      >
                        {pageDetail.page.is_following ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{pageDetail.page.is_following ? 'Following' : 'Follow'}</span>
                      </button>

                      {pageDetail.page.owner_user_id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => onOpenMessenger(pageDetail.page.owner_user_id)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#E4E6EB] px-4 py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                        >
                          <MessageCircle className="h-4 w-4" />
                          <span>Message</span>
                        </button>
                      )}

                      {pageDetail.page.is_owner && (
                        <button
                          type="button"
                          onClick={() => setPageTab('manage')}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#E7F3FF] px-4 py-2 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
                        >
                          <Settings className="h-4 w-4" />
                          <span>Manage</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Page Navigation Tabs */}
                  <div className="mt-4 pt-1 border-t border-[#CED0D4] flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {[
                      { id: 'posts', label: 'Posts' },
                      { id: 'about', label: 'About' },
                      { id: 'followers', label: `Followers (${pageDetail.followers.length})` },
                      ...(pageDetail.page.is_owner ? [{ id: 'manage', label: 'Manage Page' }] : []),
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPageTab(tab.id as any)}
                        className={`relative px-4 py-3 text-[15px] font-semibold whitespace-nowrap shrink-0 rounded-md transition-colors ${
                          pageTab === tab.id ? 'text-[#0866FF]' : 'text-[#65676B] hover:bg-[#F2F2F2]'
                        }`}
                      >
                        {tab.label}
                        {pageTab === tab.id && (
                          <span className="absolute bottom-0 inset-x-2 h-[3px] rounded-t bg-[#0866FF]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Page Tab Content */}
            <div className="mx-auto max-w-[1060px] p-4 sm:p-6">
              {detailLoading ? (
                <div className="fb-card p-8 text-center text-[15px] text-[#65676B]">Loading Page...</div>
              ) : pageTab === 'posts' ? (
                <div className="grid gap-4 lg:grid-cols-12 items-start">
                  {/* Left Intro Column */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="fb-card p-4 space-y-3">
                      <h3 className="text-[18px] font-bold text-[#050505]">Intro</h3>
                      {pageDetail.page.description && (
                        <p className="text-[14px] text-[#050505] leading-relaxed">{pageDetail.page.description}</p>
                      )}
                      <div className="space-y-2 pt-1 text-[14px] text-[#050505]">
                        <div className="flex items-center gap-2.5">
                          <Flag className="h-4 w-4 text-[#65676B] shrink-0" />
                          <span>Page · {pageDetail.page.category}</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <Users className="h-4 w-4 text-[#65676B] shrink-0" />
                          <span className="tabular-nums">
                            {Number(pageDetail.page.followers_count || 0).toLocaleString()} followers
                          </span>
                        </div>
                        {pageDetail.page.website && (
                          <div className="flex items-center gap-2.5">
                            <Globe className="h-4 w-4 text-[#65676B] shrink-0" />
                            <a
                              href={pageDetail.page.website}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#0866FF] hover:underline truncate inline-flex items-center gap-1"
                            >
                              <span className="truncate">{pageDetail.page.website}</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            </a>
                          </div>
                        )}
                      </div>
                      <div className="pt-2 border-t border-[#CED0D4] flex items-center justify-between">
                        <span className="text-[13px] text-[#65676B]">Managed by</span>
                        <button
                          type="button"
                          onClick={() => onOpenProfile(pageDetail.page.owner_user_id)}
                          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#050505] hover:underline"
                        >
                          <Avatar src={pageDetail.page.owner_avatar} name={pageDetail.page.owner_name} size={22} />
                          <span>{pageDetail.page.owner_name}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Timeline Column */}
                  <div className="lg:col-span-7 space-y-4">
                    {pageDetail.page.is_owner && (
                      <form onSubmit={handlePublishPagePost} className="fb-card p-4 space-y-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar src={pageDetail.page.avatar_url} name={pageDetail.page.name} size={40} />
                          <input
                            type="text"
                            value={postText}
                            onChange={(e) => setPostText(e.target.value)}
                            placeholder={`Post an update as ${pageDetail.page.name}...`}
                            className="flex-1 rounded-full bg-[#F0F2F5] px-4 py-2 text-[15px] text-[#050505] placeholder-[#65676B] outline-none focus:bg-white focus:ring-2 focus:ring-[#0866FF]"
                          />
                        </div>
                        {postMediaType === 'image' && (
                          <input
                            type="text"
                            value={postMediaUrl}
                            onChange={(e) => setPostMediaUrl(e.target.value)}
                            placeholder="Image URL (/src/assets/images/... or https://...)"
                            className="fb-input text-[14px]"
                          />
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-[#CED0D4]">
                          <button
                            type="button"
                            onClick={() => setPostMediaType(postMediaType === 'image' ? 'text' : 'image')}
                            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] font-semibold text-[#65676B] hover:bg-[#F2F2F2]"
                          >
                            <ImageIcon className="h-4 w-4 text-[#45BD62]" />
                            <span>{postMediaType === 'image' ? 'Remove Photo' : 'Add Photo'}</span>
                          </button>
                          <button
                            type="submit"
                            disabled={posting || !postText.trim()}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#0866FF] px-4 py-1.5 text-[14px] font-semibold text-white hover:bg-[#0055E5] disabled:opacity-50"
                          >
                            <PenSquare className="h-4 w-4" />
                            <span>{posting ? 'Publishing...' : 'Publish'}</span>
                          </button>
                        </div>
                      </form>
                    )}

                    {pageDetail.posts.length === 0 ? (
                      <div className="fb-card p-8 text-center text-[15px] text-[#65676B]">
                        No posts published on this Page yet.
                      </div>
                    ) : (
                      pageDetail.posts.map((post) => (
                        <PostCard
                          key={post.id}
                          post={post}
                          currentUser={currentUser}
                          onRefresh={() => loadPageDetail(pageDetail.page.id)}
                          onOpenProfile={onOpenProfile}
                          onNavigate={onNavigate}
                          onFeedback={setFeedback}
                        />
                      ))
                    )}
                  </div>
                </div>
              ) : pageTab === 'about' ? (
                <div className="fb-card p-6 max-w-[740px] space-y-4">
                  <h3 className="text-[20px] font-bold text-[#050505]">About {pageDetail.page.name}</h3>
                  <p className="text-[15px] text-[#050505] leading-relaxed">{pageDetail.page.description}</p>
                  <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[#CED0D4] text-[14px]">
                    <div>
                      <div className="text-[#65676B]">Category</div>
                      <div className="font-semibold text-[#050505]">{pageDetail.page.category}</div>
                    </div>
                    <div>
                      <div className="text-[#65676B]">Followers</div>
                      <div className="font-semibold text-[#050505] tabular-nums">
                        {Number(pageDetail.page.followers_count || 0).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#65676B]">Page Admin</div>
                      <button
                        type="button"
                        onClick={() => onOpenProfile(pageDetail.page.owner_user_id)}
                        className="font-semibold text-[#0866FF] hover:underline"
                      >
                        {pageDetail.page.owner_name}
                      </button>
                    </div>
                    {pageDetail.page.website && (
                      <div>
                        <div className="text-[#65676B]">Website</div>
                        <a
                          href={pageDetail.page.website}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[#0866FF] hover:underline break-all"
                        >
                          {pageDetail.page.website}
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              ) : pageTab === 'followers' ? (
                <div className="fb-card p-5 max-w-[820px] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-[19px] font-bold text-[#050505]">Page Followers</h3>
                      <p className="text-[13px] text-[#65676B] tabular-nums">
                        {Number(pageDetail.page.followers_count || 0).toLocaleString()} total followers ·{' '}
                        {pageDetail.followers.length} community members listed
                      </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#65676B]" />
                      <input
                        type="text"
                        value={followerSearch}
                        onChange={(e) => setFollowerSearch(e.target.value)}
                        placeholder="Search followers"
                        className="h-9 w-full rounded-full bg-[#F0F2F5] pl-9 pr-4 text-[14px] text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
                      />
                    </div>
                  </div>
                  {filteredFollowers.length === 0 ? (
                    <div className="py-6 text-center text-[14px] text-[#65676B]">No followers match your search.</div>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-3">
                      {filteredFollowers.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[#CED0D4] p-3"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenProfile(f.id)}
                            className="flex items-center gap-3 text-left min-w-0"
                          >
                            <Avatar src={f.avatar_url} name={f.full_name} size={44} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 font-semibold text-[15px] text-[#050505] truncate">
                                <span>{f.full_name}</span>
                                {Boolean(f.is_verified) && <VerifiedBadge size={14} />}
                              </div>
                              <div className="text-[13px] text-[#65676B] truncate">{f.city || f.work || 'Freebook Member'}</div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenProfile(f.id)}
                            className="rounded-md bg-[#E4E6EB] px-3 py-1.5 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF] shrink-0"
                          >
                            Profile
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* PAGE MANAGEMENT TAB */
                <div className="grid gap-4 lg:grid-cols-12 items-start">
                  <div className="lg:col-span-4 space-y-3">
                    <div className="fb-card p-4 space-y-3">
                      <h3 className="text-[17px] font-bold text-[#050505]">Page Overview</h3>
                      <div className="grid grid-cols-1 gap-2.5 text-[14px]">
                        <div className="flex items-center justify-between rounded-lg bg-[#F0F2F5] px-3 py-2.5">
                          <span className="inline-flex items-center gap-2 text-[#65676B]">
                            <Users className="h-4 w-4 text-[#0866FF]" />
                            Followers
                          </span>
                          <span className="font-bold text-[#050505] tabular-nums">
                            {Number(pageDetail.page.followers_count || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[#F0F2F5] px-3 py-2.5">
                          <span className="inline-flex items-center gap-2 text-[#65676B]">
                            <Eye className="h-4 w-4 text-[#0866FF]" />
                            Page visits
                          </span>
                          <span className="font-bold text-[#050505] tabular-nums">
                            {Number(pageDetail.page.page_visits || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[#F0F2F5] px-3 py-2.5">
                          <span className="inline-flex items-center gap-2 text-[#65676B]">
                            <FileText className="h-4 w-4 text-[#0866FF]" />
                            Published posts
                          </span>
                          <span className="font-bold text-[#050505] tabular-nums">{pageDetail.posts.length}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('pro')}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#E7F3FF] py-2 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
                      >
                        <BarChart3 className="h-4 w-4" />
                        <span>Open Professional Dashboard</span>
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleSaveManage} className="lg:col-span-8 fb-card p-5 space-y-4">
                    <h3 className="text-[19px] font-bold text-[#050505]">Page Management Settings</h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[13px] font-semibold text-[#050505] mb-1">Page name</label>
                        <input
                          type="text"
                          required
                          value={manageForm.name}
                          onChange={(e) => setManageForm({ ...manageForm, name: e.target.value })}
                          className="fb-input text-[14px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-semibold text-[#050505] mb-1">Category</label>
                        <input
                          type="text"
                          required
                          value={manageForm.category}
                          onChange={(e) => setManageForm({ ...manageForm, category: e.target.value })}
                          className="fb-input text-[14px]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-semibold text-[#050505] mb-1">Bio / Description</label>
                      <textarea
                        rows={3}
                        value={manageForm.description}
                        onChange={(e) => setManageForm({ ...manageForm, description: e.target.value })}
                        className="w-full rounded-md border border-[#CED0D4] px-3 py-2 text-[14px] text-[#050505] outline-none focus:border-[#0866FF]"
                      />
                    </div>

                    <div>
                      <label className="block text-[13px] font-semibold text-[#050505] mb-1">Website URL</label>
                      <input
                        type="text"
                        value={manageForm.website}
                        onChange={(e) => setManageForm({ ...manageForm, website: e.target.value })}
                        placeholder="https://..."
                        className="fb-input text-[14px]"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[13px] font-semibold text-[#050505] mb-1">Cover photo</label>
                        <div className="grid grid-cols-4 gap-1.5 mb-2">
                          {PRESET_PAGE_COVERS.map((url) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setManageForm({ ...manageForm, coverUrl: url })}
                              className={`overflow-hidden rounded border-2 ${
                                manageForm.coverUrl === url ? 'border-[#0866FF]' : 'border-transparent'
                              }`}
                            >
                              <img src={url} alt="Cover option" referrerPolicy="no-referrer" className="h-10 w-full object-cover" />
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={manageForm.coverUrl}
                          onChange={(e) => setManageForm({ ...manageForm, coverUrl: e.target.value })}
                          className="fb-input text-[13px]"
                        />
                      </div>

                      <div>
                        <label className="block text-[13px] font-semibold text-[#050505] mb-1">Page avatar</label>
                        <div className="grid grid-cols-4 gap-1.5 mb-2">
                          {PRESET_PAGE_AVATARS.map((url) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setManageForm({ ...manageForm, avatarUrl: url })}
                              className={`overflow-hidden rounded border-2 ${
                                manageForm.avatarUrl === url ? 'border-[#0866FF]' : 'border-transparent'
                              }`}
                            >
                              <img src={url} alt="Avatar option" referrerPolicy="no-referrer" className="h-10 w-full object-cover" />
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={manageForm.avatarUrl}
                          onChange={(e) => setManageForm({ ...manageForm, avatarUrl: e.target.value })}
                          className="fb-input text-[13px]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-2 border-t border-[#CED0D4]">
                      <button
                        type="submit"
                        disabled={savingManage}
                        className="rounded-md bg-[#0866FF] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] disabled:opacity-50"
                      >
                        {savingManage ? 'Saving...' : 'Save changes'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* PAGES HOME / DISCOVERY GRID */
          <div className="mx-auto max-w-[1060px] p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[20px] font-bold text-[#050505]">
                  {scope === 'yours'
                    ? 'Your Pages'
                    : scope === 'following'
                    ? 'Pages you follow'
                    : 'Discover Pages'}
                </h2>
                <p className="text-[13px] text-[#65676B]">
                  Connect with verified creators, studios, and brands across Freebook.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5]"
              >
                <Plus className="h-4 w-4" />
                <span>Create Page</span>
              </button>
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="fb-card h-64 animate-pulse bg-white" />
                ))}
              </div>
            ) : visiblePages.length === 0 ? (
              <div className="fb-card p-10 text-center space-y-3">
                <Flag className="h-10 w-10 mx-auto text-[#65676B]" />
                <h3 className="text-[18px] font-bold text-[#050505]">No Pages found</h3>
                <p className="text-[14px] text-[#65676B]">
                  {scope === 'following'
                    ? 'Follow Pages you care about to see their updates and posts.'
                    : 'Create a new Page to publish updates and grow followers.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visiblePages.map((pg) => (
                  <div key={pg.id} className="fb-card overflow-hidden flex flex-col justify-between">
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedPageId(pg.id)}
                        className="relative block h-32 w-full bg-[#E4E6EB] text-left"
                      >
                        <SafeImg src={pg.cover_url} alt={pg.name} className="h-full w-full object-cover" />
                      </button>
                      <div className="px-4 pb-3">
                        <div className="-mt-7 mb-2 flex items-end justify-between">
                          <button
                            type="button"
                            onClick={() => setSelectedPageId(pg.id)}
                            className="h-16 w-16 rounded-full border-4 border-white bg-white overflow-hidden shadow-sm"
                          >
                            <SafeImg
                              src={pg.avatar_url || pg.owner_avatar}
                              alt={pg.name}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPageId(pg.id)}
                          className="flex items-center gap-1 text-[17px] font-bold text-[#050505] hover:underline text-left"
                        >
                          <span className="truncate">{pg.name}</span>
                          {Boolean(pg.is_verified) && <VerifiedBadge size={14} />}
                        </button>
                        <div className="mt-0.5 text-[13px] text-[#65676B]">
                          {pg.category} ·{' '}
                          <span className="tabular-nums">{Number(pg.followers_count || 0).toLocaleString()}</span> followers
                        </div>
                        {pg.description && (
                          <p className="mt-2 text-[13px] text-[#65676B] line-clamp-2">{pg.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => handleToggleFollow(pg.id, e)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-[14px] font-semibold transition-colors ${
                          pg.is_following
                            ? 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                            : 'bg-[#E7F3FF] text-[#0866FF] hover:bg-[#DCEBFF]'
                        }`}
                      >
                        {pg.is_following ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{pg.is_following ? 'Following' : 'Follow'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedPageId(pg.id)}
                        className="rounded-md bg-[#E4E6EB] px-3.5 py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                      >
                        View
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CREATE PAGE MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-[500px] rounded-xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#CED0D4] px-5 py-3.5">
              <h2 className="text-[20px] font-bold text-[#050505]">Create a Page</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePage} className="p-5 space-y-3.5">
              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Page name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Dhaka Cinema Lab"
                  className="fb-input text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Category</label>
                <input
                  type="text"
                  required
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Media & Studio, Education, Brand..."
                  className="fb-input text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Bio / Description</label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Tell people what your Page is about..."
                  className="w-full rounded-md border border-[#CED0D4] px-3 py-2 text-[14px] text-[#050505] outline-none focus:border-[#0866FF]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Cover image</label>
                <div className="grid grid-cols-4 gap-2">
                  {PRESET_PAGE_COVERS.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setNewCover(url)}
                      className={`overflow-hidden rounded-md border-2 ${
                        newCover === url ? 'border-[#0866FF]' : 'border-transparent'
                      }`}
                    >
                      <img src={url} alt="Preset cover" referrerPolicy="no-referrer" className="h-12 w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#CED0D4]">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md bg-[#E4E6EB] px-4 py-2 text-[14px] font-semibold text-[#050505]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newName.trim()}
                  className="rounded-md bg-[#0866FF] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Page'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
