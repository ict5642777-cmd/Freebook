import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  UserCheck,
  Search,
  MessageCircle,
  Gift,
  MoreHorizontal,
  X,
  UserMinus,
  User,
  Clock,
  ArrowUpDown,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, VerifiedBadge, formatRelativeTime } from './FbShared';

export function FriendsView({
  onOpenProfile,
  onOpenMessenger,
}: {
  onOpenProfile: (userId: string) => void;
  onOpenMessenger: (peerId: string) => void;
}) {
  const [section, setSection] = useState<'home' | 'requests' | 'suggestions' | 'all' | 'birthdays'>('home');
  const [data, setData] = useState<any>({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    suggestions: [],
    outgoingIds: [],
  });
  const [search, setSearch] = useState('');
  const [sortAZ, setSortAZ] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [openFriendMenuId, setOpenFriendMenuId] = useState<string | null>(null);
  const [sentModalOpen, setSentModalOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadFriends() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/friends');
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFriends();
  }, []);

  async function handleRespond(friendshipId: string, action: 'accept' | 'decline' | 'remove', name?: string) {
    setOpenFriendMenuId(null);
    await apiFetch(`/api/friends/${friendshipId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (action === 'accept') setFeedback(`You are now friends${name ? ` with ${name}` : ''}.`);
    else if (action === 'decline') setFeedback('Friend request removed.');
    else if (action === 'remove') setFeedback(name ? `Removed ${name} from friends.` : 'Request cancelled.');
    await loadFriends();
  }

  async function handleAddFriend(userId: string, name?: string) {
    await apiFetch('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    setFeedback(`Friend request sent${name ? ` to ${name}` : ''}.`);
    await loadFriends();
  }

  const filterFn = (u: any) =>
    !search.trim() ||
    u.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    u.city?.toLowerCase().includes(search.toLowerCase()) ||
    u.work?.toLowerCase().includes(search.toLowerCase());

  const requests = (data.incomingRequests || []).filter(filterFn);
  const outgoingRequests = (data.outgoingRequests || []).filter(filterFn);
  const suggestions = (data.suggestions || []).filter(
    (u: any) => !dismissedIds.includes(u.id) && filterFn(u)
  );
  const rawFriends = (data.friends || []).filter(filterFn);
  const friends = sortAZ
    ? [...rawFriends].sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''))
    : rawFriends;

  const birthdayUsers = [...(data.friends || []), ...(data.suggestions || [])].filter(
    (u: any, idx: number, arr: any[]) =>
      u.birthday && arr.findIndex((x) => x.id === u.id) === idx && filterFn(u)
  );

  const navButtons = [
    { id: 'home', label: 'Home', icon: Users, badge: undefined },
    {
      id: 'requests',
      label: 'Friend requests',
      icon: UserPlus,
      badge: data.incomingRequests?.length || 0,
    },
    { id: 'suggestions', label: 'Suggestions', icon: UserPlus, badge: undefined },
    { id: 'all', label: 'All friends', icon: UserCheck, badge: data.friends?.length || 0 },
    { id: 'birthdays', label: 'Birthdays', icon: Gift, badge: birthdayUsers.length || undefined },
  ] as const;

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-56px)]">
      {openFriendMenuId && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setOpenFriendMenuId(null)}
          aria-hidden="true"
        />
      )}

      {/* CONSISTENT FACEBOOK LEFT SIDEBAR */}
      <aside className="w-full md:w-[300px] lg:w-[340px] shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#CED0D4] p-3 sm:p-4 md:sticky md:top-14 md:h-[calc(100vh-56px)] md:overflow-y-auto fb-scrollbar">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-[24px] font-bold text-[#050505]">Friends</h1>
          {outgoingRequests.length > 0 && (
            <button
              type="button"
              onClick={() => setSentModalOpen(true)}
              className="flex items-center gap-1 rounded-full bg-[#F0F2F5] px-3 py-1.5 text-[12px] font-semibold text-[#050505] hover:bg-[#E4E6EB]"
            >
              <Clock className="h-3.5 w-3.5 text-[#0866FF]" />
              <span>Sent ({outgoingRequests.length})</span>
            </button>
          )}
        </div>

        <div className="relative mb-3">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#65676B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Friends"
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
          {navButtons.map((btn) => (
            <div key={btn.id} className="shrink-0 md:w-full">
              <FbSidebarItem
                icon={btn.icon}
                label={btn.label}
                active={section === btn.id}
                onClick={() => setSection(btn.id)}
                badge={btn.badge || undefined}
              />
            </div>
          ))}
        </nav>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 p-3 sm:p-6 lg:p-8 space-y-7 pb-24">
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
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-72 animate-pulse rounded-lg bg-white" />
            ))}
          </div>
        ) : (
          <>
            {/* SECTION 1: FRIEND REQUESTS */}
            {(section === 'home' || section === 'requests') && (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-[20px] font-bold text-[#050505]">Friend requests</h2>
                    {requests.length > 0 && (
                      <span className="text-[16px] font-semibold text-[#E41E3F] tabular-nums">
                        {requests.length}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSentModalOpen(true)}
                      className="rounded-md px-2.5 py-1.5 text-[14px] font-medium text-[#0866FF] hover:bg-[#E4E6EB]/70"
                    >
                      View sent requests
                    </button>
                    {section === 'home' && requests.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSection('requests')}
                        className="rounded-md px-2.5 py-1.5 text-[14px] font-medium text-[#0866FF] hover:bg-[#E4E6EB]/70"
                      >
                        See all
                      </button>
                    )}
                  </div>
                </div>

                {requests.length === 0 ? (
                  <div className="fb-card p-6 text-[15px] text-[#65676B]">
                    {search
                      ? 'No pending friend requests match your search.'
                      : 'When people send you friend requests, they will appear here.'}
                  </div>
                ) : (
                  <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                    {requests.map((u: any) => (
                      <div
                        key={u.friendship_id}
                        className="fb-card overflow-hidden border border-[#CED0D4]/60 flex flex-row sm:flex-col p-3 sm:p-0 gap-3 sm:gap-0"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.id)}
                          className="h-20 w-20 rounded-full sm:rounded-none sm:h-auto sm:w-full sm:aspect-square shrink-0 overflow-hidden bg-[#E4E6EB]"
                        >
                          {u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt={u.full_name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-2xl sm:text-3xl font-bold text-[#65676B]">
                              {u.full_name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </button>

                        <div className="flex-1 sm:p-3 flex flex-col justify-between gap-2.5 min-w-0">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenProfile(u.id)}
                                className="flex items-center gap-1 text-[16px] sm:text-[17px] font-semibold text-[#050505] hover:underline text-left truncate"
                              >
                                <span className="truncate">{u.full_name}</span>
                                {Boolean(u.is_verified) && <VerifiedBadge size={14} />}
                              </button>
                              {u.created_at && (
                                <span className="text-[12px] text-[#65676B] shrink-0">
                                  {formatRelativeTime(u.created_at)}
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] text-[#65676B] truncate">
                              {u.city || u.work || 'Freebook Member'}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                            <button
                              type="button"
                              onClick={() => handleRespond(u.friendship_id, 'accept', u.full_name)}
                              className="fb-btn-primary w-full h-9 text-[14px] sm:text-[15px]"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRespond(u.friendship_id, 'decline')}
                              className="fb-btn-secondary w-full h-9 text-[14px] sm:text-[15px]"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* SECTION 2: PEOPLE YOU MAY KNOW */}
            {(section === 'home' || section === 'suggestions') && (
              <section className={section === 'home' ? 'border-t border-[#CED0D4] pt-6' : ''}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[20px] font-bold text-[#050505]">People you may know</h2>
                  {section === 'home' && suggestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSection('suggestions')}
                      className="rounded-md px-2.5 py-1.5 text-[14px] font-medium text-[#0866FF] hover:bg-[#E4E6EB]/70"
                    >
                      See all
                    </button>
                  )}
                </div>

                {suggestions.length === 0 ? (
                  <div className="fb-card p-6 text-[15px] text-[#65676B]">
                    {search
                      ? 'No suggested people match your search.'
                      : 'No new suggestions right now.'}
                  </div>
                ) : (
                  <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                    {suggestions.map((u: any) => (
                      <div
                        key={u.id}
                        className="fb-card overflow-hidden border border-[#CED0D4]/60 flex flex-row sm:flex-col p-3 sm:p-0 gap-3 sm:gap-0"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.id)}
                          className="h-20 w-20 rounded-full sm:rounded-none sm:h-auto sm:w-full sm:aspect-square shrink-0 overflow-hidden bg-[#E4E6EB]"
                        >
                          {u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt={u.full_name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-2xl sm:text-3xl font-bold text-[#65676B]">
                              {u.full_name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </button>

                        <div className="flex-1 sm:p-3 flex flex-col justify-between gap-2.5 min-w-0">
                          <div>
                            <button
                              type="button"
                              onClick={() => onOpenProfile(u.id)}
                              className="flex items-center gap-1 text-[16px] sm:text-[17px] font-semibold text-[#050505] hover:underline text-left truncate"
                            >
                              <span className="truncate">{u.full_name}</span>
                              {Boolean(u.is_verified) && <VerifiedBadge size={14} />}
                            </button>
                            <p className="text-[13px] text-[#65676B] truncate">
                              {u.city ||
                                u.work ||
                                `${Number(u.followers_count || 0).toLocaleString()} followers`}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                            <button
                              type="button"
                              onClick={() => handleAddFriend(u.id, u.full_name)}
                              className="fb-btn-tint w-full h-9 text-[14px] sm:text-[15px]"
                            >
                              Add friend
                            </button>
                            <button
                              type="button"
                              onClick={() => setDismissedIds((prev) => [...prev, u.id])}
                              className="fb-btn-secondary w-full h-9 text-[14px] sm:text-[15px]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* SECTION 3: ALL FRIENDS */}
            {(section === 'home' || section === 'all') && (
              <section className={section === 'home' ? 'border-t border-[#CED0D4] pt-6' : ''}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-[20px] font-bold text-[#050505]">All friends</h2>
                    <p className="text-[14px] text-[#65676B] tabular-nums">
                      {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSortAZ((v) => !v)}
                      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] font-semibold transition-colors ${
                        sortAZ
                          ? 'bg-[#E7F3FF] text-[#0866FF]'
                          : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                      }`}
                    >
                      <ArrowUpDown className="h-4 w-4" />
                      <span>{sortAZ ? 'Sorted A–Z' : 'Sort A–Z'}</span>
                    </button>
                    {section === 'home' && friends.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSection('all')}
                        className="rounded-md px-2.5 py-1.5 text-[14px] font-medium text-[#0866FF] hover:bg-[#E4E6EB]/70"
                      >
                        See all
                      </button>
                    )}
                  </div>
                </div>

                {friends.length === 0 ? (
                  <div className="fb-card p-6 text-[15px] text-[#65676B]">
                    {search ? 'No friends match your search.' : 'No friends added yet.'}
                  </div>
                ) : (
                  <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
                    {friends.map((u: any) => (
                      <div
                        key={u.id}
                        className="fb-card relative p-3 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.id)}
                          className="flex items-center gap-3 min-w-0 text-left group"
                        >
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#E4E6EB]">
                            {u.avatar_url ? (
                              <img
                                src={u.avatar_url}
                                alt={u.full_name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-base font-bold text-[#65676B]">
                                {u.full_name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-semibold text-[16px] text-[#050505] group-hover:underline truncate">
                              <span className="truncate">{u.full_name}</span>
                              {Boolean(u.is_verified) && <VerifiedBadge size={14} />}
                            </div>
                            <div className="truncate text-[13px] text-[#65676B]">
                              {u.city || u.work || `@${u.username}`}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenMessenger(u.id)}
                            title="Message"
                            aria-label={`Message ${u.full_name}`}
                            className="fb-btn-secondary flex h-9 items-center gap-1.5 px-3 text-[14px]"
                          >
                            <MessageCircle className="h-4 w-4" />
                            <span className="hidden sm:inline">Message</span>
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenFriendMenuId(openFriendMenuId === u.id ? null : u.id)
                              }
                              aria-label={`More options for ${u.full_name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-[#65676B] hover:bg-[#F2F2F2]"
                            >
                              <MoreHorizontal className="h-5 w-5" />
                            </button>

                            {openFriendMenuId === u.id && (
                              <div className="fb-popover absolute right-0 top-10 z-30 w-48 p-1.5 space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenFriendMenuId(null);
                                    onOpenProfile(u.id);
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                                >
                                  <User className="h-4 w-4 text-[#65676B]" />
                                  <span>View profile</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenFriendMenuId(null);
                                    onOpenMessenger(u.id);
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#050505] hover:bg-[#F2F2F2]"
                                >
                                  <MessageCircle className="h-4 w-4 text-[#65676B]" />
                                  <span>Message</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRespond(u.friendship_id, 'remove', u.full_name)
                                  }
                                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] font-medium text-[#D92D20] hover:bg-[#F2F2F2]"
                                >
                                  <UserMinus className="h-4 w-4" />
                                  <span>Unfriend</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* SECTION 4: BIRTHDAYS */}
            {section === 'birthdays' && (
              <section className="max-w-[680px] space-y-4">
                <h2 className="text-[20px] font-bold text-[#050505]">Birthdays</h2>
                {birthdayUsers.length === 0 ? (
                  <div className="fb-card p-6 text-[15px] text-[#65676B]">
                    No upcoming birthdays found.
                  </div>
                ) : (
                  <div className="fb-card divide-y divide-[#E4E6EB]">
                    {birthdayUsers.map((u: any) => (
                      <div key={u.id} className="p-4 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.id)}
                          className="flex items-center gap-3 text-left min-w-0 group"
                        >
                          <Avatar src={u.avatar_url} name={u.full_name} size={52} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-semibold text-[16px] text-[#050505] group-hover:underline truncate">
                              <span>{u.full_name}</span>
                              {Boolean(u.is_verified) && <VerifiedBadge size={14} />}
                            </div>
                            <div className="text-[13px] text-[#65676B]">
                              Birthday: <strong className="text-[#050505]">{u.birthday}</strong>
                              {u.city ? ` · ${u.city}` : ''}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenMessenger(u.id)}
                          className="fb-btn-tint px-3.5 py-2 text-[14px] shrink-0"
                        >
                          Send wish
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* SENT FRIEND REQUESTS MODAL */}
      {sentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white shadow-2xl overflow-hidden">
            <div className="relative border-b border-[#CED0D4] py-3.5 text-center">
              <h3 className="text-[20px] font-bold text-[#050505]">Sent requests</h3>
              <button
                type="button"
                onClick={() => setSentModalOpen(false)}
                className="absolute right-3 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#65676B] hover:bg-[#D8DADF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-y-auto p-3 space-y-2 fb-scrollbar">
              {outgoingRequests.length === 0 ? (
                <p className="py-8 text-center text-[15px] text-[#65676B]">
                  You have no pending sent friend requests.
                </p>
              ) : (
                outgoingRequests.map((u: any) => (
                  <div
                    key={u.friendship_id}
                    className="flex items-center justify-between gap-3 rounded-lg p-2 hover:bg-[#F2F2F2]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSentModalOpen(false);
                        onOpenProfile(u.id);
                      }}
                      className="flex items-center gap-3 text-left min-w-0"
                    >
                      <Avatar src={u.avatar_url} name={u.full_name} size={48} />
                      <div className="min-w-0">
                        <div className="font-semibold text-[15px] text-[#050505] truncate">
                          {u.full_name}
                        </div>
                        <div className="text-[12px] text-[#65676B]">
                          Sent {formatRelativeTime(u.created_at)}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespond(u.friendship_id, 'remove')}
                      className="fb-btn-secondary px-3 py-1.5 text-[13px] shrink-0"
                    >
                      Cancel request
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
