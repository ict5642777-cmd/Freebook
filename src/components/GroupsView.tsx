import React, { useEffect, useState } from 'react';
import {
  Users,
  Compass,
  Newspaper,
  Search,
  Plus,
  Globe,
  Lock,
  Check,
  Shield,
  Settings,
  Camera,
  ArrowLeft,
  X,
  UserMinus,
  Share2,
  Image as ImageIcon,
  Calendar,
  LogOut,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, VerifiedBadge } from './FbShared';
import { PostCard } from './PostCard';

const PRESET_GROUP_COVERS = [
  '/src/assets/images/cover_creator_studio_1796709436030.jpg',
  '/src/assets/images/story_dhaka_street_1796710864952.jpg',
  '/src/assets/images/story_camera_rig_1796710867759.jpg',
  '/src/assets/images/cover_profile_urban_1796710866199.jpg',
];

export function GroupsView({
  currentUser,
  onOpenProfile,
  onNavigate,
}: {
  currentUser: any;
  onOpenProfile: (userId: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const [sidebarMode, setSidebarMode] = useState<'feed' | 'discover' | 'my_groups'>('feed');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupTab, setGroupTab] = useState<'discussion' | 'members' | 'media' | 'about' | 'admin'>('discussion');

  const [groups, setGroups] = useState<any[]>([]);
  const [groupFeedPosts, setGroupFeedPosts] = useState<any[]>([]);
  const [groupDetail, setGroupDetail] = useState<{
    group: any;
    posts: any[];
    members: any[];
  } | null>(null);

  const [search, setSearch] = useState('');
  const [discoverPrivacyFilter, setDiscoverPrivacyFilter] = useState<'all' | 'public' | 'private'>('all');
  const [memberSearch, setMemberSearch] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create Group Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrivacy, setNewPrivacy] = useState<'public' | 'private'>('public');
  const [newCover, setNewCover] = useState(PRESET_GROUP_COVERS[0]);
  const [creating, setCreating] = useState(false);

  // Group Post Composer Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postMediaType, setPostMediaType] = useState<'text' | 'image' | 'video'>('text');
  const [postMediaUrl, setPostMediaUrl] = useState('');
  const [posting, setPosting] = useState(false);

  // Admin Settings Form
  const [adminForm, setAdminForm] = useState({
    name: '',
    description: '',
    privacy: 'public' as 'public' | 'private',
    coverUrl: '',
  });
  const [savingAdmin, setSavingAdmin] = useState(false);

  async function loadGroupsHome() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/groups');
      setGroups(res.groups || []);
      setGroupFeedPosts(res.groupFeedPosts || []);
    } finally {
      setLoading(false);
    }
  }

  async function loadGroupDetail(gid: string) {
    setDetailLoading(true);
    try {
      const res = await apiFetch(`/api/groups/${gid}`);
      setGroupDetail(res);
      setAdminForm({
        name: res.group.name || '',
        description: res.group.description || '',
        privacy: res.group.privacy === 'private' ? 'private' : 'public',
        coverUrl: res.group.cover_url || '',
      });
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadGroupsHome();
  }, []);

  function openGroup(gid: string, initialTab: typeof groupTab = 'discussion') {
    setSelectedGroupId(gid);
    setGroupTab(initialTab);
    setMemberSearch('');
    loadGroupDetail(gid);
  }

  async function handleJoinToggle(gid: string, groupName?: string) {
    const res = await apiFetch(`/api/groups/${gid}/join`, { method: 'POST' });
    setFeedback(
      res.joined
        ? `Joined ${groupName || 'group'}.`
        : `Left ${groupName || 'group'}.`
    );
    await loadGroupsHome();
    if (selectedGroupId === gid) {
      await loadGroupDetail(gid);
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await apiFetch('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim(),
          privacy: newPrivacy,
          coverUrl: newCover,
        }),
      });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setFeedback(`Created group "${res.group?.name || newName}".`);
      await loadGroupsHome();
      if (res.group?.id) {
        openGroup(res.group.id);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handlePublishGroupPost(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGroupId || !postContent.trim()) return;
    setPosting(true);
    try {
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroupId,
          content: postContent.trim(),
          mediaType: postMediaType,
          mediaUrl: postMediaUrl.trim() || undefined,
          audience: 'public',
          status: 'published',
        }),
      });
      setPostContent('');
      setPostMediaUrl('');
      setPostMediaType('text');
      setComposerOpen(false);
      setFeedback('Published post to the group.');
      await loadGroupDetail(selectedGroupId);
      await loadGroupsHome();
    } finally {
      setPosting(false);
    }
  }

  async function handleSaveAdminSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGroupId) return;
    setSavingAdmin(true);
    try {
      await apiFetch(`/api/groups/${selectedGroupId}`, {
        method: 'PATCH',
        body: JSON.stringify(adminForm),
      });
      setFeedback('Group settings saved.');
      await loadGroupDetail(selectedGroupId);
      await loadGroupsHome();
    } finally {
      setSavingAdmin(false);
    }
  }

  async function handleRemoveMember(userId: string, fullName: string) {
    if (!selectedGroupId) return;
    await apiFetch(`/api/groups/${selectedGroupId}/members/${userId}`, {
      method: 'DELETE',
    });
    setFeedback(`Removed ${fullName} from the group.`);
    await loadGroupDetail(selectedGroupId);
    await loadGroupsHome();
  }

  const filterGroup = (g: any) =>
    !search.trim() ||
    g.name?.toLowerCase().includes(search.toLowerCase()) ||
    g.description?.toLowerCase().includes(search.toLowerCase());

  const myJoinedGroups = groups.filter((g) => Boolean(g.is_member) && filterGroup(g));
  const managedGroups = groups.filter(
    (g) => (g.owner_user_id === currentUser.id || g.is_admin) && filterGroup(g)
  );
  const discoverGroups = groups.filter((g) => {
    if (!filterGroup(g)) return false;
    if (discoverPrivacyFilter !== 'all' && g.privacy?.toLowerCase() !== discoverPrivacyFilter) {
      return false;
    }
    return true;
  });

  const filteredFeedPosts = groupFeedPosts.filter(
    (p) =>
      !search.trim() ||
      p.content?.toLowerCase().includes(search.toLowerCase()) ||
      p.group_name?.toLowerCase().includes(search.toLowerCase())
  );

  const sidebarItems = [
    { id: 'feed', label: 'Your feed', icon: Newspaper },
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'my_groups', label: 'Your groups', icon: Users },
  ] as const;

  const activeGroup = groupDetail?.group;
  const activePosts = groupDetail?.posts || [];
  const activeMembers = groupDetail?.members || [];
  const activeMediaPosts = activePosts.filter((p) => p.media_url);
  const filteredMembers = activeMembers.filter(
    (m) =>
      !memberSearch.trim() ||
      m.full_name?.toLowerCase().includes(memberSearch.toLowerCase()) ||
      m.city?.toLowerCase().includes(memberSearch.toLowerCase())
  );

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-56px)]">
      {/* FACEBOOK GROUPS LEFT SIDEBAR */}
      <aside className="w-full md:w-[300px] lg:w-[340px] shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#CED0D4] p-3 sm:p-4 md:sticky md:top-14 md:h-[calc(100vh-56px)] md:overflow-y-auto fb-scrollbar">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-[24px] font-bold text-[#050505]">Groups</h1>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            aria-label="Create new group"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#65676B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search groups"
            className="w-full rounded-full bg-[#F0F2F5] py-2 pl-9 pr-8 text-[14px] text-[#050505] placeholder-[#65676B] outline-none focus:ring-1 focus:ring-[#0866FF]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-2 rounded-full p-0.5 text-[#65676B] hover:bg-[#E4E6EB]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
          {sidebarItems.map((item) => (
            <div key={item.id} className="shrink-0 md:w-full">
              <FbSidebarItem
                icon={item.icon}
                label={item.label}
                active={!selectedGroupId && sidebarMode === item.id}
                onClick={() => {
                  setSelectedGroupId(null);
                  setSidebarMode(item.id);
                }}
              />
            </div>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="hidden md:flex mt-3 w-full items-center justify-center gap-1.5 rounded-md bg-[#E7F3FF] py-2 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Create new group</span>
        </button>

        {myJoinedGroups.length > 0 && (
          <div className="hidden md:block mt-4 border-t border-[#CED0D4] pt-3 space-y-1">
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-[15px] font-semibold text-[#65676B]">Groups you've joined</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedGroupId(null);
                  setSidebarMode('my_groups');
                }}
                className="text-[13px] text-[#0866FF] hover:underline"
              >
                See all
              </button>
            </div>
            {myJoinedGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => openGroup(g.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${
                  selectedGroupId === g.id ? 'bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
                }`}
              >
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[#E4E6EB]">
                  {g.cover_url ? (
                    <img
                      src={g.cover_url}
                      alt={g.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-bold text-[#0866FF]">
                      {g.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className={`truncate text-[14px] font-semibold ${
                      selectedGroupId === g.id ? 'text-[#0866FF]' : 'text-[#050505]'
                    }`}
                  >
                    {g.name}
                  </div>
                  <div className="text-[12px] text-[#65676B] capitalize tabular-nums">
                    {g.privacy} · {Number(g.members_count || 0).toLocaleString()} members
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* MAIN GROUPS CONTENT */}
      <div className="flex-1 min-w-0 pb-24">
        {feedback && (
          <div className="mx-auto max-w-[1095px] px-3 sm:px-6 pt-3">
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
          </div>
        )}

        {/* SELECTED GROUP DETAIL VIEW (GROUP HEADER + COVER + FEED + MEMBERS + ADMIN) */}
        {selectedGroupId ? (
          detailLoading || !activeGroup ? (
            <div className="mx-auto max-w-[1095px] p-4 space-y-4">
              <div className="h-64 animate-pulse rounded-lg bg-white" />
              <div className="h-44 animate-pulse rounded-lg bg-white" />
            </div>
          ) : (
            <div>
              {/* White Group Header Surface */}
              <div className="bg-white shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
                <div className="mx-auto max-w-[1095px]">
                  {/* Group Cover Image */}
                  <div className="relative h-[190px] sm:h-[300px] lg:h-[350px] w-full overflow-hidden bg-[#E4E6EB] sm:rounded-b-lg">
                    {activeGroup.cover_url ? (
                      <img
                        src={activeGroup.cover_url}
                        alt={activeGroup.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-[#0866FF]/20 via-[#E7F3FF] to-[#E4E6EB]" />
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 via-black/15 to-transparent" />

                    <button
                      type="button"
                      onClick={() => setSelectedGroupId(null)}
                      className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-black/75"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>All groups</span>
                    </button>

                    {activeGroup.is_admin && (
                      <button
                        type="button"
                        onClick={() => setGroupTab('admin')}
                        className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-[14px] font-semibold text-[#050505] shadow hover:bg-[#F2F2F2]"
                      >
                        <Camera className="h-4 w-4" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>

                  {/* Group Title, Privacy & Action Row */}
                  <div className="px-4 sm:px-8 pt-4 pb-3">
                    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                      <div className="min-w-0">
                        <h2 className="text-[26px] sm:text-[30px] font-bold leading-tight text-[#050505]">
                          {activeGroup.name}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[15px] text-[#65676B]">
                          {activeGroup.privacy === 'private' ? (
                            <Lock className="h-4 w-4" />
                          ) : (
                            <Globe className="h-4 w-4" />
                          )}
                          <span className="capitalize">{activeGroup.privacy} group</span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => setGroupTab('members')}
                            className="font-semibold text-[#050505] hover:underline tabular-nums"
                          >
                            {Number(activeGroup.members_count || 0).toLocaleString()} members
                          </button>
                        </div>

                        {activeMembers.length > 0 && (
                          <div className="mt-2.5 flex items-center -space-x-2">
                            {activeMembers.slice(0, 7).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => onOpenProfile(m.id)}
                                className="rounded-full ring-2 ring-white"
                                title={m.full_name}
                              >
                                <Avatar src={m.avatar_url} name={m.full_name} size={32} />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {activeGroup.is_member ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (navigator.clipboard) {
                                  navigator.clipboard
                                    .writeText(`${window.location.origin}/#groups/${activeGroup.id}`)
                                    .catch(() => {});
                                }
                                setFeedback(`Invite link for "${activeGroup.name}" copied.`);
                              }}
                              className="fb-btn-primary flex h-9 items-center gap-1.5 px-4 text-[14px]"
                            >
                              <Share2 className="h-4 w-4" />
                              <span>Invite</span>
                            </button>
                            {activeGroup.owner_user_id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => handleJoinToggle(activeGroup.id, activeGroup.name)}
                                className="fb-btn-secondary flex h-9 items-center gap-1.5 px-4 text-[14px]"
                              >
                                <Check className="h-4 w-4" />
                                <span>Joined</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJoinToggle(activeGroup.id, activeGroup.name)}
                            className="fb-btn-primary flex h-9 items-center gap-1.5 px-5 text-[14px]"
                          >
                            <Plus className="h-4 w-4" />
                            <span>Join group</span>
                          </button>
                        )}

                        {activeGroup.is_admin && (
                          <button
                            type="button"
                            onClick={() => setGroupTab('admin')}
                            className="fb-btn-tint flex h-9 items-center gap-1.5 px-4 text-[14px]"
                          >
                            <Settings className="h-4 w-4" />
                            <span>Manage</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Group Navigation Tabs */}
                    <div className="mt-4 border-t border-[#CED0D4] pt-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {[
                        { id: 'discussion', label: 'Discussion' },
                        { id: 'members', label: `Members (${activeMembers.length})` },
                        { id: 'media', label: 'Media' },
                        { id: 'about', label: 'About' },
                        ...(activeGroup.is_admin ? [{ id: 'admin', label: 'Admin controls' }] : []),
                      ].map((tb) => {
                        const active = groupTab === tb.id;
                        return (
                          <button
                            key={tb.id}
                            type="button"
                            onClick={() => setGroupTab(tb.id as any)}
                            className={`relative px-4 py-3 text-[15px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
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
                    </div>
                  </div>
                </div>
              </div>

              {/* Group Tab Content */}
              <div className="mx-auto max-w-[1095px] px-0 sm:px-4 pt-4">
                {groupTab === 'discussion' && (
                  <div className="grid gap-4 lg:grid-cols-12 items-start">
                    {/* Left Group Feed & Composer */}
                    <div className="lg:col-span-7 space-y-4">
                      {activeGroup.is_member || activeGroup.is_admin ? (
                        <div className="fb-card p-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar
                              src={currentUser.avatar_url}
                              name={currentUser.full_name}
                              size={40}
                            />
                            <button
                              type="button"
                              onClick={() => setComposerOpen(true)}
                              className="flex-1 h-10 rounded-full bg-[#F0F2F5] px-4 text-left text-[16px] text-[#65676B] hover:bg-[#E4E6EB]/75 transition-colors"
                            >
                              Write something...
                            </button>
                          </div>
                          <div className="mt-3 border-t border-[#E4E6EB] pt-2 grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPostMediaType('image');
                                setComposerOpen(true);
                              }}
                              className="flex h-9 items-center justify-center gap-2 rounded-lg text-[14px] font-semibold text-[#65676B] hover:bg-[#F2F2F2]"
                            >
                              <ImageIcon className="h-5 w-5 text-[#45BD62]" />
                              <span>Photo/video</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPostMediaType('text');
                                setComposerOpen(true);
                              }}
                              className="flex h-9 items-center justify-center gap-2 rounded-lg text-[14px] font-semibold text-[#65676B] hover:bg-[#F2F2F2]"
                            >
                              <Users className="h-5 w-5 text-[#0866FF]" />
                              <span>Discussion</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="fb-card p-4 flex items-center justify-between gap-3">
                          <span className="text-[14px] text-[#65676B]">
                            Join {activeGroup.name} to post and participate in discussions.
                          </span>
                          <button
                            type="button"
                            onClick={() => handleJoinToggle(activeGroup.id, activeGroup.name)}
                            className="fb-btn-primary px-4 py-2 text-[14px] shrink-0"
                          >
                            Join group
                          </button>
                        </div>
                      )}

                      {activePosts.length === 0 ? (
                        <div className="fb-card p-8 text-center text-[15px] text-[#65676B]">
                          No posts in this group yet. Start the first discussion!
                        </div>
                      ) : (
                        activePosts.map((post) => (
                          <PostCard
                            key={post.id}
                            post={post}
                            currentUser={currentUser}
                            onRefresh={() => loadGroupDetail(activeGroup.id)}
                            onOpenProfile={onOpenProfile}
                            onNavigate={onNavigate}
                            onFeedback={setFeedback}
                          />
                        ))
                      )}
                    </div>

                    {/* Right About & Recent Media */}
                    <div className="lg:col-span-5 space-y-4">
                      <div className="fb-card p-4 space-y-3">
                        <h3 className="text-[18px] font-bold text-[#050505]">About</h3>
                        <p className="text-[15px] leading-snug text-[#050505]">
                          {activeGroup.description || 'Community space on Freebook.'}
                        </p>
                        <div className="space-y-2.5 pt-1 text-[14px] text-[#050505]">
                          <div className="flex items-start gap-2.5">
                            {activeGroup.privacy === 'private' ? (
                              <Lock className="mt-0.5 h-5 w-5 text-[#65676B] shrink-0" />
                            ) : (
                              <Globe className="mt-0.5 h-5 w-5 text-[#65676B] shrink-0" />
                            )}
                            <div>
                              <div className="font-semibold capitalize">{activeGroup.privacy}</div>
                              <div className="text-[13px] text-[#65676B]">
                                {activeGroup.privacy === 'private'
                                  ? 'Only members can see who is in the group and what they post.'
                                  : "Anyone can see who's in the group and what they post."}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-start gap-2.5">
                            <Calendar className="mt-0.5 h-5 w-5 text-[#65676B] shrink-0" />
                            <div>
                              <div className="font-semibold">History</div>
                              <div className="text-[13px] text-[#65676B]">
                                Group created on{' '}
                                {new Date(activeGroup.created_at).toLocaleDateString()}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {activeMediaPosts.length > 0 && (
                        <div className="fb-card p-4">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="text-[18px] font-bold text-[#050505]">Recent media</h3>
                            <button
                              type="button"
                              onClick={() => setGroupTab('media')}
                              className="text-[14px] text-[#0866FF] hover:underline"
                            >
                              See all
                            </button>
                          </div>
                          <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-lg">
                            {activeMediaPosts.slice(0, 6).map((mp) => (
                              <img
                                key={mp.id}
                                src={mp.media_url}
                                alt="Group media"
                                referrerPolicy="no-referrer"
                                className="aspect-square w-full object-cover"
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* GROUP MEMBERS TAB */}
                {groupTab === 'members' && (
                  <div className="fb-card p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-[20px] font-bold text-[#050505]">
                          Members ·{' '}
                          <span className="text-[#65676B] font-semibold tabular-nums">
                            {Number(activeGroup.members_count || activeMembers.length).toLocaleString()}
                          </span>
                        </h3>
                        <p className="text-[13px] text-[#65676B]">
                          People participating in {activeGroup.name}
                        </p>
                      </div>
                      <div className="flex h-9 w-full sm:w-64 items-center rounded-full bg-[#F0F2F5] px-3">
                        <Search className="h-4 w-4 text-[#65676B]" />
                        <input
                          type="text"
                          value={memberSearch}
                          onChange={(e) => setMemberSearch(e.target.value)}
                          placeholder="Find a member"
                          className="ml-2 w-full bg-transparent text-[14px] text-[#050505] outline-none"
                        />
                      </div>
                    </div>

                    <div className="divide-y divide-[#E4E6EB]">
                      {filteredMembers.map((m) => (
                        <div
                          key={m.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenProfile(m.id)}
                            className="flex items-center gap-3 text-left min-w-0 group"
                          >
                            <Avatar src={m.avatar_url} name={m.full_name} size={52} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-semibold text-[16px] text-[#050505] group-hover:underline">
                                <span className="truncate">{m.full_name}</span>
                                {Boolean(m.is_verified) && <VerifiedBadge size={14} />}
                              </div>
                              <div className="text-[13px] text-[#65676B]">
                                {m.is_admin ? 'Admin' : 'Member'}
                                {m.city ? ` · ${m.city}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(m.id)}
                              className="fb-btn-secondary px-3 py-1.5 text-[13px]"
                            >
                              View profile
                            </button>
                            {activeGroup.is_admin && !m.is_admin && (
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(m.id, m.full_name)}
                                className="flex items-center gap-1 rounded-md bg-[#FEE4E2] px-3 py-1.5 text-[13px] font-semibold text-[#D92D20] hover:bg-[#FECDCA]"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* GROUP MEDIA TAB */}
                {groupTab === 'media' && (
                  <div className="fb-card p-4 sm:p-6 space-y-4">
                    <h3 className="text-[20px] font-bold text-[#050505]">Media</h3>
                    {activeMediaPosts.length === 0 ? (
                      <p className="py-6 text-center text-[15px] text-[#65676B]">
                        No photos or videos shared in this group yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {activeMediaPosts.map((mp) => (
                          <div
                            key={mp.id}
                            className="aspect-square overflow-hidden rounded-lg bg-[#E4E6EB]"
                          >
                            <img
                              src={mp.media_url}
                              alt="Group media"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* GROUP ABOUT TAB */}
                {groupTab === 'about' && (
                  <div className="fb-card p-5 sm:p-6 max-w-2xl mx-auto space-y-4">
                    <h3 className="text-[20px] font-bold text-[#050505]">About this group</h3>
                    <p className="text-[15px] text-[#050505]">
                      {activeGroup.description || 'Community space on Freebook.'}
                    </p>
                    <div className="border-t border-[#E4E6EB] pt-4 space-y-3 text-[14px]">
                      <div>
                        <span className="font-semibold text-[#050505]">Admin: </span>
                        <button
                          type="button"
                          onClick={() => onOpenProfile(activeGroup.owner_user_id)}
                          className="font-semibold text-[#0866FF] hover:underline"
                        >
                          {activeGroup.owner_name}
                        </button>
                      </div>
                      <div className="text-[#65676B] capitalize">
                        Privacy: {activeGroup.privacy} group
                      </div>
                      <div className="text-[#65676B] tabular-nums">
                        Total members: {Number(activeGroup.members_count || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                )}

                {/* GROUP ADMIN CONTROLS TAB */}
                {groupTab === 'admin' && activeGroup.is_admin && (
                  <div className="grid gap-4 lg:grid-cols-12 items-start">
                    <form
                      onSubmit={handleSaveAdminSettings}
                      className="lg:col-span-7 fb-card p-5 space-y-4"
                    >
                      <div className="flex items-center gap-2 border-b border-[#E4E6EB] pb-3">
                        <Shield className="h-5 w-5 text-[#0866FF]" />
                        <h3 className="text-[20px] font-bold text-[#050505]">
                          Group admin settings
                        </h3>
                      </div>

                      <div>
                        <label className="text-[14px] font-semibold text-[#050505]">
                          Group name
                        </label>
                        <input
                          type="text"
                          required
                          value={adminForm.name}
                          onChange={(e) =>
                            setAdminForm((f) => ({ ...f, name: e.target.value }))
                          }
                          className="fb-input mt-1 w-full px-3 py-2 text-[15px]"
                        />
                      </div>

                      <div>
                        <label className="text-[14px] font-semibold text-[#050505]">
                          Description
                        </label>
                        <textarea
                          rows={3}
                          value={adminForm.description}
                          onChange={(e) =>
                            setAdminForm((f) => ({ ...f, description: e.target.value }))
                          }
                          className="fb-input mt-1 w-full p-3 text-[14px]"
                        />
                      </div>

                      <div>
                        <label className="text-[14px] font-semibold text-[#050505]">
                          Privacy
                        </label>
                        <select
                          value={adminForm.privacy}
                          onChange={(e) =>
                            setAdminForm((f) => ({
                              ...f,
                              privacy: e.target.value as 'public' | 'private',
                            }))
                          }
                          className="fb-input mt-1 w-full px-3 py-2 text-[14px]"
                        >
                          <option value="public">Public — Anyone can see posts</option>
                          <option value="private">Private — Only members see posts</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[14px] font-semibold text-[#050505] block mb-1.5">
                          Group cover image
                        </label>
                        <div className="grid grid-cols-4 gap-2 mb-2">
                          {PRESET_GROUP_COVERS.map((url) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setAdminForm((f) => ({ ...f, coverUrl: url }))}
                              className={`overflow-hidden rounded-md border-2 ${
                                adminForm.coverUrl === url
                                  ? 'border-[#0866FF]'
                                  : 'border-transparent'
                              }`}
                            >
                              <img
                                src={url}
                                alt="Preset group cover"
                                className="h-14 w-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={adminForm.coverUrl}
                          onChange={(e) =>
                            setAdminForm((f) => ({ ...f, coverUrl: e.target.value }))
                          }
                          placeholder="Cover image URL"
                          className="fb-input w-full px-3 py-1.5 text-[13px]"
                        />
                      </div>

                      <div className="flex justify-end pt-2">
                        <button
                          type="submit"
                          disabled={savingAdmin}
                          className="fb-btn-primary px-5 py-2 text-[14px]"
                        >
                          {savingAdmin ? 'Saving...' : 'Save group settings'}
                        </button>
                      </div>
                    </form>

                    <div className="lg:col-span-5 fb-card p-5 space-y-3">
                      <h3 className="text-[18px] font-bold text-[#050505]">Admin overview</h3>
                      <div className="grid grid-cols-2 gap-3 text-center">
                        <div className="rounded-lg bg-[#F0F2F5] p-3">
                          <div className="text-[22px] font-bold text-[#050505] tabular-nums">
                            {Number(activeGroup.members_count || 0).toLocaleString()}
                          </div>
                          <div className="text-[12px] text-[#65676B]">Total members</div>
                        </div>
                        <div className="rounded-lg bg-[#F0F2F5] p-3">
                          <div className="text-[22px] font-bold text-[#050505] tabular-nums">
                            {activePosts.length}
                          </div>
                          <div className="text-[12px] text-[#65676B]">Published posts</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGroupTab('members')}
                        className="fb-btn-secondary w-full py-2 text-[14px]"
                      >
                        Moderate members
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        ) : (
          /* GROUPS HOME / DISCOVERY / MY GROUPS */
          <div className="p-3 sm:p-6 lg:p-8">
            {loading ? (
              <div className="mx-auto max-w-[680px] space-y-4">
                {[1, 2].map((n) => (
                  <div key={n} className="fb-card h-56 animate-pulse" />
                ))}
              </div>
            ) : sidebarMode === 'feed' ? (
              /* GROUPS HOME (YOUR FEED) */
              <div className="mx-auto max-w-[680px] space-y-4">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <h2 className="text-[20px] font-bold text-[#050505]">Recent activity</h2>
                    <p className="text-[13px] text-[#65676B]">
                      Updates from groups you've joined and public communities
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSidebarMode('discover')}
                    className="fb-btn-tint px-3.5 py-1.5 text-[14px]"
                  >
                    Discover groups
                  </button>
                </div>

                {filteredFeedPosts.length === 0 ? (
                  <div className="fb-card p-8 text-center space-y-3">
                    <p className="text-[15px] text-[#65676B]">
                      No group posts match your filter yet. Open a group to start a discussion.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSidebarMode('discover')}
                      className="fb-btn-primary px-4 py-2 text-[14px]"
                    >
                      Explore groups
                    </button>
                  </div>
                ) : (
                  filteredFeedPosts.map((post) => (
                    <div key={post.id} className="space-y-1">
                      {post.group_id && post.group_name && (
                        <div className="px-3 sm:px-1 flex items-center justify-between text-[13px] text-[#65676B]">
                          <button
                            type="button"
                            onClick={() => openGroup(post.group_id)}
                            className="font-semibold text-[#050505] hover:underline flex items-center gap-1.5"
                          >
                            <Users className="h-3.5 w-3.5 text-[#0866FF]" />
                            <span>{post.group_name}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openGroup(post.group_id)}
                            className="text-[#0866FF] hover:underline"
                          >
                            Visit group
                          </button>
                        </div>
                      )}
                      <PostCard
                        post={post}
                        currentUser={currentUser}
                        onRefresh={loadGroupsHome}
                        onOpenProfile={onOpenProfile}
                        onNavigate={onNavigate}
                        onFeedback={setFeedback}
                      />
                    </div>
                  ))
                )}
              </div>
            ) : sidebarMode === 'discover' ? (
              /* GROUP DISCOVERY */
              <div className="mx-auto max-w-[1040px] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[20px] font-bold text-[#050505]">Suggested for you</h2>
                    <p className="text-[14px] text-[#65676B]">
                      Groups you might be interested in on Freebook
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['all', 'public', 'private'] as const).map((pf) => (
                      <button
                        key={pf}
                        type="button"
                        onClick={() => setDiscoverPrivacyFilter(pf)}
                        className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold capitalize transition-colors ${
                          discoverPrivacyFilter === pf
                            ? 'bg-[#E7F3FF] text-[#0866FF]'
                            : 'bg-white text-[#65676B] hover:bg-[#E4E6EB]'
                        }`}
                      >
                        {pf}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {discoverGroups.map((g) => (
                    <div
                      key={g.id}
                      className="fb-card overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => openGroup(g.id)}
                          className="block h-36 w-full overflow-hidden bg-[#E4E6EB]"
                        >
                          {g.cover_url ? (
                            <img
                              src={g.cover_url}
                              alt={g.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover hover:scale-105 transition-transform duration-200"
                            />
                          ) : (
                            <div className="h-full w-full bg-gradient-to-br from-[#0866FF]/20 to-[#E7F3FF]" />
                          )}
                        </button>
                        <div className="p-4 space-y-1.5">
                          <button
                            type="button"
                            onClick={() => openGroup(g.id)}
                            className="text-[17px] font-bold text-[#050505] hover:underline text-left leading-snug"
                          >
                            {g.name}
                          </button>
                          <div className="text-[13px] text-[#65676B] capitalize tabular-nums">
                            {g.privacy} group · {Number(g.members_count || 0).toLocaleString()} members
                          </div>
                          {g.description && (
                            <p className="text-[13px] text-[#65676B] line-clamp-2 pt-0.5">
                              {g.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-4 pb-4 flex items-center gap-2">
                        {g.is_member ? (
                          <button
                            type="button"
                            onClick={() => openGroup(g.id)}
                            className="fb-btn-secondary w-full py-2 text-[14px]"
                          >
                            Visit group
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJoinToggle(g.id, g.name)}
                            className="fb-btn-tint w-full py-2 text-[14px]"
                          >
                            Join group
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* MY GROUPS */
              <div className="mx-auto max-w-[1040px] space-y-6">
                {managedGroups.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-[20px] font-bold text-[#050505]">
                      Groups you manage ({managedGroups.length})
                    </h2>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {managedGroups.map((g) => (
                        <div key={g.id} className="fb-card p-4 space-y-3">
                          <button
                            type="button"
                            onClick={() => openGroup(g.id)}
                            className="flex items-center gap-3 text-left w-full"
                          >
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#E4E6EB]">
                              {g.cover_url && (
                                <img
                                  src={g.cover_url}
                                  alt={g.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-[15px] text-[#050505] truncate hover:underline">
                                {g.name}
                              </div>
                              <div className="text-[13px] text-[#65676B] capitalize tabular-nums">
                                {g.privacy} · {Number(g.members_count || 0).toLocaleString()} members
                              </div>
                            </div>
                          </button>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => openGroup(g.id, 'discussion')}
                              className="fb-btn-secondary py-1.5 text-[13px]"
                            >
                              View group
                            </button>
                            <button
                              type="button"
                              onClick={() => openGroup(g.id, 'admin')}
                              className="fb-btn-tint py-1.5 text-[13px]"
                            >
                              Admin tools
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="space-y-3">
                  <h2 className="text-[20px] font-bold text-[#050505]">
                    All groups you've joined ({myJoinedGroups.length})
                  </h2>
                  {myJoinedGroups.length === 0 ? (
                    <div className="fb-card p-6 text-[15px] text-[#65676B]">
                      You haven't joined any groups yet. Explore Discover to find communities.
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {myJoinedGroups.map((g) => (
                        <div key={g.id} className="fb-card p-4 space-y-3">
                          <button
                            type="button"
                            onClick={() => openGroup(g.id)}
                            className="flex items-center gap-3 text-left w-full"
                          >
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#E4E6EB]">
                              {g.cover_url && (
                                <img
                                  src={g.cover_url}
                                  alt={g.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-[15px] text-[#050505] truncate hover:underline">
                                {g.name}
                              </div>
                              <div className="text-[13px] text-[#65676B] capitalize tabular-nums">
                                {g.privacy} · {Number(g.members_count || 0).toLocaleString()} members
                              </div>
                            </div>
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openGroup(g.id)}
                              className="fb-btn-secondary flex-1 py-1.5 text-[13px]"
                            >
                              View group
                            </button>
                            {g.owner_user_id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => handleJoinToggle(g.id, g.name)}
                                title="Leave group"
                                className="flex h-8 w-9 items-center justify-center rounded-md bg-[#F0F2F5] text-[#65676B] hover:bg-[#E4E6EB]"
                              >
                                <LogOut className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CREATE GROUP MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateGroup}
            className="w-full max-w-md rounded-lg bg-white shadow-2xl overflow-hidden"
          >
            <div className="relative border-b border-[#CED0D4] py-3.5 text-center">
              <h3 className="text-[20px] font-bold text-[#050505]">Create group</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="absolute right-3 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#65676B] hover:bg-[#D8DADF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="text-[13px] font-semibold text-[#050505]">Group name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Dhaka Independent Creators"
                  className="fb-input mt-1 w-full px-3 py-2 text-[14px]"
                />
              </div>

              <div>
                <label className="text-[13px] font-semibold text-[#050505]">Privacy</label>
                <select
                  value={newPrivacy}
                  onChange={(e) => setNewPrivacy(e.target.value as 'public' | 'private')}
                  className="fb-input mt-1 w-full px-3 py-2 text-[14px]"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>

              <div>
                <label className="text-[13px] font-semibold text-[#050505]">Description</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="What is this community about?"
                  className="fb-input mt-1 w-full p-2.5 text-[14px]"
                />
              </div>

              <div>
                <label className="text-[13px] font-semibold text-[#050505] block mb-1.5">
                  Cover image
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {PRESET_GROUP_COVERS.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setNewCover(url)}
                      className={`overflow-hidden rounded-md border-2 ${
                        newCover === url ? 'border-[#0866FF]' : 'border-transparent'
                      }`}
                    >
                      <img src={url} alt="Cover choice" referrerPolicy="no-referrer" className="h-12 w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={!newName.trim() || creating}
                className="fb-btn-primary w-full py-2.5 text-[15px] disabled:bg-[#E4E6EB] disabled:text-[#BCC0C4]"
              >
                {creating ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE GROUP POST MODAL */}
      {composerOpen && activeGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handlePublishGroupPost}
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
                  </div>
                  <div className="text-[12px] font-medium text-[#65676B]">
                    Posting in {activeGroup.name}
                  </div>
                </div>
              </div>

              <textarea
                rows={4}
                autoFocus
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Write something..."
                className="w-full resize-none text-[17px] text-[#050505] placeholder-[#65676B] outline-none"
              />

              <div className="rounded-lg border border-[#CED0D4] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#050505]">Media attachment</span>
                  <div className="flex items-center gap-1.5">
                    {(['text', 'image', 'video'] as const).map((mt) => (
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
              </div>

              <button
                type="submit"
                disabled={!postContent.trim() || posting}
                className="fb-btn-primary w-full py-2.5 text-[15px] disabled:bg-[#E4E6EB] disabled:text-[#BCC0C4]"
              >
                {posting ? 'Posting...' : 'Post'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
