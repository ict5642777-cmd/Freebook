export type AdminTabId =
  | 'overview'
  | 'users'
  | 'moderation'
  | 'reports'
  | 'monetization'
  | 'finance'
  | 'analytics'
  | 'settings'
  | 'audit';

export function normalizeAdminPrefix(raw?: string): string {
  const cleaned = String(raw || '/control').trim();
  if (!cleaned || cleaned === '/') return '/control';
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withSlash.replace(/\/+$/, '') || '/control';
}

export const DEFAULT_ADMIN_PREFIX = normalizeAdminPrefix(
  (import.meta as any)?.env?.VITE_ADMIN_ROUTE || '/control'
);

export type ParsedRoute =
  | {
      area: 'admin';
      adminTab: AdminTabId | 'login' | 'not_found';
    }
  | {
      area: 'user';
      kind: 'home' | 'login' | 'signup' | 'app' | 'not_found';
      tab?: string;
      profileId?: string;
      peerId?: string;
    };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseAppRoute(
  pathname: string,
  adminPrefix: string = DEFAULT_ADMIN_PREFIX
): ParsedRoute {
  const normalizedPrefix = normalizeAdminPrefix(adminPrefix).toLowerCase();
  const collapsed = (pathname || '/').replace(/\/+/g, '/');
  const clean = collapsed.replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  // Admin Portal Area (/control and /control/*)
  if (lower === normalizedPrefix || lower.startsWith(`${normalizedPrefix}/`)) {
    if (lower === normalizedPrefix) {
      return { area: 'admin', adminTab: 'login' };
    }
    const sub = lower.slice(normalizedPrefix.length);
    if (sub === '/login') {
      return { area: 'admin', adminTab: 'login' };
    }
    const adminMap: Record<string, AdminTabId> = {
      '/dashboard': 'overview',
      '/users': 'users',
      '/posts': 'moderation',
      '/reports': 'reports',
      '/monetization': 'monetization',
      '/payments': 'finance',
      '/analytics': 'analytics',
      '/settings': 'settings',
      '/audit': 'audit',
    };
    const matched = adminMap[sub];
    if (matched) {
      return { area: 'admin', adminTab: matched };
    }
    return { area: 'admin', adminTab: 'not_found' };
  }

  // Public User Area
  if (lower === '/' || lower === '/index.html' || lower === '/home') {
    return { area: 'user', kind: 'home' };
  }
  if (lower === '/login' || lower === '/signin') {
    return { area: 'user', kind: 'login' };
  }
  if (lower === '/signup' || lower === '/register') {
    return { area: 'user', kind: 'signup' };
  }

  if (lower === '/profile') {
    return {
      area: 'user',
      kind: 'app',
      tab: 'profile',
    };
  }

  if (lower.startsWith('/profile/')) {
    const seg = clean.slice('/profile/'.length);
    if (seg && !seg.includes('/')) {
      return {
        area: 'user',
        kind: 'app',
        tab: 'profile',
        profileId: safeDecode(seg),
      };
    }
    return { area: 'user', kind: 'not_found' };
  }

  if (lower === '/messages' || lower.startsWith('/messages/')) {
    const seg = lower === '/messages' ? '' : clean.slice('/messages/'.length);
    if (!seg || !seg.includes('/')) {
      return {
        area: 'user',
        kind: 'app',
        tab: 'messenger',
        peerId: seg ? safeDecode(seg) : undefined,
      };
    }
    return { area: 'user', kind: 'not_found' };
  }

  const userRouteMap: Record<string, string> = {
    '/feed': 'feed',
    '/friends': 'friends',
    '/watch': 'watch',
    '/groups': 'groups',
    '/market': 'marketplace',
    '/marketplace': 'marketplace',
    '/notifications': 'notifications',
    '/saved': 'saved',
    '/settings': 'settings',
    '/pages': 'pages',
    '/events': 'events',
    '/memories': 'memories',
    '/activity': 'activity',
    '/search': 'search',
    '/pro': 'pro',
    '/studio': 'studio',
    '/content-performance': 'content_perf',
    '/audience': 'audience',
    '/monetization': 'monetization',
    '/earnings': 'earnings',
    '/subscriptions': 'subscriptions',
    '/gifts': 'gifts',
    '/ads': 'ads',
    '/business': 'business',
    '/support': 'support',
  };

  const tab = userRouteMap[lower];
  if (tab) {
    return { area: 'user', kind: 'app', tab };
  }

  return { area: 'user', kind: 'not_found' };
}

export function getUserTabPath(tab: string, param?: string): string {
  switch (tab) {
    case 'home':
      return '/';
    case 'feed':
      return '/feed';
    case 'login':
      return '/login';
    case 'signup':
      return '/signup';
    case 'profile':
      return param ? `/profile/${encodeURIComponent(param)}` : '/feed';
    case 'friends':
      return '/friends';
    case 'watch':
      return '/watch';
    case 'groups':
      return '/groups';
    case 'marketplace':
    case 'market':
      return '/market';
    case 'messenger':
    case 'messages':
      return param ? `/messages/${encodeURIComponent(param)}` : '/messages';
    case 'notifications':
      return '/notifications';
    case 'saved':
      return '/saved';
    case 'settings':
      return '/settings';
    case 'pages':
      return '/pages';
    case 'events':
      return '/events';
    case 'memories':
      return '/memories';
    case 'activity':
      return '/activity';
    case 'search':
      return '/search';
    case 'pro':
      return '/pro';
    case 'studio':
      return '/studio';
    case 'content_perf':
      return '/content-performance';
    case 'audience':
      return '/audience';
    case 'monetization':
      return '/monetization';
    case 'earnings':
      return '/earnings';
    case 'subscriptions':
      return '/subscriptions';
    case 'gifts':
      return '/gifts';
    case 'ads':
      return '/ads';
    case 'business':
      return '/business';
    case 'support':
      return '/support';
    default:
      return '/';
  }
}

export function getAdminTabPath(
  tab: AdminTabId | 'login',
  adminPrefix: string = DEFAULT_ADMIN_PREFIX
): string {
  switch (tab) {
    case 'login':
      return adminPrefix;
    case 'overview':
      return `${adminPrefix}/dashboard`;
    case 'users':
      return `${adminPrefix}/users`;
    case 'moderation':
      return `${adminPrefix}/posts`;
    case 'reports':
      return `${adminPrefix}/reports`;
    case 'monetization':
      return `${adminPrefix}/monetization`;
    case 'finance':
      return `${adminPrefix}/payments`;
    case 'analytics':
      return `${adminPrefix}/analytics`;
    case 'settings':
      return `${adminPrefix}/settings`;
    case 'audit':
      return `${adminPrefix}/audit`;
  }
}
