import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Send,
  ThumbsUp,
  Image as ImageIcon,
  Info,
  Smile,
  ArrowLeft,
  User as UserIcon,
  Phone,
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  VolumeX,
  Bell,
  BellOff,
  ChevronDown,
  ChevronRight,
  Reply,
  X,
  Palette,
  Edit3,
  Check,
  Images,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, VerifiedBadge, formatRelativeTime } from './FbShared';

const REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '😠', '👍'];
const PICKER_EMOJIS = [
  '😀', '😂', '🥰', '😍', '🤩', '😎', '🙌', '👏',
  '👍', '❤️', '🔥', '🎉', '✨', '🙏', '💯', '🚀',
  '😮', '😢', '🤔', '🤝', '🎬', '📸', '🎵', '☕',
];

const QUICK_IMAGES = [
  { label: 'Studio Rig', url: '/src/assets/images/story_camera_rig_1796710867759.jpg' },
  { label: 'Dhaka Street', url: '/src/assets/images/story_dhaka_street_1796710864952.jpg' },
  { label: 'Creator Desk', url: '/src/assets/images/cover_creator_studio_1796709436030.jpg' },
  { label: 'Urban Skyline', url: '/src/assets/images/cover_profile_urban_1796710866199.jpg' },
];

const CHAT_THEMES = [
  { id: 'classic', label: 'Classic Blue', color: '#0866FF' },
  { id: 'berry', label: 'Berry', color: '#8B3DFF' },
  { id: 'crimson', label: 'Sunset', color: '#FA3C4C' },
  { id: 'emerald', label: 'Emerald', color: '#2E9B4F' },
  { id: 'slate', label: 'Ocean', color: '#0084FF' },
];

type ChatPrefs = {
  themeColor: string;
  quickEmoji: string;
  nickname: string;
  muted: boolean;
};

const DEFAULT_PREFS: ChatPrefs = {
  themeColor: '#0866FF',
  quickEmoji: '👍',
  nickname: '',
  muted: false,
};

function isSingleEmoji(str: string) {
  const trimmed = str.trim();
  return trimmed.length > 0 && trimmed.length <= 4 && /^[\p{Emoji}\u200d\ufe0f]+$/u.test(trimmed);
}

function formatCallDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function MessengerView({
  currentUser,
  initialPeerId,
  onOpenProfile,
  onRefreshUser,
}: {
  currentUser: any;
  initialPeerId?: string | null;
  onOpenProfile: (userId: string) => void;
  onRefreshUser: () => void;
}) {
  const [peers, setPeers] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(initialPeerId || null);
  const [chatFilter, setChatFilter] = useState<'all' | 'unread'>('all');
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [showAttachmentTray, setShowAttachmentTray] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [replyingTo, setReplyingTo] = useState<any | null>(null);
  const [showInfoPanel, setShowInfoPanel] = useState(true);
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false);

  // Thread search & highlight
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Info sidebar accordions & Chat Settings
  const [openSection, setOpenSection] = useState<'search' | 'media' | 'customize' | 'privacy' | null>('customize');
  const [prefsByPeer, setPrefsByPeer] = useState<Record<string, ChatPrefs>>(() => {
    try {
      const raw = localStorage.getItem('fb_messenger_prefs');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');

  // Image Lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Audio / Video Call state
  const [activeCall, setActiveCall] = useState<{
    mode: 'audio' | 'video';
    peer: any;
    status: 'ringing' | 'connected';
    seconds: number;
    mutedMic: boolean;
    speakerOn: boolean;
    camOn: boolean;
  } | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [loading, setLoading] = useState(true);
  const threadEndRef = useRef<HTMLDivElement>(null);

  async function loadThreads() {
    try {
      const res = await apiFetch('/api/messenger/threads');
      setPeers(res.peers || []);
      setMessages(res.messages || []);
      if (!selectedPeerId && !initialPeerId && res.peers?.length > 0) {
        setSelectedPeerId(res.peers[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadThreads();
  }, []);

  useEffect(() => {
    if (initialPeerId) setSelectedPeerId(initialPeerId);
  }, [initialPeerId]);

  useEffect(() => {
    if (!selectedPeerId) return;
    setReplyingTo(null);
    setInChatSearch('');
    setHighlightedMsgId(null);
    setEditingNickname(false);
    apiFetch(`/api/messenger/read/${selectedPeerId}`, { method: 'POST' })
      .then(() => onRefreshUser())
      .catch(() => {});
  }, [selectedPeerId]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedPeerId]);

  // Call timer & media stream cleanup
  useEffect(() => {
    if (!activeCall) return;
    if (activeCall.status === 'ringing') {
      const ringTimer = window.setTimeout(() => {
        setActiveCall((c) => (c ? { ...c, status: 'connected' } : null));
      }, 1400);
      return () => window.clearTimeout(ringTimer);
    }
    const tick = window.setInterval(() => {
      setActiveCall((c) => (c ? { ...c, seconds: c.seconds + 1 } : null));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [activeCall?.status, Boolean(activeCall)]);

  function stopLocalStream() {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
    }
  }

  useEffect(() => {
    return () => stopLocalStream();
  }, []);

  function updatePeerPrefs(peerId: string, patch: Partial<ChatPrefs>) {
    setPrefsByPeer((prev) => {
      const current = prev[peerId] || DEFAULT_PREFS;
      const next = { ...prev, [peerId]: { ...current, ...patch } };
      try {
        localStorage.setItem('fb_messenger_prefs', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }

  const activePeer = peers.find((p) => p.id === selectedPeerId) || null;
  const activePrefs: ChatPrefs = selectedPeerId
    ? { ...DEFAULT_PREFS, ...(prefsByPeer[selectedPeerId] || {}) }
    : DEFAULT_PREFS;

  const displayPeerName = activePeer
    ? activePrefs.nickname.trim() || activePeer.full_name
    : '';

  const threadMessages = messages.filter(
    (m) =>
      (m.sender_id === currentUser.id && m.recipient_id === selectedPeerId) ||
      (m.sender_id === selectedPeerId && m.recipient_id === currentUser.id)
  );

  const sharedAttachments = threadMessages.filter((m) => m.attachment_url);
  const searchedThreadMessages = inChatSearch.trim()
    ? threadMessages.filter((m) =>
        m.body?.toLowerCase().includes(inChatSearch.toLowerCase())
      )
    : [];

  async function handleSend(customBody?: string) {
    if (!selectedPeerId) return;
    let body = (customBody ?? text).trim();
    if (!body && !attachmentUrl.trim()) return;
    if (replyingTo && !customBody) {
      const snippet = replyingTo.body?.slice(0, 60) || 'Attachment';
      body = `↩ "${snippet}"\n${body}`;
    }
    await apiFetch('/api/messages', {
      method: 'POST',
      body: JSON.stringify({
        recipientId: selectedPeerId,
        body: body || 'Sent an image',
        attachmentUrl: attachmentUrl.trim() || undefined,
      }),
    });
    if (!customBody) setText('');
    setAttachmentUrl('');
    setReplyingTo(null);
    setShowAttachmentTray(false);
    setShowEmojiPicker(false);
    await loadThreads();
  }

  async function handleReactMessage(msgId: string, emoji: string, currentReaction?: string) {
    await apiFetch(`/api/messages/${msgId}/react`, {
      method: 'PATCH',
      body: JSON.stringify({ reaction: currentReaction === emoji ? null : emoji }),
    });
    await loadThreads();
  }

  async function startCall(mode: 'audio' | 'video') {
    if (!activePeer) return;
    stopLocalStream();
    let camReady = false;
    if (mode === 'video' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        localStreamRef.current = stream;
        camReady = true;
        setTimeout(() => {
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        }, 50);
      } catch {
        camReady = false;
      }
    }
    setActiveCall({
      mode,
      peer: activePeer,
      status: 'ringing',
      seconds: 0,
      mutedMic: false,
      speakerOn: true,
      camOn: camReady,
    });
  }

  async function endCall() {
    if (!activeCall) return;
    const { mode, peer, status, seconds } = activeCall;
    stopLocalStream();
    setActiveCall(null);
    const label =
      status === 'connected'
        ? `${mode === 'video' ? '📹 Video call' : '📞 Audio call'} · ${formatCallDuration(seconds)}`
        : `${mode === 'video' ? '📹 Missed video call' : '📞 Missed audio call'}`;
    await apiFetch('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ recipientId: peer.id, body: label }),
    });
    await loadThreads();
  }

  function jumpToMessage(msgId: string) {
    setHighlightedMsgId(msgId);
    setMobileInfoOpen(false);
    const el = document.getElementById(`msg-row-${msgId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => setHighlightedMsgId(null), 2200);
  }

  const filteredPeers = peers.filter((p) => {
    const matchesQuery =
      !search.trim() ||
      p.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (prefsByPeer[p.id]?.nickname || '').toLowerCase().includes(search.toLowerCase());
    if (!matchesQuery) return false;
    if (chatFilter === 'unread') {
      const hasUnread = messages.some(
        (m) => m.sender_id === p.id && m.recipient_id === currentUser.id && !m.is_read
      );
      return hasUnread;
    }
    return true;
  });

  function renderInfoContent() {
    if (!activePeer) return null;
    return (
      <div className="p-4 flex flex-col items-center">
        <Avatar src={activePeer.avatar_url} name={activePeer.full_name} size={76} online />
        <div className="mt-2.5 flex items-center gap-1 text-[17px] font-bold text-[#050505]">
          <span>{displayPeerName}</span>
          {Boolean(activePeer.is_verified) && <VerifiedBadge size={15} />}
        </div>
        {activePrefs.nickname && (
          <div className="text-[12px] text-[#65676B]">{activePeer.full_name}</div>
        )}
        <div className="text-[13px] text-[#65676B]">Active now</div>

        {/* 3 Quick Circular Messenger Actions */}
        <div className="mt-4 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => onOpenProfile(activePeer.id)}
            className="flex flex-col items-center gap-1 text-[12px] font-medium text-[#050505]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF]">
              <UserIcon className="h-4 w-4" />
            </span>
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => updatePeerPrefs(activePeer.id, { muted: !activePrefs.muted })}
            className="flex flex-col items-center gap-1 text-[12px] font-medium text-[#050505]"
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full ${
                activePrefs.muted ? 'bg-[#E7F3FF] text-[#0866FF]' : 'bg-[#E4E6EB] hover:bg-[#D8DADF]'
              }`}
            >
              {activePrefs.muted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            </span>
            <span>{activePrefs.muted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenSection('search');
              setInChatSearchOpen(true);
            }}
            className="flex flex-col items-center gap-1 text-[12px] font-medium text-[#050505]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF]">
              <Search className="h-4 w-4" />
            </span>
            <span>Search</span>
          </button>
        </div>

        {/* Messenger Accordion Panels */}
        <div className="mt-5 w-full space-y-1 border-t border-[#E4E6EB] pt-3 text-left">
          {/* 1. Search in Conversation */}
          <div>
            <button
              type="button"
              onClick={() => setOpenSection(openSection === 'search' ? null : 'search')}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-[14px] font-semibold text-[#050505] hover:bg-[#F2F2F2]"
            >
              <span>Search in conversation</span>
              {openSection === 'search' ? (
                <ChevronDown className="h-4 w-4 text-[#65676B]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[#65676B]" />
              )}
            </button>
            {openSection === 'search' && (
              <div className="px-2 pb-3 space-y-2">
                <input
                  type="text"
                  value={inChatSearch}
                  onChange={(e) => setInChatSearch(e.target.value)}
                  placeholder="Search messages..."
                  className="w-full rounded-full bg-[#F0F2F5] px-3 py-1.5 text-[13px] text-[#050505] outline-none focus:ring-1 focus:ring-[#0866FF]"
                />
                {inChatSearch.trim() && (
                  <div className="max-h-40 overflow-y-auto space-y-1 fb-scrollbar">
                    {searchedThreadMessages.length === 0 ? (
                      <div className="text-[12px] text-[#65676B] px-1">No matching messages.</div>
                    ) : (
                      searchedThreadMessages.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => jumpToMessage(m.id)}
                          className="w-full rounded-md p-2 text-left hover:bg-[#F2F2F2]"
                        >
                          <div className="text-[12px] font-medium text-[#050505] truncate">
                            {m.body}
                          </div>
                          <div className="text-[11px] text-[#65676B]">
                            {formatRelativeTime(m.created_at)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Customize Chat (Chat Settings) */}
          <div>
            <button
              type="button"
              onClick={() => setOpenSection(openSection === 'customize' ? null : 'customize')}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-[14px] font-semibold text-[#050505] hover:bg-[#F2F2F2]"
            >
              <span>Customize chat</span>
              {openSection === 'customize' ? (
                <ChevronDown className="h-4 w-4 text-[#65676B]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[#65676B]" />
              )}
            </button>
            {openSection === 'customize' && (
              <div className="px-2 pb-3 space-y-3">
                {/* Theme Colors */}
                <div>
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-[#65676B] mb-1.5">
                    <Palette className="h-3.5 w-3.5" />
                    <span>Theme color</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {CHAT_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        title={th.label}
                        onClick={() =>
                          updatePeerPrefs(activePeer.id, { themeColor: th.color })
                        }
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110 ${
                          activePrefs.themeColor === th.color ? 'ring-2 ring-offset-2 ring-[#050505]' : ''
                        }`}
                        style={{ backgroundColor: th.color }}
                      >
                        {activePrefs.themeColor === th.color && (
                          <Check className="h-3.5 w-3.5 text-white" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Reaction Emoji */}
                <div>
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-[#65676B] mb-1.5">
                    <Smile className="h-3.5 w-3.5" />
                    <span>Change emoji</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {['👍', '❤️', '😂', '🔥', '🎉', '👏'].map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => updatePeerPrefs(activePeer.id, { quickEmoji: em })}
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-base transition-colors ${
                          activePrefs.quickEmoji === em
                            ? 'bg-[#E7F3FF] ring-1 ring-[#0866FF]'
                            : 'hover:bg-[#F2F2F2]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Edit Nickname */}
                <div>
                  <div className="flex items-center justify-between text-[12px] font-semibold text-[#65676B] mb-1">
                    <span className="flex items-center gap-1.5">
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Nickname</span>
                    </span>
                    {!editingNickname && (
                      <button
                        type="button"
                        onClick={() => {
                          setNicknameDraft(activePrefs.nickname);
                          setEditingNickname(true);
                        }}
                        className="text-[#0866FF] hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  {editingNickname ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        updatePeerPrefs(activePeer.id, { nickname: nicknameDraft.trim() });
                        setEditingNickname(false);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={nicknameDraft}
                        onChange={(e) => setNicknameDraft(e.target.value)}
                        placeholder={activePeer.full_name}
                        className="fb-input flex-1 px-2.5 py-1 text-[13px]"
                      />
                      <button type="submit" className="fb-btn-primary px-2.5 py-1 text-[12px]">
                        Save
                      </button>
                    </form>
                  ) : (
                    <div className="text-[13px] text-[#050505]">
                      {activePrefs.nickname || 'Default name'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. Shared Media */}
          <div>
            <button
              type="button"
              onClick={() => setOpenSection(openSection === 'media' ? null : 'media')}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-[14px] font-semibold text-[#050505] hover:bg-[#F2F2F2]"
            >
              <span className="flex items-center gap-1.5">
                <Images className="h-4 w-4 text-[#65676B]" />
                <span>Shared media ({sharedAttachments.length})</span>
              </span>
              {openSection === 'media' ? (
                <ChevronDown className="h-4 w-4 text-[#65676B]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[#65676B]" />
              )}
            </button>
            {openSection === 'media' && (
              <div className="px-2 pb-3">
                {sharedAttachments.length === 0 ? (
                  <p className="text-[12px] text-[#65676B]">No photos shared yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {sharedAttachments.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setLightboxUrl(m.attachment_url)}
                        className="aspect-square overflow-hidden rounded-md bg-[#F0F2F5]"
                      >
                        <img
                          src={m.attachment_url}
                          alt="Shared media"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover hover:scale-105 transition-transform"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 4. Contact Details & Privacy */}
          <div>
            <button
              type="button"
              onClick={() => setOpenSection(openSection === 'privacy' ? null : 'privacy')}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-[14px] font-semibold text-[#050505] hover:bg-[#F2F2F2]"
            >
              <span>About & privacy</span>
              {openSection === 'privacy' ? (
                <ChevronDown className="h-4 w-4 text-[#65676B]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[#65676B]" />
              )}
            </button>
            {openSection === 'privacy' && (
              <div className="px-2 pb-3 space-y-1.5 text-[13px] text-[#65676B]">
                {activePeer.work && <div className="text-[#050505]">{activePeer.work}</div>}
                {activePeer.city && <div>Lives in {activePeer.city}</div>}
                {activePeer.bio && <div className="text-[12px]">{activePeer.bio}</div>}
                <button
                  type="button"
                  onClick={() => onOpenProfile(activePeer.id)}
                  className="mt-1 block text-[13px] font-semibold text-[#0866FF] hover:underline"
                >
                  View full profile
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-104px)] md:h-[calc(100vh-56px)] bg-white border-t border-[#CED0D4]">
      {/* LEFT CONVERSATION LIST */}
      <aside
        className={`${
          selectedPeerId ? 'hidden md:flex' : 'flex'
        } w-full md:w-[310px] lg:w-[350px] shrink-0 flex-col border-r border-[#CED0D4]`}
      >
        <div className="p-3.5 pb-2 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[24px] font-bold text-[#050505]">Chats</h1>
            <div className="flex items-center gap-1.5">
              {(['all', 'unread'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setChatFilter(tab)}
                  className={`rounded-full px-3 py-1 text-[13px] font-semibold capitalize transition-colors ${
                    chatFilter === tab
                      ? 'bg-[#E7F3FF] text-[#0866FF]'
                      : 'bg-[#F0F2F5] text-[#65676B] hover:bg-[#E4E6EB]'
                  }`}
                >
                  {tab === 'all' ? 'Inbox' : 'Unread'}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#65676B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Messenger"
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
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-0.5 fb-scrollbar">
          {loading ? (
            <div className="p-4 text-sm text-[#65676B]">Loading chats...</div>
          ) : filteredPeers.length === 0 ? (
            <div className="p-6 text-center text-[14px] text-[#65676B]">
              {chatFilter === 'unread' ? 'No unread conversations.' : 'No conversations found.'}
            </div>
          ) : (
            filteredPeers.map((peer) => {
              const peerMsgs = messages.filter(
                (m) => m.sender_id === peer.id || m.recipient_id === peer.id
              );
              const lastMsg = peerMsgs[peerMsgs.length - 1];
              const unreadCount = peerMsgs.filter(
                (m) => m.sender_id === peer.id && m.recipient_id === currentUser.id && !m.is_read
              ).length;
              const isSelected = selectedPeerId === peer.id;
              const peerPrefs = prefsByPeer[peer.id];
              const labelName = peerPrefs?.nickname?.trim() || peer.full_name;

              return (
                <button
                  key={peer.id}
                  type="button"
                  onClick={() => setSelectedPeerId(peer.id)}
                  className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-colors ${
                    isSelected ? 'bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
                  }`}
                >
                  <Avatar src={peer.avatar_url} name={peer.full_name} size={52} online />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[15px] font-semibold text-[#050505] flex items-center gap-1">
                        <span className="truncate">{labelName}</span>
                        {peerPrefs?.muted && <BellOff className="h-3.5 w-3.5 text-[#65676B] shrink-0" />}
                      </span>
                      {lastMsg && (
                        <span className="text-[12px] text-[#65676B] shrink-0">
                          {formatRelativeTime(lastMsg.created_at)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span
                        className={`truncate text-[13px] ${
                          unreadCount > 0 ? 'font-semibold text-[#050505]' : 'text-[#65676B]'
                        }`}
                      >
                        {lastMsg
                          ? `${lastMsg.sender_id === currentUser.id ? 'You: ' : ''}${
                              lastMsg.attachment_url && lastMsg.body === 'Sent an image'
                                ? 'Sent a photo'
                                : lastMsg.body
                            }`
                          : 'Start a conversation'}
                      </span>
                      {unreadCount > 0 && (
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#0866FF]" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* CENTER CHAT WINDOW */}
      <section
        className={`${
          selectedPeerId ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col min-w-0 bg-white relative`}
      >
        {!activePeer ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E7F3FF] text-[#0866FF] mb-3">
              <Search className="h-7 w-7" />
            </div>
            <div className="text-[18px] font-bold text-[#050505]">Select a chat</div>
            <p className="mt-1 text-[14px] text-[#65676B]">
              Choose a conversation on the left to start messaging or calling.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Top Header */}
            <div className="flex items-center justify-between border-b border-[#CED0D4] px-3 sm:px-4 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedPeerId(null)}
                  className="md:hidden rounded-full p-1.5 hover:bg-[#F2F2F2]"
                  style={{ color: activePrefs.themeColor }}
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile(activePeer.id)}
                  className="flex items-center gap-2.5 text-left min-w-0"
                >
                  <Avatar src={activePeer.avatar_url} name={activePeer.full_name} size={40} online />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[15px] font-semibold text-[#050505] hover:underline truncate">
                      <span className="truncate">{displayPeerName}</span>
                      {Boolean(activePeer.is_verified) && <VerifiedBadge size={14} />}
                    </div>
                    <div className="text-[12px] text-[#65676B]">Active now</div>
                  </div>
                </button>
              </div>

              {/* Audio Call, Video Call, In-Chat Search, Info Icons */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startCall('audio')}
                  aria-label="Start audio call"
                  title="Start a voice call"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F2F2F2] transition-colors"
                  style={{ color: activePrefs.themeColor }}
                >
                  <Phone className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => startCall('video')}
                  aria-label="Start video call"
                  title="Start a video call"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F2F2F2] transition-colors"
                  style={{ color: activePrefs.themeColor }}
                >
                  <Video className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setInChatSearchOpen((v) => !v)}
                  aria-label="Search in conversation"
                  title="Search messages"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    inChatSearchOpen ? 'bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
                  }`}
                  style={{ color: activePrefs.themeColor }}
                >
                  <Search className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.innerWidth < 1280) {
                      setMobileInfoOpen((v) => !v);
                    } else {
                      setShowInfoPanel((v) => !v);
                    }
                  }}
                  aria-label="Conversation information"
                  title="Conversation information"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    showInfoPanel ? 'bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
                  }`}
                  style={{ color: activePrefs.themeColor }}
                >
                  <Info className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Inline Message Search Bar */}
            {inChatSearchOpen && (
              <div className="border-b border-[#E4E6EB] bg-[#F7F8FA] px-4 py-2 flex items-center gap-2">
                <Search className="h-4 w-4 text-[#65676B] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={inChatSearch}
                  onChange={(e) => setInChatSearch(e.target.value)}
                  placeholder="Find in conversation..."
                  className="flex-1 bg-transparent text-[14px] text-[#050505] outline-none"
                />
                {inChatSearch && (
                  <span className="text-[12px] text-[#65676B] tabular-nums">
                    {searchedThreadMessages.length} found
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setInChatSearchOpen(false);
                    setInChatSearch('');
                  }}
                  className="rounded-full p-1 text-[#65676B] hover:bg-[#E4E6EB]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Message History */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 fb-scrollbar">
              <div className="py-5 text-center">
                <div className="mx-auto inline-block">
                  <Avatar src={activePeer.avatar_url} name={activePeer.full_name} size={64} />
                </div>
                <div className="mt-2 text-[17px] font-bold text-[#050505]">{displayPeerName}</div>
                <div className="text-[13px] text-[#65676B]">
                  {activePeer.work || 'You are connected on Freebook'}
                </div>
              </div>

              <div className="space-y-1">
                {threadMessages.map((m, idx) => {
                  const mine = m.sender_id === currentUser.id;
                  const prevMsg = idx > 0 ? threadMessages[idx - 1] : null;
                  const nextMsg = idx < threadMessages.length - 1 ? threadMessages[idx + 1] : null;
                  const samePrev = prevMsg && prevMsg.sender_id === m.sender_id;
                  const sameNext = nextMsg && nextMsg.sender_id === m.sender_id;
                  const isLastMine = mine && idx === threadMessages.length - 1;
                  const emojiOnly = !m.attachment_url && isSingleEmoji(m.body || '');
                  const isMatch =
                    highlightedMsgId === m.id ||
                    (inChatSearch.trim().length > 0 &&
                      m.body?.toLowerCase().includes(inChatSearch.toLowerCase()));

                  return (
                    <div
                      id={`msg-row-${m.id}`}
                      key={m.id}
                      className={`group flex flex-col ${mine ? 'items-end' : 'items-start'} ${
                        samePrev ? 'mt-0.5' : 'mt-3'
                      }`}
                    >
                      <div
                        className={`flex items-end gap-2 max-w-[82%] sm:max-w-[72%] ${
                          mine ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        {!mine && (
                          <div className="w-7 shrink-0">
                            {!sameNext && (
                              <Avatar
                                src={activePeer.avatar_url}
                                name={activePeer.full_name}
                                size={28}
                              />
                            )}
                          </div>
                        )}

                        <div className="relative">
                          {m.attachment_url && (
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(m.attachment_url)}
                              className="block mb-1 overflow-hidden rounded-2xl border border-[#CED0D4]"
                            >
                              <img
                                src={m.attachment_url}
                                alt="Message attachment"
                                referrerPolicy="no-referrer"
                                className="max-h-56 w-auto object-cover hover:opacity-95"
                              />
                            </button>
                          )}

                          {emojiOnly ? (
                            <div className="px-1 py-0.5 text-[38px] leading-none">{m.body}</div>
                          ) : (
                            <div
                              title={formatRelativeTime(m.created_at)}
                              className={`rounded-[18px] px-3.5 py-2 text-[15px] leading-snug whitespace-pre-wrap transition-shadow ${
                                mine ? 'text-white' : 'bg-[#E4E6EB] text-[#050505]'
                              } ${isMatch ? 'ring-2 ring-[#F7B928] ring-offset-1' : ''}`}
                              style={mine ? { backgroundColor: activePrefs.themeColor } : undefined}
                            >
                              {m.body}
                            </div>
                          )}

                          {m.reaction && (
                            <button
                              type="button"
                              onClick={() => handleReactMessage(m.id, m.reaction, m.reaction)}
                              title="Click to remove reaction"
                              className={`absolute -bottom-2.5 ${
                                mine ? 'left-1' : 'right-1'
                              } rounded-full border border-[#E4E6EB] bg-white px-1.5 py-0.5 text-xs shadow-sm`}
                            >
                              {m.reaction}
                            </button>
                          )}
                        </div>

                        {/* Hover Message Actions (React + Reply) */}
                        <div className="hidden group-hover:flex items-center gap-0.5 rounded-full border border-[#E4E6EB] bg-white px-1.5 py-0.5 shadow-sm shrink-0">
                          {REACTION_EMOJIS.slice(0, 4).map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => handleReactMessage(m.id, em, m.reaction)}
                              className="flex h-6 w-6 items-center justify-center rounded-full text-sm hover:scale-125 transition-transform"
                            >
                              {em}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setReplyingTo(m)}
                            title="Reply"
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[#65676B] hover:bg-[#F2F2F2]"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isLastMine && (
                        <div className="mt-1 flex items-center gap-1 px-1 text-[11px] text-[#65676B]">
                          {m.is_read ? (
                            <>
                              <Avatar
                                src={activePeer.avatar_url}
                                name={activePeer.full_name}
                                size={14}
                              />
                              <span>Seen</span>
                            </>
                          ) : (
                            <span>Delivered</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {text.trim().length > 0 && (
                <div className="mt-2 px-1 text-[12px] text-[#65676B]">Composing message...</div>
              )}
              <div ref={threadEndRef} />
            </div>

            {/* Bottom Input Composer */}
            <div className="border-t border-[#CED0D4] px-3 py-2.5 space-y-2 bg-white">
              {replyingTo && (
                <div className="flex items-center justify-between rounded-lg bg-[#F0F2F5] px-3 py-1.5 text-[13px]">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#050505]">
                      Replying to{' '}
                      {replyingTo.sender_id === currentUser.id
                        ? 'yourself'
                        : displayPeerName}
                    </span>
                    <div className="truncate text-[12px] text-[#65676B]">{replyingTo.body}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="ml-2 rounded-full p-1 text-[#65676B] hover:bg-[#E4E6EB]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {showAttachmentTray && (
                <div className="rounded-lg border border-[#E4E6EB] bg-[#F7F8FA] p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#050505]">
                      Attach image URL or choose a studio asset
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAttachmentTray(false)}
                      className="text-[#65676B] hover:text-[#050505]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {QUICK_IMAGES.map((img) => (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => setAttachmentUrl(img.url)}
                        className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-md border-2 ${
                          attachmentUrl === img.url ? 'border-[#0866FF]' : 'border-transparent'
                        }`}
                      >
                        <img
                          src={img.url}
                          alt={img.label}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    placeholder="Paste image URL (https://... or /src/assets/images/...)"
                    className="fb-input w-full px-3 py-1.5 text-[13px]"
                  />
                </div>
              )}

              {showEmojiPicker && (
                <div className="rounded-lg border border-[#E4E6EB] bg-white p-2 shadow-sm flex flex-wrap gap-1">
                  {PICKER_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setText((prev) => `${prev}${em}`)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-[#F2F2F2]"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-1.5 sm:gap-2"
              >
                <button
                  type="button"
                  onClick={() => setShowAttachmentTray((v) => !v)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#F2F2F2]"
                  style={{ color: activePrefs.themeColor }}
                  title="Attach a photo"
                  aria-label="Attach image"
                >
                  <ImageIcon className="h-5 w-5" />
                </button>

                <div className="flex flex-1 items-center rounded-full bg-[#F0F2F5] pl-4 pr-1.5 py-1.5">
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Aa"
                    className="flex-1 bg-transparent text-[15px] text-[#050505] placeholder-[#65676B] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker((v) => !v)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-[#E4E6EB]"
                    style={{ color: activePrefs.themeColor }}
                    title="Choose an emoji"
                    aria-label="Choose emoji"
                  >
                    <Smile className="h-5 w-5" />
                  </button>
                </div>

                {text.trim() || attachmentUrl.trim() ? (
                  <button
                    type="submit"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#F2F2F2]"
                    style={{ color: activePrefs.themeColor }}
                    aria-label="Send message"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSend(activePrefs.quickEmoji || '👍')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#F2F2F2] text-xl"
                    style={{ color: activePrefs.themeColor }}
                    aria-label="Send quick emoji"
                  >
                    {activePrefs.quickEmoji === '👍' ? (
                      <ThumbsUp className="h-5 w-5" />
                    ) : (
                      <span>{activePrefs.quickEmoji}</span>
                    )}
                  </button>
                )}
              </form>
            </div>
          </>
        )}
      </section>

      {/* RIGHT CONTACT INFO / CHAT SETTINGS PANE (Desktop) */}
      {showInfoPanel && activePeer && (
        <aside className="hidden xl:block w-[300px] shrink-0 border-l border-[#CED0D4] overflow-y-auto fb-scrollbar bg-white">
          {renderInfoContent()}
        </aside>
      )}

      {/* MOBILE / TABLET CONTACT INFO DRAWER */}
      {mobileInfoOpen && activePeer && (
        <div className="xl:hidden fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="w-full max-w-[340px] bg-white h-full overflow-y-auto fb-scrollbar shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#CED0D4] px-4 py-3">
              <span className="text-[16px] font-bold text-[#050505]">Chat details</span>
              <button
                type="button"
                onClick={() => setMobileInfoOpen(false)}
                className="rounded-full bg-[#E4E6EB] p-1.5"
              >
                <X className="h-5 w-5 text-[#65676B]" />
              </button>
            </div>
            {renderInfoContent()}
          </div>
        </div>
      )}

      {/* AUDIO / VIDEO CALL OVERLAY */}
      {activeCall && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#18191A] text-white p-6">
          <div className="w-full max-w-4xl flex items-center justify-between">
            <div className="text-[14px] font-semibold text-white/80">
              {activeCall.mode === 'video' ? 'Freebook Video Call' : 'Freebook Voice Call'}
            </div>
            <div className="text-[14px] font-medium text-white/80 tabular-nums">
              {activeCall.status === 'ringing'
                ? 'Calling...'
                : formatCallDuration(activeCall.seconds)}
            </div>
          </div>

          <div className="relative flex flex-col items-center justify-center flex-1 w-full max-w-3xl my-4">
            <div className="flex flex-col items-center text-center">
              <div className="rounded-full ring-4 ring-white/15 shadow-2xl">
                <Avatar
                  src={activeCall.peer.avatar_url}
                  name={activeCall.peer.full_name}
                  size={128}
                />
              </div>
              <h2 className="mt-4 text-[24px] font-bold text-white">
                {activeCall.peer.full_name}
              </h2>
              <p className="mt-1 text-[15px] text-white/75 tabular-nums">
                {activeCall.status === 'ringing'
                  ? 'Ringing...'
                  : `Connected · ${formatCallDuration(activeCall.seconds)}`}
              </p>
            </div>

            {activeCall.mode === 'video' && (
              <div className="mt-6 sm:mt-0 sm:absolute sm:bottom-2 sm:right-2 h-36 w-52 overflow-hidden rounded-xl border border-white/20 bg-[#242526] shadow-xl flex items-center justify-center">
                {activeCall.camOn && localStreamRef.current ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-white/70 text-[12px]">
                    <Avatar
                      src={currentUser.avatar_url}
                      name={currentUser.full_name}
                      size={44}
                    />
                    <span>{activeCall.camOn ? 'Camera ready' : 'Camera off'}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            {activeCall.mode === 'video' && (
              <button
                type="button"
                onClick={() =>
                  setActiveCall((c) => (c ? { ...c, camOn: !c.camOn } : null))
                }
                aria-label="Toggle camera"
                className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                  activeCall.camOn ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-[#050505]'
                }`}
              >
                {activeCall.camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setActiveCall((c) => (c ? { ...c, mutedMic: !c.mutedMic } : null))
              }
              aria-label="Toggle microphone"
              className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                !activeCall.mutedMic ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-[#050505]'
              }`}
            >
              {activeCall.mutedMic ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveCall((c) => (c ? { ...c, speakerOn: !c.speakerOn } : null))
              }
              aria-label="Toggle speaker"
              className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                activeCall.speakerOn ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-[#050505]'
              }`}
            >
              {activeCall.speakerOn ? (
                <Volume2 className="h-5 w-5" />
              ) : (
                <VolumeX className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={endCall}
              aria-label="End call"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E41E3F] text-white hover:bg-[#C91835] shadow-lg"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* IMAGE ATTACHMENT LIGHTBOX */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close image"
            className="fixed right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full size attachment"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
