import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  MessageCircle,
  Heart,
  UserPlus,
  Calendar,
  Store,
  DollarSign,
  Flag,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, formatRelativeTime } from './FbShared';

export function getNotificationBadge(type: string) {
  switch (type) {
    case 'comment':
      return { icon: MessageCircle, bg: '#31A24C' };
    case 'reaction':
      return { icon: Heart, bg: '#F33E58' };
    case 'friend_request':
    case 'friend_accept':
      return { icon: UserPlus, bg: '#0866FF' };
    case 'event_invite':
      return { icon: Calendar, bg: '#E41E3F' };
    case 'marketplace_message':
      return { icon: Store, bg: '#1877F2' };
    case 'page_follow':
      return { icon: Flag, bg: '#F5533D' };
    case 'monetization':
      return { icon: DollarSign, bg: '#31A24C' };
    default:
      return { icon: Bell, bg: '#0866FF' };
  }
}

export function NotificationsView({
  onOpenProfile,
  onNavigate,
  onRefreshUser,
}: {
  onOpenProfile: (userId: string) => void;
  onNavigate: (tab: string) => void;
  onRefreshUser: () => void;
}) {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [filterRead, setFilterRead] = useState<'all' | 'unread'>('all');
  const [category, setCategory] = useState<'all' | 'social' | 'events_market' | 'monetization'>('all');
  const [loading, setLoading] = useState(true);

  async function loadNotifications() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/notifications');
      setNotifications(res.notifications || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, []);

  async function handleMarkAllRead() {
    await apiFetch('/api/notifications/read', { method: 'POST' });
    await loadNotifications();
    onRefreshUser();
  }

  async function handleToggleRead(n: any, e: React.MouseEvent) {
    e.stopPropagation();
    await apiFetch(`/api/notifications/${n.id}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ isRead: !n.is_read }),
    });
    await loadNotifications();
    onRefreshUser();
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    await loadNotifications();
    onRefreshUser();
  }

  async function handleOpenNotification(n: any) {
    if (!n.is_read) {
      await apiFetch(`/api/notifications/${n.id}/read`, {
        method: 'PATCH',
        body: JSON.stringify({ isRead: true }),
      }).catch(() => {});
      onRefreshUser();
    }
    if (n.target_type === 'user' && n.target_id) {
      onOpenProfile(n.target_id);
    } else if (n.target_type === 'event') {
      onNavigate('events');
    } else if (n.target_type === 'marketplace') {
      onNavigate('marketplace');
    } else if (n.target_type === 'page') {
      onNavigate('pages');
    } else if (n.target_type === 'monetization') {
      onNavigate('monetization');
    } else {
      onNavigate('feed');
    }
  }

  const filtered = notifications.filter((n) => {
    if (filterRead === 'unread' && n.is_read) return false;
    if (category === 'social' && !['comment', 'reaction', 'friend_request', 'friend_accept', 'page_follow'].includes(n.type)) {
      return false;
    }
    if (category === 'events_market' && !['event_invite', 'marketplace_message'].includes(n.type)) {
      return false;
    }
    if (category === 'monetization' && n.type !== 'monetization') {
      return false;
    }
    return true;
  });

  const newItems = filtered.filter((n) => !n.is_read);
  const earlierItems = filtered.filter((n) => Boolean(n.is_read));

  function renderNotificationRow(n: any) {
    const badge = getNotificationBadge(n.type);
    const BadgeIcon = badge.icon;
    return (
      <div
        key={n.id}
        onClick={() => handleOpenNotification(n)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenNotification(n);
          }
        }}
        className={`group flex items-center justify-between gap-3 rounded-lg p-2.5 text-left cursor-pointer transition-colors ${
          !n.is_read ? 'bg-[#E7F3FF]/55 hover:bg-[#E7F3FF]' : 'hover:bg-[#F2F2F2]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="relative shrink-0">
            <Avatar src={n.actor_avatar} name={n.actor_name || 'Freebook'} size={52} />
            <span
              className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full text-white ring-2 ring-white"
              style={{ backgroundColor: badge.bg }}
            >
              <BadgeIcon className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className={`text-[15px] leading-snug ${!n.is_read ? 'font-medium text-[#050505]' : 'text-[#050505]'}`}>
              {n.title}
            </p>
            <div className="mt-0.5 flex items-center gap-2 text-[13px]">
              <span className={!n.is_read ? 'font-semibold text-[#0866FF]' : 'text-[#65676B]'}>
                {formatRelativeTime(n.created_at)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => handleToggleRead(n, e)}
            title={n.is_read ? 'Mark as unread' : 'Mark as read'}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[#CED0D4] text-[#65676B] hover:text-[#050505] transition-opacity"
          >
            <Check className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={(e) => handleDelete(n.id, e)}
            title="Remove notification"
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[#CED0D4] text-[#65676B] hover:text-[#D92D20] transition-opacity"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          {!n.is_read && <span className="h-2.5 w-2.5 rounded-full bg-[#0866FF] ml-1" />}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-56px)] bg-[#F0F2F5]">
      {/* Left Sidebar */}
      <aside className="w-full lg:w-[300px] xl:w-[340px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)]">
        <h1 className="text-[24px] font-bold text-[#050505] mb-3">Notifications</h1>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
          {[
            { id: 'all', label: 'All notifications', icon: Bell },
            { id: 'social', label: 'Comments & Reactions', icon: Heart },
            { id: 'events_market', label: 'Events & Marketplace', icon: Calendar },
            { id: 'monetization', label: 'Monetization & Payouts', icon: DollarSign },
          ].map((item) => (
            <div key={item.id} className="shrink-0 lg:w-full">
              <FbSidebarItem
                icon={item.icon}
                label={item.label}
                active={category === item.id}
                onClick={() => setCategory(item.id as any)}
              />
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Notifications Card */}
      <div className="flex-1 p-3 sm:p-6 pb-20">
        <div className="mx-auto max-w-[720px] fb-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {(['all', 'unread'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterRead(tab)}
                  className={`rounded-full px-4 py-1.5 text-[14px] font-semibold capitalize transition-colors ${
                    filterRead === tab
                      ? 'bg-[#E7F3FF] text-[#0866FF]'
                      : 'bg-[#F0F2F5] text-[#050505] hover:bg-[#E4E6EB]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] font-semibold text-[#0866FF] hover:bg-[#E7F3FF]"
            >
              <CheckCheck className="h-4 w-4" />
              <span>Mark all as read</span>
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-16 rounded-lg bg-[#F0F2F5] animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Bell className="h-10 w-10 mx-auto text-[#65676B]" />
              <div className="text-[17px] font-bold text-[#050505]">You are all caught up</div>
              <p className="text-[14px] text-[#65676B]">
                {filterRead === 'unread' ? 'No unread notifications right now.' : 'No notifications match this filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {newItems.length > 0 && (
                <div className="space-y-1">
                  <h2 className="px-2 text-[16px] font-bold text-[#050505]">New</h2>
                  {newItems.map(renderNotificationRow)}
                </div>
              )}
              {earlierItems.length > 0 && (
                <div className="space-y-1">
                  <h2 className="px-2 text-[16px] font-bold text-[#050505]">Earlier</h2>
                  {earlierItems.map(renderNotificationRow)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
