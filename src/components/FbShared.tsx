import React from 'react';

export function FreebookLogo({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Freebook"
      className="shrink-0"
    >
      <circle cx="20" cy="20" r="20" fill="#0866FF" />
      <path
        d="M25.6 13.2H22.8C21.4 13.2 21 13.9 21 15.1V17.4H25.3L24.7 21.6H21V32.5H16.6V21.6H13.4V17.4H16.6V14.6C16.6 11.1 18.8 9.2 22.1 9.2C23.6 9.2 25 9.4 25.6 9.5V13.2Z"
        fill="white"
      />
      <circle cx="27.2" cy="27.2" r="2.2" fill="#E7F3FF" />
    </svg>
  );
}

export function VerifiedBadge({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Verified"
      className="inline-block shrink-0"
    >
      <circle cx="8" cy="8" r="7.5" fill="#0866FF" />
      <path
        d="M5 8.2L7 10.2L11.2 5.8"
        stroke="white"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Avatar({
  src,
  name,
  size = 40,
  online = false,
  className = '',
}: {
  src?: string | null;
  name: string;
  size?: number;
  online?: boolean;
  className?: string;
}) {
  const [imgError, setImgError] = React.useState(false);
  const initials = (name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 rounded-full bg-[#E4E6EB] text-[#050505] font-semibold flex items-center justify-center select-none ${className}`}
    >
      <div className="h-full w-full overflow-hidden rounded-full flex items-center justify-center ring-1 ring-black/5">
        {src && !imgError ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span style={{ fontSize: Math.max(11, Math.round(size * 0.36)) }}>{initials}</span>
        )}
      </div>
      {online && (
        <span
          className="absolute bottom-0 right-0 block rounded-full bg-[#31A24C] ring-2 ring-white"
          style={{ width: Math.max(8, Math.round(size * 0.25)), height: Math.max(8, Math.round(size * 0.25)) }}
          aria-label="Active now"
        />
      )}
    </div>
  );
}

export function FbSidebarItem({
  icon: Icon,
  label,
  active = false,
  onClick,
  badge,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  active?: boolean;
  onClick: () => void;
  badge?: string | number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-[15px] font-semibold transition-colors whitespace-nowrap ${
        active ? 'bg-[#E7F3FF] text-[#0866FF]' : 'text-[#050505] hover:bg-[#F2F2F2]'
      }`}
    >
      <span className="flex items-center gap-3 min-w-0">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            active ? 'bg-[#0866FF] text-white' : 'bg-[#E4E6EB] text-[#050505]'
          }`}
        >
          <Icon className="h-[19px] w-[19px]" strokeWidth={2} />
        </span>
        <span className="truncate">{label}</span>
      </span>
      {badge !== undefined && badge !== null && badge !== '' && (
        <span className="text-[13px] font-semibold text-[#65676B] tabular-nums shrink-0">{badge}</span>
      )}
    </button>
  );
}

export function FbHeaderIconButton({
  active = false,
  badge = 0,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  badge?: number;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
        active ? 'bg-[#E7F3FF] text-[#0866FF]' : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
      }`}
    >
      {children}
      {badge > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E41E3F] px-1 text-[11px] font-bold text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );
}

export const REACTIONS = [
  { key: 'like', label: 'Like', emoji: '👍', color: '#0866FF', bg: '#0866FF' },
  { key: 'love', label: 'Love', emoji: '❤️', color: '#F33E58', bg: '#F33E58' },
  { key: 'care', label: 'Care', emoji: '🤗', color: '#F7B125', bg: '#F7B125' },
  { key: 'haha', label: 'Haha', emoji: '😆', color: '#F7B125', bg: '#F7B125' },
  { key: 'wow', label: 'Wow', emoji: '😮', color: '#F7B125', bg: '#F7B125' },
  { key: 'sad', label: 'Sad', emoji: '😢', color: '#F7B125', bg: '#F7B125' },
  { key: 'angry', label: 'Angry', emoji: '😡', color: '#E9710F', bg: '#E9710F' },
] as const;

export function getReactionMeta(key?: string | null) {
  return REACTIONS.find((r) => r.key === key) || REACTIONS[0];
}

export function ReactionBadgeIcon({ type = 'like', size = 18 }: { type?: string; size?: number }) {
  if (type === 'love') {
    return (
      <span
        style={{ width: size, height: size }}
        className="inline-flex items-center justify-center rounded-full bg-[#F33E58] ring-2 ring-white shrink-0"
      >
        <svg viewBox="0 0 16 16" className="h-[62%] w-[62%] fill-white">
          <path d="M8 13.7C7.7 13.7 7.4 13.6 7.2 13.4C4.2 10.9 2.3 8.8 2.3 6.2C2.3 4.3 3.8 2.8 5.6 2.8C6.6 2.8 7.5 3.3 8 4.1C8.5 3.3 9.4 2.8 10.4 2.8C12.2 2.8 13.7 4.3 13.7 6.2C13.7 8.8 11.8 10.9 8.8 13.4C8.6 13.6 8.3 13.7 8 13.7Z" />
        </svg>
      </span>
    );
  }
  if (type === 'like' || !type) {
    return (
      <span
        style={{ width: size, height: size }}
        className="inline-flex items-center justify-center rounded-full bg-[#0866FF] ring-2 ring-white shrink-0"
      >
        <svg viewBox="0 0 16 16" className="h-[60%] w-[60%] fill-white">
          <path d="M4.2 7.2H2.5C2.1 7.2 1.8 7.5 1.8 7.9V12.8C1.8 13.2 2.1 13.5 2.5 13.5H4.2C4.6 13.5 4.9 13.2 4.9 12.8V7.9C4.9 7.5 4.6 7.2 4.2 7.2ZM13.8 8.3C13.9 7.6 13.4 7 12.7 7H9.6L10.1 4.4C10.2 3.9 9.9 3.3 9.4 3.1C9 2.9 8.5 3.1 8.2 3.5L5.8 7.2V13.2H11.8C12.4 13.2 13 12.8 13.1 12.2L13.8 8.3Z" />
        </svg>
      </span>
    );
  }
  const meta = getReactionMeta(type);
  return (
    <span
      style={{ width: size, height: size }}
      className="inline-flex items-center justify-center rounded-full bg-[#FFD95E] ring-2 ring-white text-[11px] leading-none shrink-0"
      title={meta.label}
    >
      {meta.emoji}
    </span>
  );
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Just now';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso.slice(0, 10);
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
