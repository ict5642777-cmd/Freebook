import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Compass,
  Mail,
  Check,
  Star,
  MapPin,
  Search,
  Plus,
  Users,
  Video,
  ArrowLeft,
  X,
  UserPlus,
  Clock,
  Share2,
  Image as ImageIcon,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, VerifiedBadge } from './FbShared';

const EVENT_CATEGORIES = ['all', 'Workshop', 'Meetup', 'Music & Audio', 'Online'];

const PRESET_EVENT_COVERS = [
  '/src/assets/images/cover_creator_studio_1796709436030.jpg',
  '/src/assets/images/story_dhaka_street_1796710864952.jpg',
  '/src/assets/images/mkt_audio_interface_1796714452158.jpg',
  '/src/assets/images/story_camera_rig_1796710867759.jpg',
];

function SafeEventImg({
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
        <ImageIcon className="h-8 w-8 text-[#0866FF]" />
      </div>
    );
  }
  return <img src={src} alt={alt} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={className} />;
}

function formatEventDateShort(dateStr: string) {
  const d = new Date(dateStr.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return { month: 'DEC', day: '18', full: dateStr };
  return {
    month: d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
    day: String(d.getDate()),
    full: d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export function EventsView({
  currentUser,
  onOpenProfile,
}: {
  currentUser: any;
  onOpenProfile: (userId: string) => void;
}) {
  const [scope, setScope] = useState<'discover' | 'going' | 'hosting' | 'invitations'>('discover');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const [events, setEvents] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [eventDetail, setEventDetail] = useState<{ event: any; attendees: any[]; invitableUsers: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Invite Friends Modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);

  // Create Event Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Workshop');
  const [newDate, setNewDate] = useState('2026-12-28 18:00');
  const [newLocation, setNewLocation] = useState('');
  const [newIsOnline, setNewIsOnline] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newCover, setNewCover] = useState(PRESET_EVENT_COVERS[0]);

  async function loadEvents() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/events');
      setEvents(res.events || []);
      setInvitations(res.invitations || []);
    } finally {
      setLoading(false);
    }
  }

  async function loadEventDetail(eid: string) {
    setDetailLoading(true);
    try {
      const res = await apiFetch(`/api/events/${eid}`);
      setEventDetail(res);
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      loadEventDetail(selectedEventId);
    } else {
      setEventDetail(null);
    }
  }, [selectedEventId]);

  async function handleRsvp(eid: string, status: 'going' | 'interested' | 'declined', e?: React.MouseEvent) {
    e?.stopPropagation();
    const res = await apiFetch(`/api/events/${eid}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    setFeedback(
      res.rsvpStatus === 'none'
        ? 'RSVP removed.'
        : `Marked as ${res.rsvpStatus === 'going' ? 'Going' : res.rsvpStatus === 'interested' ? 'Interested' : 'Not Going'}.`
    );
    await loadEvents();
    if (selectedEventId === eid) {
      await loadEventDetail(eid);
    }
  }

  async function handleRespondInvitation(invId: string, action: 'going' | 'interested' | 'decline') {
    await apiFetch(`/api/events/invitations/${invId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    setFeedback(
      action === 'decline'
        ? 'Invitation declined.'
        : `Invitation accepted (${action === 'going' ? 'Going' : 'Interested'}).`
    );
    await loadEvents();
  }

  async function handleSendInvite(inviteeId: string) {
    if (!selectedEventId) return;
    setInvitingUserId(inviteeId);
    try {
      await apiFetch(`/api/events/${selectedEventId}/invite`, {
        method: 'POST',
        body: JSON.stringify({ inviteeId }),
      });
      setFeedback('Event invitation sent!');
      await loadEventDetail(selectedEventId);
    } finally {
      setInvitingUserId(null);
    }
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newDate.trim()) return;
    setCreating(true);
    try {
      const res = await apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          eventDate: newDate.trim(),
          location: newIsOnline ? 'Freebook Live · Online' : newLocation.trim() || 'Community Studio',
          isOnline: newIsOnline,
          description: newDesc.trim(),
          coverUrl: newCover,
        }),
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewLocation('');
      setNewDesc('');
      setFeedback(`Event "${res.event.title}" created.`);
      await loadEvents();
      setSelectedEventId(res.event.id);
    } finally {
      setCreating(false);
    }
  }

  function handleShareEvent(eid: string) {
    navigator.clipboard?.writeText(`${window.location.origin}/?event=${eid}`).catch(() => {});
    setCopiedId(eid);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const pendingInvitesCount = invitations.filter((i) => i.status === 'pending').length;
  const q = search.trim().toLowerCase();

  const filteredEvents = events.filter((ev) => {
    if (scope === 'going' && ev.viewer_rsvp !== 'going' && ev.viewer_rsvp !== 'interested') return false;
    if (scope === 'hosting' && ev.creator_id !== currentUser.id) return false;
    if (categoryFilter === 'Online' && !ev.is_online) return false;
    if (categoryFilter !== 'all' && categoryFilter !== 'Online' && ev.category !== categoryFilter) return false;
    if (q) {
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.location || '').toLowerCase().includes(q) ||
        (ev.description || '').toLowerCase().includes(q) ||
        (ev.organizer_name || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-56px)] bg-[#F0F2F5]">
      {/* LEFT STICKY SIDEBAR */}
      <aside className="w-full lg:w-[320px] xl:w-[360px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:overflow-y-auto fb-scrollbar">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h1 className="text-[24px] font-bold text-[#050505]">Events</h1>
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
              if (selectedEventId) setSelectedEventId(null);
            }}
            placeholder="Search events"
            className="h-9 w-full rounded-full bg-[#F0F2F5] pl-9 pr-4 text-[14px] text-[#050505] placeholder-[#65676B] outline-none focus:bg-white focus:ring-2 focus:ring-[#0866FF]"
          />
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Compass}
              label="Home & Discovery"
              active={!selectedEventId && scope === 'discover'}
              onClick={() => {
                setSelectedEventId(null);
                setScope('discover');
              }}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Calendar}
              label="Going & Interested"
              active={!selectedEventId && scope === 'going'}
              onClick={() => {
                setSelectedEventId(null);
                setScope('going');
              }}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Mail}
              label="Invitations"
              badge={pendingInvitesCount}
              active={!selectedEventId && scope === 'invitations'}
              onClick={() => {
                setSelectedEventId(null);
                setScope('invitations');
              }}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Users}
              label="Hosting"
              active={!selectedEventId && scope === 'hosting'}
              onClick={() => {
                setSelectedEventId(null);
                setScope('hosting');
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
          <span>Create new event</span>
        </button>

        {/* Category Filter */}
        <div className="hidden lg:block mt-4 pt-3 border-t border-[#CED0D4]">
          <div className="px-2 mb-2 text-[15px] font-semibold text-[#65676B]">Categories</div>
          <div className="space-y-0.5">
            {EVENT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedEventId(null);
                  setScope('discover');
                  setCategoryFilter(cat);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[14px] font-medium transition-colors ${
                  categoryFilter === cat && scope === 'discover'
                    ? 'bg-[#E7F3FF] text-[#0866FF] font-semibold'
                    : 'text-[#050505] hover:bg-[#F2F2F2]'
                }`}
              >
                <span>{cat === 'all' ? 'All events' : cat}</span>
              </button>
            ))}
          </div>
        </div>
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

        {selectedEventId && eventDetail?.event ? (
          /* DEDICATED EVENT DETAILS VIEW */
          <div>
            <div className="bg-white border-b border-[#CED0D4]">
              <div className="mx-auto max-w-[1040px]">
                <div className="relative h-52 sm:h-72 lg:h-80 w-full overflow-hidden sm:rounded-b-lg bg-[#18191A]">
                  <SafeEventImg
                    src={eventDetail.event.cover_url}
                    alt={eventDetail.event.title}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedEventId(null)}
                    className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-black/60 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-black/75"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>All Events</span>
                  </button>
                </div>

                {(() => {
                  const dt = formatEventDateShort(eventDetail.event.event_date);
                  const rsvp = eventDetail.event.viewer_rsvp;
                  return (
                    <div className="px-4 sm:px-6 py-4">
                      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <div className="hidden sm:flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl border border-[#CED0D4] bg-white shadow-sm">
                            <span className="text-[11px] font-bold uppercase text-[#D92D20] leading-none">{dt.month}</span>
                            <span className="text-[22px] font-bold text-[#050505] leading-tight tabular-nums">{dt.day}</span>
                          </div>
                          <div>
                            <div className="text-[13px] font-bold uppercase text-[#D92D20]">{dt.full}</div>
                            <h2 className="mt-0.5 text-[24px] sm:text-[28px] font-bold text-[#050505] leading-snug">
                              {eventDetail.event.title}
                            </h2>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[14px] text-[#65676B]">
                              <span>{eventDetail.event.location}</span>
                              <span aria-hidden="true">·</span>
                              <span>{eventDetail.event.category}</span>
                            </div>
                          </div>
                        </div>

                        {/* RSVP & Invite Actions */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRsvp(eventDetail.event.id, 'interested')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[14px] font-semibold transition-colors ${
                              rsvp === 'interested'
                                ? 'bg-[#E7F3FF] text-[#0866FF]'
                                : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                            }`}
                          >
                            <Star className={`h-4 w-4 ${rsvp === 'interested' ? 'fill-[#0866FF]' : ''}`} />
                            <span>Interested</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRsvp(eventDetail.event.id, 'going')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[14px] font-semibold transition-colors ${
                              rsvp === 'going'
                                ? 'bg-[#0866FF] text-white'
                                : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                            }`}
                          >
                            <Check className="h-4 w-4" />
                            <span>Going</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setInviteModalOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#E4E6EB] px-3.5 py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                          >
                            <UserPlus className="h-4 w-4" />
                            <span>Invite</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareEvent(eventDetail.event.id)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#E4E6EB] px-3.5 py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                          >
                            <Share2 className="h-4 w-4" />
                            <span>{copiedId === eventDetail.event.id ? 'Copied' : 'Share'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="mx-auto max-w-[1040px] p-4 sm:p-6">
              {detailLoading ? (
                <div className="fb-card p-8 text-center text-[15px] text-[#65676B]">Loading event details...</div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-12 items-start">
                  {/* Details Card */}
                  <div className="lg:col-span-7 fb-card p-5 space-y-4">
                    <h3 className="text-[18px] font-bold text-[#050505]">Details</h3>
                    <div className="space-y-3 text-[14px] text-[#050505]">
                      <div className="flex items-center gap-3">
                        <Users className="h-5 w-5 text-[#65676B] shrink-0" />
                        <span className="tabular-nums">
                          {Number(eventDetail.event.attendees_count || 1).toLocaleString()} people responded (
                          {Number(eventDetail.event.rsvp_going_count || 0)} going ·{' '}
                          {Number(eventDetail.event.rsvp_interested_count || 0)} interested)
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        {eventDetail.event.is_online ? (
                          <Video className="h-5 w-5 text-[#0866FF] shrink-0" />
                        ) : (
                          <MapPin className="h-5 w-5 text-[#65676B] shrink-0" />
                        )}
                        <span>{eventDetail.event.location}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Clock className="h-5 w-5 text-[#65676B] shrink-0" />
                        <span>{formatEventDateShort(eventDetail.event.event_date).full}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Avatar src={eventDetail.event.organizer_avatar} name={eventDetail.event.organizer_name} size={24} />
                        <span>
                          Event by{' '}
                          <button
                            type="button"
                            onClick={() => onOpenProfile(eventDetail.event.creator_id)}
                            className="font-semibold hover:underline inline-flex items-center gap-1"
                          >
                            <span>{eventDetail.event.organizer_name}</span>
                            {Boolean(eventDetail.event.organizer_verified) && <VerifiedBadge size={13} />}
                          </button>
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#CED0D4]">
                      <p className="text-[15px] leading-relaxed text-[#050505] whitespace-pre-wrap">
                        {eventDetail.event.description}
                      </p>
                    </div>
                  </div>

                  {/* Guests / Attendees Card */}
                  <div className="lg:col-span-5 fb-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[18px] font-bold text-[#050505]">Guests</h3>
                      <button
                        type="button"
                        onClick={() => setInviteModalOpen(true)}
                        className="text-[14px] font-semibold text-[#0866FF] hover:underline"
                      >
                        Invite friends
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-center pb-2 border-b border-[#CED0D4]">
                      <div className="rounded-lg bg-[#F0F2F5] py-2">
                        <div className="text-[18px] font-bold text-[#050505] tabular-nums">
                          {Number(eventDetail.event.rsvp_going_count || 0)}
                        </div>
                        <div className="text-[12px] text-[#65676B]">Going</div>
                      </div>
                      <div className="rounded-lg bg-[#F0F2F5] py-2">
                        <div className="text-[18px] font-bold text-[#050505] tabular-nums">
                          {Number(eventDetail.event.rsvp_interested_count || 0)}
                        </div>
                        <div className="text-[12px] text-[#65676B]">Interested</div>
                      </div>
                    </div>
                    <div className="space-y-2.5">
                      {eventDetail.attendees.length === 0 ? (
                        <p className="text-[14px] text-[#65676B]">Be the first to RSVP to this event.</p>
                      ) : (
                        eventDetail.attendees.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => onOpenProfile(att.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg p-1.5 text-left hover:bg-[#F2F2F2]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar src={att.avatar_url} name={att.full_name} size={36} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 text-[14px] font-semibold text-[#050505] truncate">
                                  <span>{att.full_name}</span>
                                  {Boolean(att.is_verified) && <VerifiedBadge size={13} />}
                                </div>
                                <div className="text-[12px] text-[#65676B] capitalize">{att.rsvp_status}</div>
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : scope === 'invitations' ? (
          /* EVENT INVITATIONS VIEW */
          <div className="mx-auto max-w-[920px] p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="text-[20px] font-bold text-[#050505]">Event invitations</h2>
              <p className="text-[13px] text-[#65676B]">
                Respond to event invitations sent by friends and creators.
              </p>
            </div>

            {invitations.length === 0 ? (
              <div className="fb-card p-10 text-center space-y-2">
                <Mail className="h-10 w-10 mx-auto text-[#65676B]" />
                <h3 className="text-[18px] font-bold text-[#050505]">No event invitations</h3>
                <p className="text-[14px] text-[#65676B]">When friends invite you to events, they will appear here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {invitations.map((inv) => {
                  const dt = formatEventDateShort(inv.event_date);
                  return (
                    <div key={inv.id} className="fb-card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setSelectedEventId(inv.event_id)}
                        className="flex items-center gap-3.5 text-left min-w-0 flex-1"
                      >
                        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-[#F0F2F5]">
                          <SafeEventImg src={inv.event_cover_url} alt={inv.event_title} className="h-full w-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12px] font-bold uppercase text-[#D92D20]">{dt.full}</div>
                          <h3 className="text-[16px] font-bold text-[#050505] truncate">{inv.event_title}</h3>
                          <div className="text-[13px] text-[#65676B] truncate">{inv.event_location}</div>
                          <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#65676B]">
                            <Avatar src={inv.inviter_avatar} name={inv.inviter_name} size={18} />
                            <span>
                              Invited by <strong className="font-semibold text-[#050505]">{inv.inviter_name}</strong>
                            </span>
                          </div>
                        </div>
                      </button>

                      {inv.status === 'pending' ? (
                        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => handleRespondInvitation(inv.id, 'going')}
                            className="flex-1 sm:flex-none rounded-md bg-[#0866FF] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#0055E5]"
                          >
                            Going
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondInvitation(inv.id, 'interested')}
                            className="flex-1 sm:flex-none rounded-md bg-[#E7F3FF] px-3.5 py-2 text-[13px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
                          >
                            Interested
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondInvitation(inv.id, 'decline')}
                            className="flex-1 sm:flex-none rounded-md bg-[#E4E6EB] px-3.5 py-2 text-[13px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                          >
                            Decline
                          </button>
                        </div>
                      ) : (
                        <span className="text-[13px] font-semibold text-[#65676B] capitalize">
                          {inv.status}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* EVENTS HOME & DISCOVERY */
          <div className="mx-auto max-w-[1040px] p-4 sm:p-6 space-y-5">
            {/* Pending Invitations Strip on Home */}
            {scope === 'discover' && pendingInvitesCount > 0 && (
              <div className="fb-card p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E7F3FF] text-[#0866FF]">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[15px] font-bold text-[#050505]">
                      You have {pendingInvitesCount} pending event {pendingInvitesCount === 1 ? 'invitation' : 'invitations'}
                    </div>
                    <div className="text-[13px] text-[#65676B]">
                      Respond to let your friends know if you can make it.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScope('invitations')}
                  className="rounded-md bg-[#E7F3FF] px-4 py-2 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF]"
                >
                  View invitations
                </button>
              </div>
            )}

            {/* Mobile Category Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:hidden no-scrollbar">
              {EVENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                    categoryFilter === cat
                      ? 'bg-[#E7F3FF] text-[#0866FF]'
                      : 'bg-white text-[#050505] border border-[#CED0D4]'
                  }`}
                >
                  {cat === 'all' ? 'All events' : cat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[20px] font-bold text-[#050505]">
                  {scope === 'going'
                    ? 'Your upcoming events'
                    : scope === 'hosting'
                    ? 'Events you host'
                    : 'Discover events'}
                </h2>
                <p className="text-[13px] text-[#65676B]">
                  Workshops, live creator streams, and community meetups.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5]"
              >
                <Plus className="h-4 w-4" />
                <span>Create event</span>
              </button>
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="fb-card h-72 animate-pulse bg-white" />
                ))}
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="fb-card p-10 text-center space-y-2">
                <Calendar className="h-10 w-10 mx-auto text-[#65676B]" />
                <h3 className="text-[18px] font-bold text-[#050505]">No matching events</h3>
                <p className="text-[14px] text-[#65676B]">
                  Try another category filter or create a new event for your community.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredEvents.map((ev) => {
                  const dt = formatEventDateShort(ev.event_date);
                  const rsvp = ev.viewer_rsvp;
                  return (
                    <div key={ev.id} className="fb-card overflow-hidden flex flex-col justify-between">
                      <div>
                        <button
                          type="button"
                          onClick={() => setSelectedEventId(ev.id)}
                          className="relative block h-44 w-full bg-[#18191A] text-left"
                        >
                          <SafeEventImg src={ev.cover_url} alt={ev.title} className="h-full w-full object-cover" />
                          {Boolean(ev.is_online) && (
                            <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                              <Video className="h-3 w-3" />
                              Online
                            </span>
                          )}
                        </button>
                        <div className="p-4 space-y-1.5">
                          <div className="text-[12px] font-bold uppercase text-[#D92D20]">{dt.full}</div>
                          <button
                            type="button"
                            onClick={() => setSelectedEventId(ev.id)}
                            className="text-[17px] font-bold text-[#050505] hover:underline text-left line-clamp-2"
                          >
                            {ev.title}
                          </button>
                          <div className="text-[13px] text-[#65676B] truncate">{ev.location}</div>
                          <div className="text-[13px] text-[#65676B] tabular-nums">
                            {Number(ev.attendees_count || 1).toLocaleString()} interested or going
                          </div>
                        </div>
                      </div>

                      <div className="px-4 pb-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => handleRsvp(ev.id, 'interested', e)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-[14px] font-semibold transition-colors ${
                            rsvp === 'interested'
                              ? 'bg-[#E7F3FF] text-[#0866FF]'
                              : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${rsvp === 'interested' ? 'fill-[#0866FF]' : ''}`} />
                          <span>Interested</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleRsvp(ev.id, 'going', e)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-[14px] font-semibold transition-colors ${
                            rsvp === 'going'
                              ? 'bg-[#0866FF] text-white'
                              : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                          }`}
                        >
                          <Check className="h-4 w-4" />
                          <span>Going</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* INVITE FRIENDS MODAL */}
      {inviteModalOpen && eventDetail?.event && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-[460px] max-h-[85vh] flex flex-col rounded-xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#CED0D4] px-5 py-3.5">
              <h2 className="text-[19px] font-bold text-[#050505]">Invite friends</h2>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5 fb-scrollbar">
              {eventDetail.invitableUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg p-2 hover:bg-[#F2F2F2]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={u.avatar_url} name={u.full_name} size={40} />
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[#050505] truncate">{u.full_name}</div>
                      <div className="text-[12px] text-[#65676B] truncate">{u.city || 'Freebook Member'}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(u.already_invited) || invitingUserId === u.id}
                    onClick={() => handleSendInvite(u.id)}
                    className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold shrink-0 ${
                      u.already_invited
                        ? 'bg-[#E4E6EB] text-[#65676B] cursor-default'
                        : 'bg-[#E7F3FF] text-[#0866FF] hover:bg-[#DCEBFF]'
                    }`}
                  >
                    {u.already_invited ? 'Invited' : invitingUserId === u.id ? 'Sending...' : 'Invite'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CREATE EVENT MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-[520px] max-h-[90vh] overflow-y-auto rounded-xl bg-white shadow-2xl fb-scrollbar">
            <div className="flex items-center justify-between border-b border-[#CED0D4] px-5 py-3.5">
              <h2 className="text-[20px] font-bold text-[#050505]">Create event</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="p-5 space-y-3.5">
              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Event name</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Dhaka Film Color Grading Meetup"
                  className="fb-input text-[14px]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Date & time</label>
                  <input
                    type="text"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    placeholder="2026-12-28 18:00"
                    className="fb-input text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="fb-input text-[14px]"
                  >
                    <option value="Workshop">Workshop</option>
                    <option value="Meetup">Meetup</option>
                    <option value="Music & Audio">Music & Audio</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-[14px] font-medium text-[#050505] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsOnline}
                  onChange={(e) => setNewIsOnline(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0866FF]"
                />
                <span>Is it online? (Freebook Live)</span>
              </label>

              {!newIsOnline && (
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Location</label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Studio address or city"
                    className="fb-input text-[14px]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Share schedule, speakers, and what guests should bring..."
                  className="w-full rounded-md border border-[#CED0D4] px-3 py-2 text-[14px] text-[#050505] outline-none focus:border-[#0866FF]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Cover photo</label>
                <div className="grid grid-cols-4 gap-2">
                  {PRESET_EVENT_COVERS.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setNewCover(url)}
                      className={`overflow-hidden rounded-md border-2 ${
                        newCover === url ? 'border-[#0866FF]' : 'border-transparent'
                      }`}
                    >
                      <img src={url} alt="Cover preset" referrerPolicy="no-referrer" className="h-12 w-full object-cover" />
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
                  disabled={creating || !newTitle.trim()}
                  className="rounded-md bg-[#0866FF] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
