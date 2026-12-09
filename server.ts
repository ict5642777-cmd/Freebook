import express from 'express';
import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';
import { db, initDatabase } from './src/server/db.ts';
import {
  ADMIN_STAFF_ROLES,
  AuthedRequest,
  clearSessionCookie,
  hashPassword,
  optionalAuth,
  rateLimit,
  recordAuditLog,
  requireAdminAuth,
  requireAuth,
  requireRoles,
  sanitizeSafeUrl,
  setSessionCookie,
  signSessionToken,
  signWebhookPayload,
  verifyPassword,
  verifyWebhookSignature,
} from './src/server/security.ts';
import {
  confirmPayoutDisbursement,
  ensureCreatorEarningsRow,
  evaluateCreatorEligibility,
  getPaymentProviders,
  isProviderAvailableInCountry,
  recordBalancedRevenue,
} from './src/server/finance.ts';

dotenv.config();
initDatabase();

function normalizeRoutePrefix(raw?: string): string {
  const cleaned = String(raw || '/control').trim();
  if (!cleaned || cleaned === '/') return '/control';
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withSlash.replace(/\/+$/, '') || '/control';
}

const ADMIN_ROUTE_PREFIX = normalizeRoutePrefix(process.env.ADMIN_ROUTE_PREFIX || process.env.VITE_ADMIN_ROUTE);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env.PORT) || 3000;

function getSettingValue<T>(key: string, fallback: T): T {
  const row = db.prepare(`SELECT value_json FROM platform_settings WHERE key = ?`).get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

// ============================================================================
// 1. AUTHENTICATION & FIRST-RUN SUPER ADMIN BOOTSTRAP
// ============================================================================

app.get('/api/auth/bootstrap-status', (_req, res) => {
  const demoUsers = db.prepare(`
    SELECT id, email, username, full_name, role, country, language, is_verified, avatar_url
    FROM users
    WHERE role IN ('user', 'creator', 'advertiser') AND account_status = 'active'
    ORDER BY created_at ASC
    LIMIT 6
  `).all();
  const siteName = getSettingValue('site_name', 'Freebook');
  const maintenanceMode = getSettingValue('maintenance_mode', false);
  const registrationEnabled = getSettingValue('registration_enabled', true);
  res.json({
    siteName,
    maintenanceMode,
    registrationEnabled,
    demoUsers,
    paymentMode: process.env.STRIPE_SECRET_KEY ? 'live' : 'test_sandbox',
  });
});

app.post('/api/auth/login', rateLimit('auth_login', 20, 60_000), (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const user = db.prepare(`SELECT * FROM users WHERE email = ?`).get(cleanEmail) as any;
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (user.account_status === 'banned' || user.account_status === 'suspended') {
    return res.status(403).json({ error: `Account is ${user.account_status}. Contact Support.` });
  }
  const token = signSessionToken(user.id, user.role, 'user');
  setSessionCookie(res, req, 'user', token);
  const { password_hash: _ph, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

app.post('/api/auth/register', rateLimit('auth_register', 10, 60_000), (req, res) => {
  const regEnabled = getSettingValue('registration_enabled', true);
  if (!regEnabled) {
    return res.status(403).json({ error: 'New user registrations are temporarily disabled by Platform Admin.' });
  }
  const { email, fullName, username, password, country, language } = req.body || {};
  if (!email || !fullName || !password || String(password).length < 8) {
    return res.status(400).json({ error: 'Full name, valid email, and password (min 8 chars) are required.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanUsername = String(username || cleanEmail.split('@')[0]).replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || `user_${Date.now()}`;
  const exists = db.prepare(`SELECT id FROM users WHERE email = ? OR username = ?`).get(cleanEmail, cleanUsername);
  if (exists) {
    return res.status(409).json({ error: 'Email or username is already in use.' });
  }
  const uid = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const passwordHash = hashPassword(String(password));
  db.prepare(`
    INSERT INTO users (id, email, username, full_name, password_hash, role, country, language)
    VALUES (?, ?, ?, ?, ?, 'user', ?, ?)
  `).run(uid, cleanEmail, cleanUsername, String(fullName).trim(), passwordHash, String(country || 'US').toUpperCase(), language === 'bn' ? 'bn' : 'en');

  const token = signSessionToken(uid, 'user', 'user');
  setSessionCookie(res, req, 'user', token);
  const user = db.prepare(`SELECT id, email, username, full_name, role, account_status, is_verified, country, language, star_balance, avatar_url, followers_count, following_count, profile_visits, created_at FROM users WHERE id = ?`).get(uid);
  res.status(201).json({ token, user });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res, req, 'user');
  res.json({ ok: true });
});

// Separate Admin Authentication Endpoints
app.get('/api/admin/auth/bootstrap', (_req, res) => {
  const superAdmin = db.prepare(`SELECT id FROM users WHERE role = 'super_admin' LIMIT 1`).get();
  const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const siteName = getSettingValue('site_name', 'Freebook');
  res.json({
    superAdminExists: Boolean(superAdmin),
    envPasscodeConfigured,
    siteName,
    adminRoutePrefix: ADMIN_ROUTE_PREFIX,
  });
});

app.post('/api/admin/auth/claim-super-admin', rateLimit('auth_claim', 10, 60_000), (req, res) => {
  const { email, fullName, password, passcode } = req.body || {};
  const existingSuper = db.prepare(`SELECT id FROM users WHERE role = 'super_admin' LIMIT 1`).get();
  if (existingSuper) {
    return res.status(409).json({ error: 'Super Admin has already been claimed. Please sign in.' });
  }
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode && passcode !== envPasscode) {
    return res.status(403).json({ error: 'Configured ADMIN_PASSCODE does not match.' });
  }
  if (!email || !password || String(password).length < 8) {
    return res.status(400).json({ error: 'Valid email and password (min 8 chars) are required.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(cleanEmail);
  if (existingEmail) {
    return res.status(409).json({ error: 'This email is already registered.' });
  }

  const uid = `usr_super_${crypto.randomBytes(6).toString('hex')}`;
  const username = `superadmin_${crypto.randomBytes(3).toString('hex')}`;
  const passwordHash = hashPassword(String(password));

  db.prepare(`
    INSERT INTO users (id, email, username, full_name, password_hash, role, account_status, is_verified, mfa_enabled, country, language)
    VALUES (?, ?, ?, ?, ?, 'super_admin', 'active', 1, 1, 'US', 'en')
  `).run(uid, cleanEmail, username, String(fullName || 'Platform Owner').trim(), passwordHash);

  recordAuditLog(uid, 'super_admin', 'SUPER_ADMIN_CLAIMED', 'user', uid, { email: cleanEmail });

  const token = signSessionToken(uid, 'super_admin', 'admin');
  setSessionCookie(res, req, 'admin', token);
  const user = db.prepare(`SELECT id, email, username, full_name, role, account_status, is_verified, country, language, avatar_url FROM users WHERE id = ?`).get(uid);
  res.status(201).json({ token, user });
});

app.post('/api/admin/auth/login', rateLimit('admin_login', 15, 60_000), (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Administrator email and password are required.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const user = db.prepare(`SELECT * FROM users WHERE email = ?`).get(cleanEmail) as any;
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }
  if (!ADMIN_STAFF_ROLES.includes(user.role)) {
    recordAuditLog(user.id, user.role, 'ADMIN_LOGIN_DENIED', 'auth', user.id, { email: cleanEmail, reason: 'non_admin_role' });
    return res.status(403).json({ error: 'Access denied: Administrator privileges are required.' });
  }
  if (user.account_status !== 'active') {
    return res.status(403).json({ error: `Administrator account is ${user.account_status}.` });
  }
  const token = signSessionToken(user.id, user.role, 'admin');
  setSessionCookie(res, req, 'admin', token);
  recordAuditLog(user.id, user.role, 'ADMIN_LOGIN_SUCCESS', 'auth', user.id, { email: cleanEmail });
  const { password_hash: _ph, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

app.get('/api/admin/auth/me', requireAdminAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.currentUser });
});

app.post('/api/admin/auth/logout', (req, res) => {
  clearSessionCookie(res, req, 'admin');
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const user = db.prepare(`
    SELECT id, email, username, full_name, role, account_status, is_verified, mfa_enabled, country, language, avatar_url, cover_url, bio, work, city, birthday, star_balance, policy_violations, original_content_score, followers_count, following_count, profile_visits, created_at
    FROM users WHERE id = ?
  `).get(uid);
  const prof = db.prepare(`SELECT * FROM professional_profiles WHERE user_id = ?`).get(uid);
  const earnings = db.prepare(`SELECT * FROM creator_earnings WHERE user_id = ?`).get(uid);
  const adAccount = db.prepare(`SELECT * FROM ad_accounts WHERE owner_user_id = ?`).get(uid);
  const unreadNotifications = (db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0`).get(uid) as any)?.c || 0;
  const unreadMessages = (db.prepare(`SELECT COUNT(*) as c FROM messages WHERE recipient_id = ? AND is_read = 0`).get(uid) as any)?.c || 0;
  res.json({ user, professionalProfile: prof || null, earnings: earnings || null, adAccount: adAccount || null, unreadNotifications, unreadMessages });
});

app.post('/api/auth/language', requireAuth, (req: AuthedRequest, res) => {
  const lang = req.body?.language === 'bn' ? 'bn' : 'en';
  db.prepare(`UPDATE users SET language = ?, updated_at = datetime('now') WHERE id = ?`).run(lang, req.currentUser!.id);
  res.json({ language: lang });
});

// ============================================================================
// 2. SOCIAL FEED, POSTS, CREATOR STUDIO, COMMENTS, MESSAGES
// ============================================================================

function enrichPostsForViewer(rawPosts: any[], viewerId: string | null, viewerRole: string) {
  const savedIds = new Set(
    viewerId ? (db.prepare(`SELECT post_id FROM saved_posts WHERE user_id = ?`).all(viewerId) as any[]).map((r) => r.post_id) : []
  );

  return rawPosts.map((post) => {
    let unlocked = true;
    if (post.is_subscriber_only) {
      unlocked = false;
      if (viewerId && (viewerId === post.author_id || ['super_admin', 'admin', 'content_moderator'].includes(viewerRole))) {
        unlocked = true;
      } else if (viewerId) {
        const sub = db.prepare(`SELECT id FROM subscriptions WHERE subscriber_id = ? AND creator_id = ? AND status = 'active'`).get(viewerId, post.author_id);
        unlocked = Boolean(sub);
      }
    }
    const comments = db.prepare(`
      SELECT c.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar
      FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.post_id = ? AND c.status = 'visible'
      ORDER BY c.created_at ASC
      LIMIT 15
    `).all(post.id);

    const viewerReactionRow = viewerId
      ? (db.prepare(`SELECT reaction_type FROM reactions WHERE post_id = ? AND user_id = ?`).get(post.id, viewerId) as { reaction_type: string } | undefined)
      : undefined;
    const reactionBreakdown = db.prepare(`SELECT reaction_type, COUNT(*) as cnt FROM reactions WHERE post_id = ? GROUP BY reaction_type`).all(post.id) as any[];

    let parsedGallery: string[] = [];
    if (post.media_urls_json) {
      try { parsedGallery = JSON.parse(post.media_urls_json); } catch { parsedGallery = []; }
    }

    return {
      ...post,
      content: unlocked ? post.content : 'Exclusive Subscriber Content — Subscribe to this creator to unlock full post and attachments.',
      media_url: unlocked ? post.media_url : null,
      media_urls: unlocked ? parsedGallery : [],
      is_unlocked: unlocked,
      viewer_liked: Boolean(viewerReactionRow),
      viewer_reaction: viewerReactionRow?.reaction_type || null,
      reaction_breakdown: reactionBreakdown,
      is_saved: savedIds.has(post.id),
      comments,
    };
  });
}

app.get('/api/feed', optionalAuth, (req: AuthedRequest, res) => {
  const viewerId = req.currentUser?.id || null;
  const viewerRole = req.currentUser?.role || 'guest';

  const hiddenIds = viewerId
    ? (db.prepare(`SELECT post_id FROM hidden_posts WHERE user_id = ?`).all(viewerId) as any[]).map((r) => r.post_id)
    : [];

  const allPublished = db.prepare(`
    SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
           pp.is_active as author_pro_active, pp.subscription_price_usd, pp.subscription_enabled, pp.gifts_enabled,
           pg.name as page_name, g.name as group_name
    FROM posts p
    JOIN users u ON u.id = p.author_id
    LEFT JOIN professional_profiles pp ON pp.user_id = u.id
    LEFT JOIN pages pg ON pg.id = p.page_id
    LEFT JOIN groups g ON g.id = p.group_id
    WHERE p.status = 'published'
    ORDER BY p.created_at DESC
    LIMIT 60
  `).all() as any[];

  const stories = allPublished.filter((p) => p.media_type === 'story');
  const feedPosts = allPublished.filter((p) => p.media_type !== 'story' && !hiddenIds.includes(p.id));
  const enrichedPosts = enrichPostsForViewer(feedPosts, viewerId, viewerRole);

  // Only serve paid ads if campaign is Approved/Active AND advertiser has verified billing & remaining budget
  const activeAds = db.prepare(`
    SELECT c.id as campaign_id, c.campaign_name, c.objective, c.budget_amount, c.spent_amount,
           cr.media_type, cr.media_url, cr.primary_text, cr.headline, cr.destination_url, cr.call_to_action,
           u.full_name as advertiser_name, u.is_verified as advertiser_verified,
           aa.prepaid_balance
    FROM ad_campaigns c
    JOIN ad_accounts aa ON aa.id = c.ad_account_id
    JOIN users u ON u.id = c.advertiser_user_id
    JOIN ad_creatives cr ON cr.campaign_id = c.id
    WHERE c.status = 'Active'
      AND aa.billing_verified = 1
      AND aa.prepaid_balance >= 0.50
      AND c.spent_amount < c.budget_amount
    ORDER BY c.created_at DESC
    LIMIT 3
  `).all();

  res.json({ posts: enrichedPosts, stories, sponsoredAds: activeAds });
});

app.get('/api/studio/content', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const posts = db.prepare(`
    SELECT p.*, pg.name as page_name
    FROM posts p
    LEFT JOIN pages pg ON pg.id = p.page_id
    WHERE p.author_id = ? AND p.status != 'removed'
    ORDER BY p.created_at DESC
  `).all(uid);

  const comments = db.prepare(`
    SELECT c.*, u.full_name as commenter_name, p.content as post_excerpt
    FROM comments c
    JOIN posts p ON p.id = c.post_id
    JOIN users u ON u.id = c.user_id
    WHERE p.author_id = ?
    ORDER BY c.created_at DESC
    LIMIT 40
  `).all(uid);

  const messages = db.prepare(`
    SELECT m.*, su.full_name as sender_name, ru.full_name as recipient_name
    FROM messages m
    JOIN users su ON su.id = m.sender_id
    JOIN users ru ON ru.id = m.recipient_id
    WHERE m.recipient_id = ? OR m.sender_id = ?
    ORDER BY m.created_at DESC
    LIMIT 40
  `).all(uid, uid);

  const pages = db.prepare(`SELECT * FROM pages WHERE owner_user_id = ?`).all(uid);

  res.json({ posts, comments, messages, pages });
});

app.post('/api/posts', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { content, mediaType, mediaUrl, mediaUrls, audience, feeling, location, status, scheduledFor, isSubscriberOnly, pageId, groupId } = req.body || {};
  if (!content || !String(content).trim()) {
    return res.status(400).json({ error: 'Post content is required.' });
  }
  const safeUrl = mediaUrl ? sanitizeSafeUrl(String(mediaUrl)) : null;
  if (mediaUrl && !safeUrl) {
    return res.status(400).json({ error: 'Invalid media URL scheme. Only http/https allowed.' });
  }
  const safeGallery: string[] = Array.isArray(mediaUrls)
    ? mediaUrls.map((u) => sanitizeSafeUrl(String(u))).filter((u): u is string => Boolean(u))
    : [];
  const allowedMedia = ['text', 'image', 'video', 'reel', 'story'].includes(mediaType) ? mediaType : 'text';
  const allowedStatus = ['draft', 'scheduled', 'published'].includes(status) ? status : 'published';
  const allowedAudience = ['public', 'friends', 'only_me'].includes(audience) ? audience : 'public';

  if (pageId) {
    const ownedPage = db.prepare(`SELECT id FROM pages WHERE id = ? AND owner_user_id = ?`).get(pageId, uid);
    if (!ownedPage) return res.status(403).json({ error: 'You do not own the selected page.' });
  }

  if (groupId) {
    const grp = db.prepare(`SELECT id, owner_user_id FROM groups WHERE id = ?`).get(groupId) as any;
    if (!grp) return res.status(404).json({ error: 'Group not found.' });
    const member = db.prepare(`SELECT id FROM group_members WHERE group_id = ? AND user_id = ?`).get(groupId, uid);
    if (!member && grp.owner_user_id !== uid) {
      return res.status(403).json({ error: 'Join this group before posting.' });
    }
  }

  const postId = `post_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO posts (id, author_id, page_id, group_id, content, media_type, media_url, media_urls_json, audience, feeling, location, status, scheduled_for, is_subscriber_only)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    postId,
    uid,
    pageId || null,
    groupId || null,
    String(content).trim().slice(0, 5000),
    allowedMedia,
    safeUrl || (safeGallery[0] || null),
    safeGallery.length ? JSON.stringify(safeGallery) : null,
    allowedAudience,
    feeling ? String(feeling).trim().slice(0, 80) : null,
    location ? String(location).trim().slice(0, 120) : null,
    allowedStatus,
    allowedStatus === 'scheduled' ? (scheduledFor || new Date(Date.now() + 86400000).toISOString()) : null,
    isSubscriberOnly ? 1 : 0
  );

  const created = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(postId);
  res.status(201).json({ post: created });
});

app.patch('/api/posts/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const post = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.author_id !== uid && !['super_admin', 'admin'].includes(req.currentUser!.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const nextContent = req.body.content !== undefined ? String(req.body.content).trim() : post.content;
  const nextStatus = ['draft', 'scheduled', 'published'].includes(req.body.status) ? req.body.status : post.status;
  const nextScheduled = req.body.scheduledFor !== undefined ? req.body.scheduledFor : post.scheduled_for;
  const nextSubOnly = req.body.isSubscriberOnly !== undefined ? (req.body.isSubscriberOnly ? 1 : 0) : post.is_subscriber_only;
  const nextAudience = ['public', 'friends', 'only_me'].includes(req.body.audience) ? req.body.audience : post.audience;

  db.prepare(`
    UPDATE posts SET content = ?, status = ?, scheduled_for = ?, is_subscriber_only = ?, audience = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextContent, nextStatus, nextScheduled, nextSubOnly, nextAudience, post.id);

  res.json({ post: db.prepare(`SELECT * FROM posts WHERE id = ?`).get(post.id) });
});

app.delete('/api/posts/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const post = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.author_id !== uid && !['super_admin', 'admin'].includes(req.currentUser!.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  db.prepare(`UPDATE posts SET status = 'removed', updated_at = datetime('now') WHERE id = ?`).run(post.id);
  res.json({ deleted: true });
});

app.post('/api/posts/:id/react', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const post = db.prepare(`SELECT id, author_id FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const requestedType = ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry', 'celebrate', 'insightful'].includes(req.body?.reactionType)
    ? req.body.reactionType
    : 'like';

  const existing = db.prepare(`SELECT id, reaction_type FROM reactions WHERE post_id = ? AND user_id = ?`).get(post.id, uid) as any;
  if (existing) {
    if (!req.body?.reactionType || existing.reaction_type === requestedType) {
      db.prepare(`DELETE FROM reactions WHERE id = ?`).run(existing.id);
      db.prepare(`UPDATE posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?`).run(post.id);
      return res.json({ liked: false, reactionType: null });
    }
    db.prepare(`UPDATE reactions SET reaction_type = ? WHERE id = ?`).run(requestedType, existing.id);
    return res.json({ liked: true, reactionType: requestedType });
  }
  db.prepare(`INSERT INTO reactions (id, post_id, user_id, reaction_type) VALUES (?, ?, ?, ?)`).run(
    crypto.randomUUID(),
    post.id,
    uid,
    requestedType
  );
  db.prepare(`UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?`).run(post.id);

  if (post.author_id !== uid) {
    const actor = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(uid) as any;
    db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id) VALUES (?, ?, ?, 'reaction', ?, 'post', ?)`).run(
      crypto.randomUUID(),
      post.author_id,
      uid,
      `${actor?.full_name || 'Someone'} reacted (${requestedType}) to your post.`,
      post.id
    );
  }
  res.json({ liked: true, reactionType: requestedType });
});

app.post('/api/posts/:id/share', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const post = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  db.prepare(`UPDATE posts SET shares_count = shares_count + 1 WHERE id = ?`).run(post.id);

  if (req.body?.repostToFeed) {
    const author = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(post.author_id) as any;
    const newId = `post_${crypto.randomBytes(6).toString('hex')}`;
    const caption = req.body.caption ? `${String(req.body.caption).trim()}\n\nShared from ${author?.full_name || 'Creator'}:\n${post.content}` : `Shared from ${author?.full_name || 'Creator'}:\n${post.content}`;
    db.prepare(`
      INSERT INTO posts (id, author_id, content, media_type, media_url, status, audience)
      VALUES (?, ?, ?, ?, ?, 'published', 'public')
    `).run(newId, uid, caption.slice(0, 5000), post.media_type === 'story' ? 'image' : post.media_type, post.media_url);
  }
  res.json({ shared: true, shares_count: post.shares_count + 1 });
});

app.post('/api/posts/:id/save', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const existing = db.prepare(`SELECT id FROM saved_posts WHERE user_id = ? AND post_id = ?`).get(uid, req.params.id) as any;
  if (existing) {
    db.prepare(`DELETE FROM saved_posts WHERE id = ?`).run(existing.id);
    return res.json({ saved: false });
  }
  db.prepare(`INSERT INTO saved_posts (id, user_id, post_id) VALUES (?, ?, ?)`).run(crypto.randomUUID(), uid, req.params.id);
  res.json({ saved: true });
});

app.post('/api/posts/:id/hide', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  db.prepare(`INSERT OR IGNORE INTO hidden_posts (id, user_id, post_id) VALUES (?, ?, ?)`).run(crypto.randomUUID(), uid, req.params.id);
  res.json({ hidden: true });
});

app.post('/api/posts/:id/comment', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Comment text is required.' });
  const post = db.prepare(`SELECT id, author_id FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const cid = crypto.randomUUID();
  db.prepare(`INSERT INTO comments (id, post_id, user_id, body) VALUES (?, ?, ?, ?)`).run(cid, post.id, uid, body.slice(0, 2000));
  db.prepare(`UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?`).run(post.id);
  if (post.author_id !== uid) {
    const actor = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(uid) as any;
    db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id) VALUES (?, ?, ?, 'comment', ?, 'post', ?)`).run(
      crypto.randomUUID(), post.author_id, uid, `${actor?.full_name || 'Someone'} commented on your post.`, post.id
    );
  }
  const comment = db.prepare(`
    SELECT c.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar
    FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
  `).get(cid);
  res.status(201).json({ comment });
});

app.post('/api/posts/:id/view', optionalAuth, (req: AuthedRequest, res) => {
  const post = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const watchSeconds = Math.min(600, Math.max(3, Number(req.body?.watchSeconds || 12)));
  const today = new Date().toISOString().slice(0, 10);

  db.prepare(`
    UPDATE posts
    SET views_count = views_count + 1,
        impressions_count = impressions_count + 1,
        reach_count = reach_count + 1,
        watch_time_seconds = watch_time_seconds + ?
    WHERE id = ?
  `).run(watchSeconds, post.id);

  db.prepare(`
    INSERT INTO content_analytics (id, post_id, user_id, metric_date, impressions, reach, views, watch_time_seconds, engagement, revenue_usd)
    VALUES (?, ?, ?, ?, 1, 1, 1, ?, 0, 0)
    ON CONFLICT(post_id, metric_date) DO UPDATE SET
      impressions = impressions + 1,
      reach = reach + 1,
      views = views + 1,
      watch_time_seconds = watch_time_seconds + excluded.watch_time_seconds
  `).run(crypto.randomUUID(), post.id, post.author_id, today, watchSeconds);

  res.json({ recorded: true });
});

app.get('/api/messages', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const rows = db.prepare(`
    SELECT m.*, su.full_name as sender_name, su.username as sender_username, su.avatar_url as sender_avatar,
           ru.full_name as recipient_name, ru.avatar_url as recipient_avatar
    FROM messages m
    JOIN users su ON su.id = m.sender_id
    JOIN users ru ON ru.id = m.recipient_id
    WHERE m.sender_id = ? OR m.recipient_id = ?
    ORDER BY m.created_at ASC
    LIMIT 200
  `).all(uid, uid);
  res.json({ messages: rows });
});

app.get('/api/messenger/threads', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const peers = db.prepare(`
    SELECT id, full_name, username, avatar_url, is_verified, country, bio, work, city, account_status
    FROM users
    WHERE id != ? AND account_status = 'active'
    ORDER BY followers_count DESC
  `).all(uid) as any[];

  const messages = db.prepare(`
    SELECT m.*, su.full_name as sender_name, ru.full_name as recipient_name
    FROM messages m
    JOIN users su ON su.id = m.sender_id
    JOIN users ru ON ru.id = m.recipient_id
    WHERE m.sender_id = ? OR m.recipient_id = ?
    ORDER BY m.created_at ASC
  `).all(uid, uid) as any[];

  res.json({ peers, messages });
});

app.post('/api/messages', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { recipientId, body, pageId, attachmentUrl } = req.body || {};
  if (!recipientId || ((!body || !String(body).trim()) && !attachmentUrl)) {
    return res.status(400).json({ error: 'Recipient and message content are required.' });
  }
  const rec = db.prepare(`SELECT id FROM users WHERE id = ?`).get(recipientId);
  if (!rec) return res.status(404).json({ error: 'Recipient not found.' });

  const safeAttachment = attachmentUrl ? sanitizeSafeUrl(String(attachmentUrl)) : null;
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO messages (id, sender_id, recipient_id, page_id, body, attachment_url) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id,
    uid,
    recipientId,
    pageId || null,
    String(body || 'Sent an attachment').trim().slice(0, 2000),
    safeAttachment
  );
  res.status(201).json({ id, message: db.prepare(`SELECT * FROM messages WHERE id = ?`).get(id) });
});

app.post('/api/messenger/read/:peerId', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  db.prepare(`UPDATE messages SET is_read = 1 WHERE sender_id = ? AND recipient_id = ? AND is_read = 0`).run(req.params.peerId, uid);
  res.json({ ok: true });
});

app.patch('/api/messages/:id/react', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const msg = db.prepare(`SELECT * FROM messages WHERE id = ? AND (sender_id = ? OR recipient_id = ?)`).get(req.params.id, uid, uid) as any;
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  const reaction = req.body?.reaction ? String(req.body.reaction).slice(0, 8) : null;
  db.prepare(`UPDATE messages SET reaction = ? WHERE id = ?`).run(reaction, msg.id);
  res.json({ id: msg.id, reaction });
});

// ============================================================================
// 2B. SOCIAL PROFILE, FRIENDS, NOTIFICATIONS, SEARCH, SAVED, EVENTS, GROUPS
// ============================================================================

app.get('/api/profile/:id', optionalAuth, (req: AuthedRequest, res) => {
  const targetParam = req.params.id;
  const viewerId = req.currentUser?.id || null;
  const user = db.prepare(`
    SELECT id, username, full_name, role, is_verified, country, language, avatar_url, cover_url, bio, work, city, birthday, followers_count, following_count, profile_visits, created_at
    FROM users WHERE id = ? OR lower(username) = lower(?)
  `).get(targetParam, targetParam) as any;
  if (!user) return res.status(404).json({ error: 'Profile not found.' });
  const targetId = user.id;

  const prof = db.prepare(`SELECT * FROM professional_profiles WHERE user_id = ?`).get(targetId);
  const viewerRole = req.currentUser?.role || 'guest';
  const rawPosts = db.prepare(`
    SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
           pp.subscription_price_usd
    FROM posts p
    JOIN users u ON u.id = p.author_id
    LEFT JOIN professional_profiles pp ON pp.user_id = u.id
    WHERE p.author_id = ? AND p.status = 'published' AND p.media_type != 'story'
    ORDER BY p.created_at DESC
    LIMIT 30
  `).all(targetId) as any[];
  const posts = enrichPostsForViewer(rawPosts, viewerId, viewerRole);

  const friends = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.avatar_url, u.is_verified, u.city
    FROM friendships f
    JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
    WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status = 'accepted'
  `).all(targetId, targetId, targetId);

  let friendshipStatus: string = 'none';
  let friendshipId: string | null = null;
  if (viewerId && viewerId !== targetId) {
    const fRow = db.prepare(`
      SELECT * FROM friendships
      WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
    `).get(viewerId, targetId, targetId, viewerId) as any;
    if (fRow) {
      friendshipId = fRow.id;
      if (fRow.status === 'accepted') friendshipStatus = 'friends';
      else if (fRow.status === 'pending') friendshipStatus = fRow.requester_id === viewerId ? 'outgoing_pending' : 'incoming_pending';
    }
  }
  const isFollowing = viewerId ? Boolean(db.prepare(`SELECT id FROM follows WHERE follower_id = ? AND following_id = ?`).get(viewerId, targetId)) : false;

  res.json({ user, professionalProfile: prof || null, posts, friends, friendshipStatus, friendshipId, isFollowing });
});

app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { fullName, bio, work, city, avatarUrl, coverUrl } = req.body || {};
  const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(uid) as any;
  const safeAvatar = avatarUrl ? sanitizeSafeUrl(String(avatarUrl)) : existing.avatar_url;
  const safeCover = coverUrl ? sanitizeSafeUrl(String(coverUrl)) : existing.cover_url;

  db.prepare(`
    UPDATE users
    SET full_name = ?, bio = ?, work = ?, city = ?, avatar_url = ?, cover_url = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    fullName ? String(fullName).trim() : existing.full_name,
    bio !== undefined ? String(bio).trim() : existing.bio,
    work !== undefined ? String(work).trim() : existing.work,
    city !== undefined ? String(city).trim() : existing.city,
    safeAvatar,
    safeCover,
    uid
  );
  res.json({ updated: true });
});

app.post('/api/users/:id/follow', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const targetId = req.params.id;
  if (uid === targetId) return res.status(400).json({ error: 'Cannot follow yourself.' });
  const existing = db.prepare(`SELECT id FROM follows WHERE follower_id = ? AND following_id = ?`).get(uid, targetId) as any;
  if (existing) {
    db.prepare(`DELETE FROM follows WHERE id = ?`).run(existing.id);
    db.prepare(`UPDATE users SET followers_count = MAX(0, followers_count - 1) WHERE id = ?`).run(targetId);
    db.prepare(`UPDATE users SET following_count = MAX(0, following_count - 1) WHERE id = ?`).run(uid);
    return res.json({ following: false });
  }
  db.prepare(`INSERT INTO follows (id, follower_id, following_id) VALUES (?, ?, ?)`).run(crypto.randomUUID(), uid, targetId);
  db.prepare(`UPDATE users SET followers_count = followers_count + 1 WHERE id = ?`).run(targetId);
  db.prepare(`UPDATE users SET following_count = following_count + 1 WHERE id = ?`).run(uid);
  res.json({ following: true });
});

app.get('/api/friends', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const friends = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.avatar_url, u.is_verified, u.city, u.work, u.followers_count, u.birthday, f.id as friendship_id
    FROM friendships f
    JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
    WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status = 'accepted'
  `).all(uid, uid, uid) as any[];

  const incomingRequests = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.avatar_url, u.is_verified, u.city, u.work, f.id as friendship_id, f.created_at
    FROM friendships f
    JOIN users u ON u.id = f.requester_id
    WHERE f.addressee_id = ? AND f.status = 'pending'
    ORDER BY f.created_at DESC
  `).all(uid) as any[];

  const outgoingRequests = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.avatar_url, u.is_verified, u.city, u.work, f.id as friendship_id, f.created_at
    FROM friendships f
    JOIN users u ON u.id = f.addressee_id
    WHERE f.requester_id = ? AND f.status = 'pending'
    ORDER BY f.created_at DESC
  `).all(uid) as any[];

  const outgoingIds = outgoingRequests.map((r) => r.id);
  const excludeIds = new Set([uid, ...friends.map((f) => f.id), ...incomingRequests.map((r) => r.id), ...outgoingIds]);

  const allActive = db.prepare(`
    SELECT id, full_name, username, avatar_url, is_verified, city, work, followers_count, birthday
    FROM users WHERE account_status = 'active'
    ORDER BY followers_count DESC
  `).all() as any[];

  const suggestions = allActive.filter((u) => !excludeIds.has(u.id));
  res.json({ friends, incomingRequests, outgoingRequests, suggestions, outgoingIds });
});

app.post('/api/friends/request', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const targetId = String(req.body?.userId || '');
  if (!targetId || targetId === uid) return res.status(400).json({ error: 'Invalid user.' });
  const existing = db.prepare(`
    SELECT * FROM friendships
    WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
  `).get(uid, targetId, targetId, uid) as any;
  if (existing) {
    if (existing.status === 'declined') {
      db.prepare(`UPDATE friendships SET requester_id = ?, addressee_id = ?, status = 'pending', updated_at = datetime('now') WHERE id = ?`).run(uid, targetId, existing.id);
      return res.json({ status: 'pending', friendshipId: existing.id });
    }
    return res.json({ status: existing.status, friendshipId: existing.id });
  }
  const fid = crypto.randomUUID();
  db.prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?, ?, ?, 'pending')`).run(fid, uid, targetId);
  const actor = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(uid) as any;
  db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id) VALUES (?, ?, ?, 'friend_request', ?, 'user', ?)`).run(
    crypto.randomUUID(), targetId, uid, `${actor?.full_name || 'Someone'} sent you a friend request.`, uid
  );
  res.status(201).json({ status: 'pending', friendshipId: fid });
});

app.post('/api/friends/:id/respond', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { action } = req.body || {};
  const f = db.prepare(`SELECT * FROM friendships WHERE id = ? AND (addressee_id = ? OR requester_id = ?)`).get(req.params.id, uid, uid) as any;
  if (!f) return res.status(404).json({ error: 'Friend record not found.' });

  if (action === 'accept' && f.addressee_id === uid) {
    db.prepare(`UPDATE friendships SET status = 'accepted', updated_at = datetime('now') WHERE id = ?`).run(f.id);
    const actor = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(uid) as any;
    db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id) VALUES (?, ?, ?, 'friend_accept', ?, 'user', ?)`).run(
      crypto.randomUUID(), f.requester_id, uid, `${actor?.full_name || 'Someone'} accepted your friend request.`, uid
    );
    return res.json({ status: 'accepted' });
  }
  if (action === 'decline' || action === 'remove') {
    db.prepare(`DELETE FROM friendships WHERE id = ?`).run(f.id);
    return res.json({ status: 'removed' });
  }
  res.status(400).json({ error: 'Invalid friend action.' });
});

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const rows = db.prepare(`
    SELECT n.*, au.full_name as actor_name, au.avatar_url as actor_avatar, au.is_verified as actor_verified
    FROM notifications n
    LEFT JOIN users au ON au.id = n.actor_id
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC
    LIMIT 60
  `).all(uid) as any[];
  const unreadCount = rows.filter((r) => !r.is_read).length;
  res.json({ notifications: rows, unreadCount });
});

app.post('/api/notifications/read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.currentUser!.id);
  res.json({ ok: true });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const row = db.prepare(`SELECT * FROM notifications WHERE id = ? AND user_id = ?`).get(req.params.id, uid) as any;
  if (!row) return res.status(404).json({ error: 'Notification not found.' });
  const nextRead = req.body?.isRead !== undefined ? (req.body.isRead ? 1 : 0) : 1;
  db.prepare(`UPDATE notifications SET is_read = ? WHERE id = ? AND user_id = ?`).run(nextRead, req.params.id, uid);
  res.json({ ok: true, is_read: nextRead });
});

app.delete('/api/notifications/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  db.prepare(`DELETE FROM notifications WHERE id = ? AND user_id = ?`).run(req.params.id, uid);
  res.json({ deleted: true });
});

app.get('/api/search', optionalAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const typeFilter = String(req.query.type || 'all');
  const verifiedOnly = String(req.query.verifiedOnly || '') === 'true';
  const locationFilter = String(req.query.location || '').trim().toLowerCase();
  const sort = String(req.query.sort || 'relevance');

  if (!q) {
    return res.json({ users: [], posts: [], pages: [], groups: [], events: [], marketplace: [] });
  }
  const like = `%${q}%`;
  const viewerId = req.currentUser?.id || null;
  const viewerRole = req.currentUser?.role || 'guest';

  let users: any[] = [];
  if (typeFilter === 'all' || typeFilter === 'people') {
    users = db.prepare(`
      SELECT id, full_name, username, avatar_url, is_verified, city, work, followers_count
      FROM users
      WHERE account_status = 'active' AND (lower(full_name) LIKE ? OR lower(username) LIKE ? OR lower(coalesce(city,'')) LIKE ? OR lower(coalesce(work,'')) LIKE ?)
      ORDER BY followers_count DESC
      LIMIT 20
    `).all(like, like, like, like) as any[];
    if (verifiedOnly) users = users.filter((u) => Boolean(u.is_verified));
    if (locationFilter) users = users.filter((u) => (u.city || '').toLowerCase().includes(locationFilter));
  }

  let posts: any[] = [];
  if (typeFilter === 'all' || typeFilter === 'posts' || typeFilter === 'videos') {
    const rawPosts = db.prepare(`
      SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
             pp.subscription_price_usd, pg.name as page_name, g.name as group_name
      FROM posts p
      JOIN users u ON u.id = p.author_id
      LEFT JOIN professional_profiles pp ON pp.user_id = u.id
      LEFT JOIN pages pg ON pg.id = p.page_id
      LEFT JOIN groups g ON g.id = p.group_id
      WHERE p.status = 'published' AND p.media_type != 'story'
        AND (lower(p.content) LIKE ? OR lower(u.full_name) LIKE ? OR lower(coalesce(p.location,'')) LIKE ?)
      ORDER BY p.created_at DESC
      LIMIT 25
    `).all(like, like, like) as any[];

    posts = enrichPostsForViewer(rawPosts, viewerId, viewerRole);
    if (typeFilter === 'videos') {
      posts = posts.filter((p) => p.media_type === 'video' || p.media_type === 'reel');
    }
    if (verifiedOnly) {
      posts = posts.filter((p) => Boolean(p.author_verified));
    }
    if (locationFilter) {
      posts = posts.filter((p) => (p.location || '').toLowerCase().includes(locationFilter));
    }
    if (sort === 'recent') {
      posts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
  }

  let pages: any[] = [];
  if (typeFilter === 'all' || typeFilter === 'pages') {
    pages = db.prepare(`
      SELECT id, name, category, description, avatar_url, cover_url, is_verified, followers_count
      FROM pages
      WHERE lower(name) LIKE ? OR lower(category) LIKE ? OR lower(coalesce(description,'')) LIKE ?
      ORDER BY followers_count DESC
      LIMIT 12
    `).all(like, like, like) as any[];
    if (verifiedOnly) pages = pages.filter((p) => Boolean(p.is_verified));
  }

  let groups: any[] = [];
  if (typeFilter === 'all' || typeFilter === 'groups') {
    groups = db.prepare(`
      SELECT id, name, description, cover_url, members_count, privacy
      FROM groups
      WHERE lower(name) LIKE ? OR lower(coalesce(description,'')) LIKE ?
      ORDER BY members_count DESC
      LIMIT 12
    `).all(like, like) as any[];
  }

  let events: any[] = [];
  if (typeFilter === 'all' || typeFilter === 'events') {
    events = db.prepare(`
      SELECT id, title, category, location, event_date, cover_url, is_online, attendees_count
      FROM events
      WHERE lower(title) LIKE ? OR lower(location) LIKE ? OR lower(coalesce(description,'')) LIKE ?
      ORDER BY event_date ASC
      LIMIT 12
    `).all(like, like, like) as any[];
    if (locationFilter) events = events.filter((ev) => (ev.location || '').toLowerCase().includes(locationFilter));
  }

  let marketplace: any[] = [];
  if (typeFilter === 'all' || typeFilter === 'marketplace') {
    marketplace = db.prepare(`
      SELECT ml.id, ml.title, ml.price_usd, ml.category, ml.condition, ml.location, ml.image_url, ml.status,
             u.full_name as seller_name, u.is_verified as seller_verified
      FROM marketplace_listings ml
      JOIN users u ON u.id = ml.seller_id
      WHERE ml.status != 'sold'
        AND (lower(ml.title) LIKE ? OR lower(ml.description) LIKE ? OR lower(ml.category) LIKE ? OR lower(ml.location) LIKE ?)
      ORDER BY ml.created_at DESC
      LIMIT 12
    `).all(like, like, like, like) as any[];
    if (verifiedOnly) marketplace = marketplace.filter((m) => Boolean(m.seller_verified));
    if (locationFilter) marketplace = marketplace.filter((m) => (m.location || '').toLowerCase().includes(locationFilter));
  }

  res.json({ users, posts, pages, groups, events, marketplace });
});

app.get('/api/saved', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const rawPosts = db.prepare(`
    SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
           pp.subscription_price_usd, pg.name as page_name, g.name as group_name, sp.created_at as saved_at
    FROM saved_posts sp
    JOIN posts p ON p.id = sp.post_id
    JOIN users u ON u.id = p.author_id
    LEFT JOIN professional_profiles pp ON pp.user_id = u.id
    LEFT JOIN pages pg ON pg.id = p.page_id
    LEFT JOIN groups g ON g.id = p.group_id
    WHERE sp.user_id = ? AND p.status = 'published'
    ORDER BY sp.created_at DESC
  `).all(uid) as any[];
  const posts = enrichPostsForViewer(rawPosts, uid, req.currentUser!.role);

  const savedListings = db.prepare(`
    SELECT ml.*, u.full_name as seller_name, u.avatar_url as seller_avatar, ms.created_at as saved_at
    FROM marketplace_saved ms
    JOIN marketplace_listings ml ON ml.id = ms.listing_id
    JOIN users u ON u.id = ml.seller_id
    WHERE ms.user_id = ?
    ORDER BY ms.created_at DESC
  `).all(uid);

  res.json({ posts, savedListings });
});

app.get('/api/memories', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const rawPosts = db.prepare(`
    SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
           pp.subscription_price_usd, pg.name as page_name, g.name as group_name
    FROM posts p
    JOIN users u ON u.id = p.author_id
    LEFT JOIN professional_profiles pp ON pp.user_id = u.id
    LEFT JOIN pages pg ON pg.id = p.page_id
    LEFT JOIN groups g ON g.id = p.group_id
    WHERE p.author_id = ? AND p.status = 'published' AND p.media_type != 'story'
    ORDER BY p.created_at DESC
    LIMIT 30
  `).all(uid) as any[];
  const posts = enrichPostsForViewer(rawPosts, uid, req.currentUser!.role);

  const stats = db.prepare(`
    SELECT COUNT(*) as total_posts,
           COALESCE(SUM(likes_count), 0) as total_reactions,
           COALESCE(SUM(comments_count), 0) as total_comments,
           COUNT(CASE WHEN media_type IN ('image','video','reel') THEN 1 END) as media_posts
    FROM posts
    WHERE author_id = ? AND status = 'published'
  `).get(uid) as any;

  res.json({ posts, stats });
});

app.get('/api/activity', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const activities: any[] = [];

  const myPosts = db.prepare(`
    SELECT id, content, media_type, created_at FROM posts
    WHERE author_id = ? AND status = 'published'
    ORDER BY created_at DESC LIMIT 15
  `).all(uid) as any[];
  for (const p of myPosts) {
    activities.push({
      id: `act_post_${p.id}`,
      category: 'posts',
      title: `You published a ${p.media_type === 'text' ? 'post' : p.media_type}`,
      detail: String(p.content || '').slice(0, 140),
      targetTab: p.media_type === 'video' || p.media_type === 'reel' ? 'watch' : 'profile',
      created_at: p.created_at,
    });
  }

  const myComments = db.prepare(`
    SELECT c.id, c.body, c.created_at, u.full_name as post_author
    FROM comments c
    JOIN posts p ON p.id = c.post_id
    JOIN users u ON u.id = p.author_id
    WHERE c.user_id = ?
    ORDER BY c.created_at DESC LIMIT 15
  `).all(uid) as any[];
  for (const c of myComments) {
    activities.push({
      id: `act_cmt_${c.id}`,
      category: 'comments',
      title: `You commented on ${c.post_author}'s post`,
      detail: String(c.body || '').slice(0, 140),
      targetTab: 'feed',
      created_at: c.created_at,
    });
  }

  const myReactions = db.prepare(`
    SELECT r.id, r.reaction_type, r.created_at, p.content, u.full_name as post_author
    FROM reactions r
    JOIN posts p ON p.id = r.post_id
    JOIN users u ON u.id = p.author_id
    WHERE r.user_id = ?
    ORDER BY r.created_at DESC LIMIT 15
  `).all(uid) as any[];
  for (const r of myReactions) {
    activities.push({
      id: `act_react_${r.id}`,
      category: 'reactions',
      title: `You reacted (${r.reaction_type}) to ${r.post_author}'s post`,
      detail: String(r.content || '').slice(0, 120),
      targetTab: 'feed',
      created_at: r.created_at,
    });
  }

  const mySaved = db.prepare(`
    SELECT sp.id, sp.created_at, p.content, u.full_name as post_author
    FROM saved_posts sp
    JOIN posts p ON p.id = sp.post_id
    JOIN users u ON u.id = p.author_id
    WHERE sp.user_id = ?
    ORDER BY sp.created_at DESC LIMIT 10
  `).all(uid) as any[];
  for (const s of mySaved) {
    activities.push({
      id: `act_save_${s.id}`,
      category: 'saved',
      title: `You saved ${s.post_author}'s post`,
      detail: String(s.content || '').slice(0, 120),
      targetTab: 'saved',
      created_at: s.created_at,
    });
  }

  const myGroups = db.prepare(`
    SELECT gm.id, gm.created_at, g.name
    FROM group_members gm JOIN groups g ON g.id = gm.group_id
    WHERE gm.user_id = ?
    ORDER BY gm.created_at DESC LIMIT 10
  `).all(uid) as any[];
  for (const g of myGroups) {
    activities.push({
      id: `act_grp_${g.id}`,
      category: 'connections',
      title: `You joined the group "${g.name}"`,
      detail: 'Groups & Communities',
      targetTab: 'groups',
      created_at: g.created_at,
    });
  }

  const myEvents = db.prepare(`
    SELECT er.id, er.status, er.created_at, e.title
    FROM event_rsvps er JOIN events e ON e.id = er.event_id
    WHERE er.user_id = ?
    ORDER BY er.created_at DESC LIMIT 10
  `).all(uid) as any[];
  for (const ev of myEvents) {
    activities.push({
      id: `act_evt_${ev.id}`,
      category: 'connections',
      title: `You marked "${ev.title}" as ${ev.status}`,
      detail: 'Freebook Events',
      targetTab: 'events',
      created_at: ev.created_at,
    });
  }

  const myMarket = db.prepare(`
    SELECT id, title, price_usd, created_at
    FROM marketplace_listings
    WHERE seller_id = ?
    ORDER BY created_at DESC LIMIT 10
  `).all(uid) as any[];
  for (const m of myMarket) {
    activities.push({
      id: `act_mkt_${m.id}`,
      category: 'marketplace',
      title: `You listed "${m.title}" for $${Number(m.price_usd).toLocaleString()}`,
      detail: 'Freebook Marketplace',
      targetTab: 'marketplace',
      created_at: m.created_at,
    });
  }

  activities.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  res.json({ activities: activities.slice(0, 50) });
});

app.get('/api/events', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const events = db.prepare(`
    SELECT e.*,
           u.full_name as organizer_name,
           u.avatar_url as organizer_avatar,
           u.is_verified as organizer_verified,
           (SELECT er.status FROM event_rsvps er WHERE er.event_id = e.id AND er.user_id = ?) as viewer_rsvp,
           (SELECT COUNT(*) FROM event_rsvps er WHERE er.event_id = e.id AND er.status = 'going') as rsvp_going_count,
           (SELECT COUNT(*) FROM event_rsvps er WHERE er.event_id = e.id AND er.status = 'interested') as rsvp_interested_count
    FROM events e
    JOIN users u ON u.id = e.creator_id
    ORDER BY e.event_date ASC
  `).all(uid) as any[];

  const invitations = db.prepare(`
    SELECT ei.*,
           e.title as event_title,
           e.event_date,
           e.location as event_location,
           e.cover_url as event_cover_url,
           e.category as event_category,
           e.is_online as event_is_online,
           iu.full_name as inviter_name,
           iu.avatar_url as inviter_avatar
    FROM event_invitations ei
    JOIN events e ON e.id = ei.event_id
    JOIN users iu ON iu.id = ei.inviter_id
    WHERE ei.invitee_id = ?
    ORDER BY (ei.status = 'pending') DESC, ei.created_at DESC
  `).all(uid) as any[];

  res.json({ events, invitations });
});

app.get('/api/events/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const eid = req.params.id;
  const event = db.prepare(`
    SELECT e.*,
           u.full_name as organizer_name,
           u.avatar_url as organizer_avatar,
           u.is_verified as organizer_verified,
           (SELECT er.status FROM event_rsvps er WHERE er.event_id = e.id AND er.user_id = ?) as viewer_rsvp,
           (SELECT COUNT(*) FROM event_rsvps er WHERE er.event_id = e.id AND er.status = 'going') as rsvp_going_count,
           (SELECT COUNT(*) FROM event_rsvps er WHERE er.event_id = e.id AND er.status = 'interested') as rsvp_interested_count
    FROM events e
    JOIN users u ON u.id = e.creator_id
    WHERE e.id = ?
  `).get(uid, eid) as any;
  if (!event) return res.status(404).json({ error: 'Event not found.' });

  const attendees = db.prepare(`
    SELECT u.id, u.full_name, u.avatar_url, u.is_verified, u.city, er.status as rsvp_status
    FROM event_rsvps er
    JOIN users u ON u.id = er.user_id
    WHERE er.event_id = ? AND er.status IN ('going','interested')
    ORDER BY (er.status = 'going') DESC, er.created_at DESC
  `).all(eid);

  const invitableUsers = db.prepare(`
    SELECT u.id, u.full_name, u.avatar_url, u.is_verified, u.city,
           EXISTS(SELECT 1 FROM event_invitations ei WHERE ei.event_id = ? AND ei.invitee_id = u.id) as already_invited
    FROM users u
    WHERE u.id != ? AND u.account_status = 'active'
    ORDER BY u.followers_count DESC
    LIMIT 20
  `).all(eid, uid);

  res.json({ event, attendees, invitableUsers });
});

app.post('/api/events', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { title, category, location, eventDate, description, coverUrl, isOnline } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Event title is required.' });
  if (!eventDate || !String(eventDate).trim()) return res.status(400).json({ error: 'Event date/time is required.' });

  const eid = `evt_${crypto.randomBytes(6).toString('hex')}`;
  const safeCover = coverUrl ? sanitizeSafeUrl(String(coverUrl)) : '/src/assets/images/cover_creator_studio_1796709436030.jpg';
  if (coverUrl && !safeCover) return res.status(400).json({ error: 'Invalid cover URL.' });

  db.prepare(`
    INSERT INTO events (id, creator_id, title, category, location, event_date, description, cover_url, is_online, attendees_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    eid,
    uid,
    String(title).trim().slice(0, 120),
    String(category || 'Workshop').trim().slice(0, 40),
    String(location || (isOnline ? 'Freebook Live' : 'Online')).trim().slice(0, 120),
    String(eventDate).trim().slice(0, 40),
    description ? String(description).trim().slice(0, 1500) : 'Hosted on Freebook Events.',
    safeCover,
    isOnline ? 1 : 0
  );

  db.prepare(`INSERT OR IGNORE INTO event_rsvps (id, event_id, user_id, status) VALUES (?, ?, ?, 'going')`).run(
    crypto.randomUUID(),
    eid,
    uid
  );

  res.status(201).json({ event: db.prepare(`SELECT * FROM events WHERE id = ?`).get(eid) });
});

app.post('/api/events/:id/rsvp', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const eid = req.params.id;
  const ev = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eid) as any;
  if (!ev) return res.status(404).json({ error: 'Event not found.' });

  const requestedStatus = ['going', 'interested', 'declined'].includes(String(req.body?.status))
    ? String(req.body.status)
    : 'going';

  const existing = db.prepare(`SELECT * FROM event_rsvps WHERE event_id = ? AND user_id = ?`).get(eid, uid) as any;
  let nextStatus = requestedStatus;
  if (existing && existing.status === requestedStatus && !req.body?.force) {
    db.prepare(`DELETE FROM event_rsvps WHERE id = ?`).run(existing.id);
    if (existing.status === 'going' || existing.status === 'interested') {
      db.prepare(`UPDATE events SET attendees_count = MAX(1, attendees_count - 1) WHERE id = ?`).run(eid);
    }
    nextStatus = 'none';
  } else if (existing) {
    db.prepare(`UPDATE event_rsvps SET status = ? WHERE id = ?`).run(requestedStatus, existing.id);
    const wasActive = existing.status === 'going' || existing.status === 'interested';
    const isNowActive = requestedStatus === 'going' || requestedStatus === 'interested';
    if (!wasActive && isNowActive) {
      db.prepare(`UPDATE events SET attendees_count = attendees_count + 1 WHERE id = ?`).run(eid);
    } else if (wasActive && !isNowActive) {
      db.prepare(`UPDATE events SET attendees_count = MAX(1, attendees_count - 1) WHERE id = ?`).run(eid);
    }
  } else {
    db.prepare(`INSERT INTO event_rsvps (id, event_id, user_id, status) VALUES (?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      eid,
      uid,
      requestedStatus
    );
    if (requestedStatus !== 'declined') {
      db.prepare(`UPDATE events SET attendees_count = attendees_count + 1 WHERE id = ?`).run(eid);
    }
  }

  if (nextStatus === 'going' || nextStatus === 'interested') {
    db.prepare(`UPDATE event_invitations SET status = 'accepted' WHERE event_id = ? AND invitee_id = ?`).run(eid, uid);
  } else if (nextStatus === 'declined') {
    db.prepare(`UPDATE event_invitations SET status = 'declined' WHERE event_id = ? AND invitee_id = ?`).run(eid, uid);
  }

  res.json({ rsvpStatus: nextStatus });
});

app.post('/api/events/:id/invite', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const eid = req.params.id;
  const inviteeId = String(req.body?.inviteeId || '').trim();
  if (!inviteeId || inviteeId === uid) return res.status(400).json({ error: 'Valid user required to invite.' });

  const ev = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eid) as any;
  if (!ev) return res.status(404).json({ error: 'Event not found.' });

  db.prepare(`
    INSERT INTO event_invitations (id, event_id, inviter_id, invitee_id, status)
    VALUES (?, ?, ?, ?, 'pending')
    ON CONFLICT(event_id, invitee_id) DO UPDATE SET inviter_id = excluded.inviter_id, status = 'pending'
  `).run(crypto.randomUUID(), eid, uid, inviteeId);

  const actor = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(uid) as any;
  db.prepare(`
    INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id)
    VALUES (?, ?, ?, 'event_invite', ?, 'event', ?)
  `).run(
    crypto.randomUUID(),
    inviteeId,
    uid,
    `${actor?.full_name || 'Someone'} invited you to "${ev.title}".`,
    eid
  );

  res.status(201).json({ invited: true });
});

app.post('/api/events/invitations/:invId/respond', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const inv = db.prepare(`SELECT * FROM event_invitations WHERE id = ? AND invitee_id = ?`).get(req.params.invId, uid) as any;
  if (!inv) return res.status(404).json({ error: 'Invitation not found.' });

  const action = String(req.body?.action || 'going');
  const invStatus = action === 'decline' ? 'declined' : 'accepted';
  const rsvpStatus = action === 'decline' ? 'declined' : action === 'interested' ? 'interested' : 'going';

  db.prepare(`UPDATE event_invitations SET status = ? WHERE id = ?`).run(invStatus, inv.id);
  const existingRsvp = db.prepare(`SELECT id, status FROM event_rsvps WHERE event_id = ? AND user_id = ?`).get(inv.event_id, uid) as any;
  if (existingRsvp) {
    db.prepare(`UPDATE event_rsvps SET status = ? WHERE id = ?`).run(rsvpStatus, existingRsvp.id);
  } else {
    db.prepare(`INSERT INTO event_rsvps (id, event_id, user_id, status) VALUES (?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      inv.event_id,
      uid,
      rsvpStatus
    );
    if (rsvpStatus !== 'declined') {
      db.prepare(`UPDATE events SET attendees_count = attendees_count + 1 WHERE id = ?`).run(inv.event_id);
    }
  }

  res.json({ status: invStatus, rsvpStatus });
});

app.get('/api/groups', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const groups = db.prepare(`
    SELECT g.*, u.full_name as owner_name, u.avatar_url as owner_avatar,
           EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.user_id = ?) as is_member,
           (SELECT COUNT(*) FROM posts p WHERE p.group_id = g.id AND p.status = 'published') as posts_count
    FROM groups g JOIN users u ON u.id = g.owner_user_id
    ORDER BY g.members_count DESC
  `).all(uid) as any[];

  const enrichedGroups = groups.map((g) => ({
    ...g,
    is_admin: g.owner_user_id === uid || ['super_admin', 'admin'].includes(req.currentUser!.role),
  }));

  const rawGroupPosts = db.prepare(`
    SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
           pp.subscription_price_usd, g.name as group_name
    FROM posts p
    JOIN groups g ON g.id = p.group_id
    JOIN users u ON u.id = p.author_id
    LEFT JOIN professional_profiles pp ON pp.user_id = u.id
    WHERE p.status = 'published'
      AND (g.owner_user_id = ? OR EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.user_id = ?) OR g.privacy = 'public')
    ORDER BY p.created_at DESC
    LIMIT 30
  `).all(uid, uid) as any[];

  const groupFeedPosts = enrichPostsForViewer(rawGroupPosts, uid, req.currentUser!.role);
  res.json({ groups: enrichedGroups, groupFeedPosts });
});

app.get('/api/groups/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const gid = req.params.id;
  const group = db.prepare(`
    SELECT g.*, u.full_name as owner_name, u.avatar_url as owner_avatar,
           EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.user_id = ?) as is_member
    FROM groups g JOIN users u ON u.id = g.owner_user_id
    WHERE g.id = ?
  `).get(uid, gid) as any;
  if (!group) return res.status(404).json({ error: 'Group not found.' });

  const isAdmin = group.owner_user_id === uid || ['super_admin', 'admin'].includes(req.currentUser!.role);
  const rawPosts = db.prepare(`
    SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
           pp.subscription_price_usd, g.name as group_name
    FROM posts p
    JOIN users u ON u.id = p.author_id
    JOIN groups g ON g.id = p.group_id
    LEFT JOIN professional_profiles pp ON pp.user_id = u.id
    WHERE p.group_id = ? AND p.status = 'published'
    ORDER BY p.created_at DESC
  `).all(gid) as any[];
  const posts = enrichPostsForViewer(rawPosts, uid, req.currentUser!.role);

  const members = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.avatar_url, u.is_verified, u.city, u.work, gm.created_at as joined_at
    FROM group_members gm
    JOIN users u ON u.id = gm.user_id
    WHERE gm.group_id = ?
    ORDER BY (u.id = ?) DESC, gm.created_at ASC
  `).all(gid, group.owner_user_id) as any[];

  res.json({
    group: { ...group, is_admin: isAdmin },
    posts,
    members: members.map((m) => ({ ...m, is_admin: m.id === group.owner_user_id })),
  });
});

app.post('/api/groups', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { name, description, privacy, coverUrl } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Group name is required.' });
  const gid = `grp_${crypto.randomBytes(6).toString('hex')}`;
  const cleanPrivacy = String(privacy || '').toLowerCase() === 'private' ? 'private' : 'public';
  const safeCover = coverUrl ? sanitizeSafeUrl(String(coverUrl)) : '/src/assets/images/cover_creator_studio_1796709436030.jpg';
  db.prepare(`
    INSERT INTO groups (id, owner_user_id, name, description, cover_url, privacy, members_count)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(
    gid,
    uid,
    String(name).trim().slice(0, 80),
    description ? String(description).trim().slice(0, 400) : 'Community space for discussions and collaboration.',
    safeCover,
    cleanPrivacy
  );
  db.prepare(`INSERT INTO group_members (id, group_id, user_id) VALUES (?, ?, ?)`).run(crypto.randomUUID(), gid, uid);
  res.status(201).json({ group: db.prepare(`SELECT * FROM groups WHERE id = ?`).get(gid) });
});

app.patch('/api/groups/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const gid = req.params.id;
  const group = db.prepare(`SELECT * FROM groups WHERE id = ?`).get(gid) as any;
  if (!group) return res.status(404).json({ error: 'Group not found.' });
  const isStaff = ['super_admin', 'admin'].includes(req.currentUser!.role);
  if (group.owner_user_id !== uid && !isStaff) {
    return res.status(403).json({ error: 'Only group admins can update group settings.' });
  }
  const { name, description, privacy, coverUrl } = req.body || {};
  const cleanPrivacy = privacy ? (String(privacy).toLowerCase() === 'private' ? 'private' : 'public') : group.privacy;
  const safeCover = coverUrl !== undefined ? (coverUrl ? sanitizeSafeUrl(String(coverUrl)) : null) : group.cover_url;
  db.prepare(`
    UPDATE groups SET name = ?, description = ?, privacy = ?, cover_url = ? WHERE id = ?
  `).run(
    name ? String(name).trim().slice(0, 80) : group.name,
    description !== undefined ? String(description).trim().slice(0, 400) : group.description,
    cleanPrivacy,
    safeCover,
    gid
  );
  res.json({ group: db.prepare(`SELECT * FROM groups WHERE id = ?`).get(gid) });
});

app.delete('/api/groups/:id/members/:userId', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { id: gid, userId: targetUid } = req.params;
  const group = db.prepare(`SELECT * FROM groups WHERE id = ?`).get(gid) as any;
  if (!group) return res.status(404).json({ error: 'Group not found.' });
  const isStaff = ['super_admin', 'admin'].includes(req.currentUser!.role);
  if (group.owner_user_id !== uid && !isStaff) {
    return res.status(403).json({ error: 'Only group admins can remove members.' });
  }
  if (targetUid === group.owner_user_id) {
    return res.status(400).json({ error: 'Cannot remove the group owner.' });
  }
  db.prepare(`DELETE FROM group_members WHERE group_id = ? AND user_id = ?`).run(gid, targetUid);
  db.prepare(`UPDATE groups SET members_count = MAX(1, members_count - 1) WHERE id = ?`).run(gid);
  res.json({ removed: true });
});

app.post('/api/groups/:id/join', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const gid = req.params.id;
  const existing = db.prepare(`SELECT id FROM group_members WHERE group_id = ? AND user_id = ?`).get(gid, uid) as any;
  if (existing) {
    db.prepare(`DELETE FROM group_members WHERE id = ?`).run(existing.id);
    db.prepare(`UPDATE groups SET members_count = MAX(1, members_count - 1) WHERE id = ?`).run(gid);
    return res.json({ joined: false });
  }
  db.prepare(`INSERT INTO group_members (id, group_id, user_id) VALUES (?, ?, ?)`).run(crypto.randomUUID(), gid, uid);
  db.prepare(`UPDATE groups SET members_count = members_count + 1 WHERE id = ?`).run(gid);
  res.json({ joined: true });
});

app.get('/api/pages', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const pages = db.prepare(`
    SELECT pg.*,
           u.full_name as owner_name,
           u.avatar_url as owner_avatar,
           u.is_verified as owner_verified,
           EXISTS(SELECT 1 FROM page_followers pf WHERE pf.page_id = pg.id AND pf.user_id = ?) as is_following,
           (SELECT COUNT(*) FROM posts p WHERE p.page_id = pg.id AND p.status = 'published') as posts_count
    FROM pages pg
    JOIN users u ON u.id = pg.owner_user_id
    ORDER BY pg.followers_count DESC
  `).all(uid) as any[];

  res.json({
    pages: pages.map((pg) => ({
      ...pg,
      is_following: Boolean(pg.is_following),
      is_owner: pg.owner_user_id === uid || ['super_admin', 'admin'].includes(req.currentUser!.role),
    })),
  });
});

app.get('/api/pages/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const pid = req.params.id;
  const page = db.prepare(`
    SELECT pg.*,
           u.full_name as owner_name,
           u.avatar_url as owner_avatar,
           u.is_verified as owner_verified,
           EXISTS(SELECT 1 FROM page_followers pf WHERE pf.page_id = pg.id AND pf.user_id = ?) as is_following
    FROM pages pg
    JOIN users u ON u.id = pg.owner_user_id
    WHERE pg.id = ?
  `).get(uid, pid) as any;
  if (!page) return res.status(404).json({ error: 'Page not found.' });

  db.prepare(`UPDATE pages SET page_visits = page_visits + 1 WHERE id = ?`).run(pid);

  const rawPosts = db.prepare(`
    SELECT p.*, u.full_name as author_name, u.username as author_username, u.avatar_url as author_avatar, u.is_verified as author_verified,
           pp.subscription_price_usd, pg.name as page_name
    FROM posts p
    JOIN pages pg ON pg.id = p.page_id
    JOIN users u ON u.id = p.author_id
    LEFT JOIN professional_profiles pp ON pp.user_id = u.id
    WHERE p.page_id = ? AND p.status = 'published'
    ORDER BY p.created_at DESC
  `).all(pid) as any[];
  const posts = enrichPostsForViewer(rawPosts, uid, req.currentUser!.role);

  const followers = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.avatar_url, u.is_verified, u.city, u.work, pf.created_at as followed_at
    FROM page_followers pf
    JOIN users u ON u.id = pf.user_id
    WHERE pf.page_id = ?
    ORDER BY pf.created_at DESC
  `).all(pid);

  res.json({
    page: {
      ...page,
      page_visits: Number(page.page_visits || 0) + 1,
      is_following: Boolean(page.is_following),
      is_owner: page.owner_user_id === uid || ['super_admin', 'admin'].includes(req.currentUser!.role),
    },
    posts,
    followers,
  });
});

app.post('/api/pages', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { name, category, description, avatarUrl, coverUrl, website } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Page name is required.' });

  const pid = `page_${crypto.randomBytes(6).toString('hex')}`;
  const safeAvatar = avatarUrl ? sanitizeSafeUrl(String(avatarUrl)) : '/src/assets/images/avatar_creator_alex_1796709435588.jpg';
  const safeCover = coverUrl ? sanitizeSafeUrl(String(coverUrl)) : '/src/assets/images/cover_creator_studio_1796709436030.jpg';
  const safeWebsite = website ? sanitizeSafeUrl(String(website)) : null;

  db.prepare(`
    INSERT INTO pages (id, owner_user_id, name, category, description, avatar_url, cover_url, website, followers_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    pid,
    uid,
    String(name).trim().slice(0, 80),
    String(category || 'Digital Creator').trim().slice(0, 60),
    description ? String(description).trim().slice(0, 500) : 'Official Freebook Page.',
    safeAvatar,
    safeCover,
    safeWebsite
  );

  db.prepare(`INSERT OR IGNORE INTO page_followers (id, page_id, user_id) VALUES (?, ?, ?)`).run(
    crypto.randomUUID(),
    pid,
    uid
  );

  res.status(201).json({ page: db.prepare(`SELECT * FROM pages WHERE id = ?`).get(pid) });
});

app.patch('/api/pages/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const pid = req.params.id;
  const existing = db.prepare(`SELECT * FROM pages WHERE id = ?`).get(pid) as any;
  if (!existing) return res.status(404).json({ error: 'Page not found.' });
  const isStaff = ['super_admin', 'admin'].includes(req.currentUser!.role);
  if (existing.owner_user_id !== uid && !isStaff) {
    return res.status(403).json({ error: 'Only page admins can update page settings.' });
  }

  const { name, category, description, avatarUrl, coverUrl, website } = req.body || {};
  const safeAvatar = avatarUrl !== undefined ? (avatarUrl ? sanitizeSafeUrl(String(avatarUrl)) : existing.avatar_url) : existing.avatar_url;
  const safeCover = coverUrl !== undefined ? (coverUrl ? sanitizeSafeUrl(String(coverUrl)) : existing.cover_url) : existing.cover_url;
  const safeWebsite = website !== undefined ? (website ? sanitizeSafeUrl(String(website)) : null) : existing.website;

  db.prepare(`
    UPDATE pages
    SET name = ?, category = ?, description = ?, avatar_url = ?, cover_url = ?, website = ?
    WHERE id = ?
  `).run(
    name ? String(name).trim().slice(0, 80) : existing.name,
    category ? String(category).trim().slice(0, 60) : existing.category,
    description !== undefined ? String(description).trim().slice(0, 500) : existing.description,
    safeAvatar,
    safeCover,
    safeWebsite,
    pid
  );

  res.json({ page: db.prepare(`SELECT * FROM pages WHERE id = ?`).get(pid) });
});

app.post('/api/pages/:id/follow', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const pid = req.params.id;
  const page = db.prepare(`SELECT * FROM pages WHERE id = ?`).get(pid) as any;
  if (!page) return res.status(404).json({ error: 'Page not found.' });

  const existing = db.prepare(`SELECT id FROM page_followers WHERE page_id = ? AND user_id = ?`).get(pid, uid) as any;
  if (existing) {
    db.prepare(`DELETE FROM page_followers WHERE id = ?`).run(existing.id);
    db.prepare(`UPDATE pages SET followers_count = MAX(0, followers_count - 1) WHERE id = ?`).run(pid);
    return res.json({ following: false });
  }

  db.prepare(`INSERT INTO page_followers (id, page_id, user_id) VALUES (?, ?, ?)`).run(crypto.randomUUID(), pid, uid);
  db.prepare(`UPDATE pages SET followers_count = followers_count + 1 WHERE id = ?`).run(pid);

  if (page.owner_user_id !== uid) {
    const actor = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(uid) as any;
    db.prepare(`
      INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id)
      VALUES (?, ?, ?, 'page_follow', ?, 'page', ?)
    `).run(crypto.randomUUID(), page.owner_user_id, uid, `${actor?.full_name || 'Someone'} followed your page "${page.name}".`, pid);
  }

  res.json({ following: true });
});

app.get('/api/marketplace/listings', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const condition = String(req.query.condition || '').trim();
  const location = String(req.query.location || '').trim().toLowerCase();
  const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;
  const sort = String(req.query.sort || 'newest');
  const scope = String(req.query.scope || 'all');

  const rows = db.prepare(`
    SELECT ml.*,
           u.full_name as seller_name,
           u.username as seller_username,
           u.avatar_url as seller_avatar,
           u.is_verified as seller_verified,
           u.city as seller_city,
           u.work as seller_work,
           u.followers_count as seller_followers_count,
           u.created_at as seller_joined_at,
           EXISTS(SELECT 1 FROM marketplace_saved ms WHERE ms.listing_id = ml.id AND ms.user_id = ?) as is_saved,
           (SELECT COUNT(*) FROM marketplace_listings m2 WHERE m2.seller_id = ml.seller_id AND m2.status = 'available') as seller_active_count
    FROM marketplace_listings ml
    JOIN users u ON u.id = ml.seller_id
    ORDER BY ml.created_at DESC
  `).all(uid) as any[];

  let filtered = rows.map((r) => ({
    ...r,
    images: (() => {
      try {
        const parsed = r.images_json ? JSON.parse(r.images_json) : [];
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : [r.image_url];
      } catch {
        return [r.image_url];
      }
    })(),
    is_saved: Boolean(r.is_saved),
  }));

  if (scope === 'saved') {
    filtered = filtered.filter((item) => item.is_saved);
  } else if (scope === 'selling') {
    filtered = filtered.filter((item) => item.seller_id === uid);
  } else {
    filtered = filtered.filter((item) => item.status !== 'sold' || item.seller_id === uid);
  }

  if (q) {
    filtered = filtered.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.seller_name.toLowerCase().includes(q)
    );
  }
  if (category && category !== 'all') {
    filtered = filtered.filter((item) => item.category === category);
  }
  if (condition && condition !== 'all') {
    filtered = filtered.filter((item) => item.condition === condition);
  }
  if (location && location !== 'all') {
    filtered = filtered.filter((item) => item.location.toLowerCase().includes(location));
  }
  if (minPrice !== null && !Number.isNaN(minPrice)) {
    filtered = filtered.filter((item) => Number(item.price_usd) >= minPrice);
  }
  if (maxPrice !== null && !Number.isNaN(maxPrice)) {
    filtered = filtered.filter((item) => Number(item.price_usd) <= maxPrice);
  }

  if (sort === 'price_asc') {
    filtered.sort((a, b) => Number(a.price_usd) - Number(b.price_usd));
  } else if (sort === 'price_desc') {
    filtered.sort((a, b) => Number(b.price_usd) - Number(a.price_usd));
  }

  const savedCount = rows.filter((r) => Boolean(r.is_saved)).length;
  const sellingCount = rows.filter((r) => r.seller_id === uid).length;

  res.json({
    listings: filtered,
    counts: {
      total: rows.length,
      saved: savedCount,
      selling: sellingCount,
    },
  });
});

app.get('/api/marketplace/listings/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const lid = req.params.id;
  const item = db.prepare(`
    SELECT ml.*,
           u.full_name as seller_name,
           u.username as seller_username,
           u.avatar_url as seller_avatar,
           u.is_verified as seller_verified,
           u.city as seller_city,
           u.work as seller_work,
           u.followers_count as seller_followers_count,
           u.created_at as seller_joined_at,
           EXISTS(SELECT 1 FROM marketplace_saved ms WHERE ms.listing_id = ml.id AND ms.user_id = ?) as is_saved,
           (SELECT COUNT(*) FROM marketplace_listings m2 WHERE m2.seller_id = ml.seller_id AND m2.status = 'available') as seller_active_count
    FROM marketplace_listings ml
    JOIN users u ON u.id = ml.seller_id
    WHERE ml.id = ?
  `).get(uid, lid) as any;

  if (!item) return res.status(404).json({ error: 'Listing not found.' });

  db.prepare(`UPDATE marketplace_listings SET views_count = views_count + 1 WHERE id = ?`).run(lid);

  const otherFromSeller = db.prepare(`
    SELECT id, title, price_usd, location, image_url, status
    FROM marketplace_listings
    WHERE seller_id = ? AND id != ? AND status != 'sold'
    ORDER BY created_at DESC
    LIMIT 4
  `).all(item.seller_id, lid);

  let images: string[] = [];
  try {
    const parsed = item.images_json ? JSON.parse(item.images_json) : [];
    images = Array.isArray(parsed) && parsed.length > 0 ? parsed : [item.image_url];
  } catch {
    images = [item.image_url];
  }

  res.json({
    listing: {
      ...item,
      views_count: Number(item.views_count || 0) + 1,
      images,
      is_saved: Boolean(item.is_saved),
    },
    otherFromSeller,
  });
});

app.post('/api/marketplace/listings', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { title, priceUsd, category, condition, location, description, imageUrl, deliveryOptions } = req.body || {};

  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Listing title is required.' });
  const price = Number(priceUsd);
  if (Number.isNaN(price) || price < 0) return res.status(400).json({ error: 'Valid price is required.' });

  const cleanCondition = ['new', 'used_like_new', 'used_good', 'used_fair'].includes(String(condition))
    ? String(condition)
    : 'used_like_new';
  const cleanDelivery = ['local_pickup', 'shipping', 'pickup_or_shipping'].includes(String(deliveryOptions))
    ? String(deliveryOptions)
    : 'pickup_or_shipping';
  const safeImage = imageUrl ? sanitizeSafeUrl(String(imageUrl)) : '/src/assets/images/mkt_walnut_desk_1796714451741.jpg';
  if (!safeImage) return res.status(400).json({ error: 'Invalid image URL.' });

  const lid = `mkt_${crypto.randomBytes(6).toString('hex')}`;
  const sellerRow = location ? null : (db.prepare(`SELECT city FROM users WHERE id = ?`).get(uid) as any);
  const cleanLoc = String(location || sellerRow?.city || 'Global').trim().slice(0, 80) || 'Global';
  const cleanCat = String(category || 'Electronics').trim().slice(0, 50) || 'Electronics';
  const cleanDesc = String(description || 'Listed on Freebook Marketplace.').trim().slice(0, 1500);

  db.prepare(`
    INSERT INTO marketplace_listings (
      id, seller_id, title, price_usd, category, condition, location, description, image_url, images_json, delivery_options, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available')
  `).run(
    lid,
    uid,
    String(title).trim().slice(0, 100),
    Number(price.toFixed(2)),
    cleanCat,
    cleanCondition,
    cleanLoc,
    cleanDesc,
    safeImage,
    JSON.stringify([safeImage]),
    cleanDelivery
  );

  res.status(201).json({
    listing: db.prepare(`SELECT * FROM marketplace_listings WHERE id = ?`).get(lid),
  });
});

app.patch('/api/marketplace/listings/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const lid = req.params.id;
  const existing = db.prepare(`SELECT * FROM marketplace_listings WHERE id = ?`).get(lid) as any;
  if (!existing) return res.status(404).json({ error: 'Listing not found.' });

  const isStaff = ['super_admin', 'admin'].includes(req.currentUser!.role);
  if (existing.seller_id !== uid && !isStaff) {
    return res.status(403).json({ error: 'Only the seller can update this listing.' });
  }

  const { status, priceUsd, title, description, condition, location } = req.body || {};
  const cleanStatus = status && ['available', 'pending', 'sold'].includes(String(status)) ? String(status) : existing.status;
  const cleanCondition = condition && ['new', 'used_like_new', 'used_good', 'used_fair'].includes(String(condition))
    ? String(condition)
    : existing.condition;
  const nextPrice = priceUsd !== undefined && !Number.isNaN(Number(priceUsd)) && Number(priceUsd) >= 0
    ? Number(Number(priceUsd).toFixed(2))
    : existing.price_usd;

  db.prepare(`
    UPDATE marketplace_listings
    SET status = ?, price_usd = ?, title = ?, description = ?, condition = ?, location = ?
    WHERE id = ?
  `).run(
    cleanStatus,
    nextPrice,
    title ? String(title).trim().slice(0, 100) : existing.title,
    description !== undefined ? String(description).trim().slice(0, 1500) : existing.description,
    cleanCondition,
    location ? String(location).trim().slice(0, 80) : existing.location,
    lid
  );

  res.json({ listing: db.prepare(`SELECT * FROM marketplace_listings WHERE id = ?`).get(lid) });
});

app.delete('/api/marketplace/listings/:id', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const lid = req.params.id;
  const existing = db.prepare(`SELECT * FROM marketplace_listings WHERE id = ?`).get(lid) as any;
  if (!existing) return res.status(404).json({ error: 'Listing not found.' });
  const isStaff = ['super_admin', 'admin'].includes(req.currentUser!.role);
  if (existing.seller_id !== uid && !isStaff) {
    return res.status(403).json({ error: 'Only the seller can delete this listing.' });
  }
  db.prepare(`DELETE FROM marketplace_listings WHERE id = ?`).run(lid);
  res.json({ deleted: true });
});

app.post('/api/marketplace/listings/:id/save', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const lid = req.params.id;
  const listing = db.prepare(`SELECT id FROM marketplace_listings WHERE id = ?`).get(lid);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const existing = db.prepare(`SELECT id FROM marketplace_saved WHERE user_id = ? AND listing_id = ?`).get(uid, lid) as any;
  if (existing) {
    db.prepare(`DELETE FROM marketplace_saved WHERE id = ?`).run(existing.id);
    return res.json({ saved: false });
  }
  db.prepare(`INSERT INTO marketplace_saved (id, user_id, listing_id) VALUES (?, ?, ?)`).run(crypto.randomUUID(), uid, lid);
  res.json({ saved: true });
});

app.post('/api/marketplace/listings/:id/message', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const lid = req.params.id;
  const listing = db.prepare(`SELECT * FROM marketplace_listings WHERE id = ?`).get(lid) as any;
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.seller_id === uid) return res.status(400).json({ error: 'You cannot message yourself about your own listing.' });

  const customText = String(req.body?.message || '').trim();
  const body = customText
    ? `[Marketplace: ${listing.title} ($${Number(listing.price_usd).toFixed(0)})] ${customText}`
    : `Hi, is "${listing.title}" ($${Number(listing.price_usd).toFixed(0)}) still available?`;

  const mid = crypto.randomUUID();
  db.prepare(`
    INSERT INTO messages (id, sender_id, recipient_id, body, attachment_url)
    VALUES (?, ?, ?, ?, ?)
  `).run(mid, uid, listing.seller_id, body, listing.image_url);

  const actor = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(uid) as any;
  db.prepare(`
    INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id)
    VALUES (?, ?, ?, 'marketplace_message', ?, 'marketplace', ?)
  `).run(
    crypto.randomUUID(),
    listing.seller_id,
    uid,
    `${actor?.full_name || 'A buyer'} messaged you about "${listing.title}".`,
    listing.id
  );

  res.status(201).json({ sent: true, messageId: mid, sellerId: listing.seller_id });
});

// ============================================================================
// 3. PROFESSIONAL MODE & PROFESSIONAL DASHBOARD ANALYTICS
// ============================================================================

app.post('/api/professional/toggle', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { active, category, headline, subscriptionPriceUsd, brandCollabOpen } = req.body || {};
  const existing = db.prepare(`SELECT * FROM professional_profiles WHERE user_id = ?`).get(uid) as any;

  const isActive = active !== undefined ? (active ? 1 : 0) : existing?.is_active ? 0 : 1;
  const cleanPrice = Math.max(0.99, Math.min(199.99, Number(subscriptionPriceUsd ?? existing?.subscription_price_usd ?? 4.99)));

  if (!existing) {
    db.prepare(`
      INSERT INTO professional_profiles (id, user_id, is_active, category, headline, subscription_price_usd, brand_collab_open, activated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      uid,
      isActive,
      String(category || 'Digital Creator'),
      String(headline || 'Creating original content on Freebook'),
      cleanPrice,
      brandCollabOpen ? 1 : 0,
      isActive ? new Date().toISOString() : null
    );
  } else {
    db.prepare(`
      UPDATE professional_profiles
      SET is_active = ?,
          category = ?,
          headline = ?,
          subscription_price_usd = ?,
          brand_collab_open = ?,
          activated_at = COALESCE(activated_at, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END),
          updated_at = datetime('now')
      WHERE user_id = ?
    `).run(
      isActive,
      category !== undefined ? String(category) : existing.category,
      headline !== undefined ? String(headline) : existing.headline,
      cleanPrice,
      brandCollabOpen !== undefined ? (brandCollabOpen ? 1 : 0) : existing.brand_collab_open,
      isActive,
      uid
    );
  }

  if (isActive && req.currentUser!.role === 'user') {
    db.prepare(`UPDATE users SET role = 'creator', updated_at = datetime('now') WHERE id = ?`).run(uid);
  }
  ensureCreatorEarningsRow(uid);

  res.json({ professionalProfile: db.prepare(`SELECT * FROM professional_profiles WHERE user_id = ?`).get(uid) });
});

app.get('/api/professional/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const range = String(req.query.range || 'weekly');

  const user = db.prepare(`SELECT followers_count, following_count, profile_visits, country, language FROM users WHERE id = ?`).get(uid) as any;
  const prof = db.prepare(`SELECT * FROM professional_profiles WHERE user_id = ?`).get(uid);
  const earnings = db.prepare(`SELECT * FROM creator_earnings WHERE user_id = ?`).get(uid) as any;

  const postAgg = db.prepare(`
    SELECT COALESCE(SUM(reach_count), 0) as total_reach,
           COALESCE(SUM(impressions_count), 0) as total_impressions,
           COALESCE(SUM(views_count), 0) as video_views,
           COALESCE(SUM(watch_time_seconds), 0) as watch_time_seconds,
           COALESCE(SUM(likes_count + comments_count + shares_count), 0) as post_engagement
    FROM posts WHERE author_id = ? AND status = 'published'
  `).get(uid) as any;

  const chartRows = db.prepare(`
    SELECT metric_date,
           SUM(impressions) as impressions,
           SUM(reach) as reach,
           SUM(views) as views,
           SUM(engagement) as engagement,
           ROUND(SUM(revenue_usd), 2) as revenue_usd
    FROM content_analytics
    WHERE user_id = ?
    GROUP BY metric_date
    ORDER BY metric_date ASC
    LIMIT 30
  `).all(uid);

  const topPosts = db.prepare(`
    SELECT p.id, p.content, p.media_type, p.media_url, p.is_subscriber_only,
           p.views_count, p.impressions_count, p.reach_count, p.likes_count,
           p.comments_count, p.shares_count, p.watch_time_seconds, p.created_at,
           pg.name as page_name
    FROM posts p
    LEFT JOIN pages pg ON pg.id = p.page_id
    WHERE p.author_id = ? AND p.status = 'published' AND p.media_type != 'story'
    ORDER BY p.views_count DESC, p.likes_count DESC
    LIMIT 30
  `).all(uid);

  const mediaBreakdown = db.prepare(`
    SELECT media_type,
           COUNT(*) as post_count,
           COALESCE(SUM(views_count), 0) as total_views,
           COALESCE(SUM(impressions_count), 0) as total_impressions,
           COALESCE(SUM(reach_count), 0) as total_reach,
           COALESCE(SUM(likes_count + comments_count + shares_count), 0) as total_engagement
    FROM posts
    WHERE author_id = ? AND status = 'published'
    GROUP BY media_type
    ORDER BY total_impressions DESC
  `).all(uid);

  const demographics = db.prepare(`
    SELECT country, COUNT(*) as user_count
    FROM users
    WHERE account_status = 'active'
    GROUP BY country
    ORDER BY user_count DESC
  `).all();

  const audienceCities = db.prepare(`
    SELECT COALESCE(NULLIF(city, ''), country) as location_label, COUNT(*) as user_count
    FROM users
    WHERE account_status = 'active'
    GROUP BY location_label
    ORDER BY user_count DESC
    LIMIT 8
  `).all();

  const activeSubscribersCount = (db.prepare(`
    SELECT COUNT(*) as c FROM subscriptions WHERE creator_id = ? AND status = 'active'
  `).get(uid) as { c: number }).c;

  const giftStats = db.prepare(`
    SELECT COUNT(*) as gifts_count, COALESCE(SUM(stars_spent), 0) as stars_total, COALESCE(SUM(creator_net), 0) as net_usd
    FROM gift_transactions
    WHERE creator_id = ? AND status = 'completed'
  `).get(uid) as any;

  const newFollowers = Math.max(0, Math.round((user?.followers_count || 0) * (range === 'daily' ? 0.01 : range === 'weekly' ? 0.04 : 0.12)));

  res.json({
    range,
    professionalProfile: prof || null,
    kpis: {
      totalFollowers: user?.followers_count || 0,
      totalFollowing: user?.following_count || 0,
      profileVisits: user?.profile_visits || 0,
      totalReach: postAgg?.total_reach || 0,
      totalImpressions: postAgg?.total_impressions || 0,
      postEngagement: postAgg?.post_engagement || 0,
      videoViews: postAgg?.video_views || 0,
      watchTimeMinutes: Math.floor((postAgg?.watch_time_seconds || 0) / 60),
      newFollowers,
      estimatedEarnings: earnings?.lifetime_earnings || 0,
      monthlyRevenue: Number(((earnings?.available_balance || 0) + (earnings?.pending_balance || 0)).toFixed(2)),
      activeSubscribersCount,
      giftsReceivedCount: giftStats?.gifts_count || 0,
      giftsStarsReceived: giftStats?.stars_total || 0,
    },
    chartSeries: chartRows,
    topPosts,
    mediaBreakdown,
    demographics,
    audienceCities,
  });
});

// ============================================================================
// 4. MONETIZATION CENTER & AUTOMATIC ELIGIBILITY ENGINE
// ============================================================================

app.get('/api/monetization/overview', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const programs = db.prepare(`SELECT * FROM monetization_programs ORDER BY is_optional ASC, title_en ASC`).all() as any[];
  const applications = db.prepare(`SELECT * FROM creator_applications WHERE user_id = ?`).all(uid) as any[];
  const earningsRow = db.prepare(`SELECT lifetime_earnings, paid_balance FROM creator_earnings WHERE user_id = ?`).get(uid) as any;
  const payoutAccountsCount = (db.prepare(`SELECT COUNT(*) as c FROM payout_accounts WHERE user_id = ? AND verification_status = 'verified'`).get(uid) as any).c;
  const processingPayouts = (db.prepare(`SELECT COUNT(*) as c FROM payout_requests WHERE user_id = ? AND status IN ('Pending','Under Review','Approved','Processing')`).get(uid) as any).c;
  const paidPayouts = (db.prepare(`SELECT COUNT(*) as c FROM payout_records WHERE user_id = ?`).get(uid) as any).c;

  const evaluations = programs.map((p) => {
    const appRow = applications.find((a) => a.program_key === p.program_key) || null;
    const evalResult = evaluateCreatorEligibility(uid, p.program_key);
    return {
      program: {
        ...p,
        allowed_countries: JSON.parse(p.allowed_countries_json || '[]'),
      },
      application: appRow,
      eligibility: evalResult,
    };
  });
  res.json({
    programs: evaluations,
    workflowProgress: {
      paymentVerified: payoutAccountsCount > 0,
      hasEarnings: Number(earningsRow?.lifetime_earnings || 0) > 0,
      hasWithdrawalOrProcessing: processingPayouts > 0 || paidPayouts > 0,
      hasConfirmedPayout: paidPayouts > 0,
    },
  });
});

app.post('/api/monetization/apply', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { programKey } = req.body || {};
  const program = db.prepare(`SELECT * FROM monetization_programs WHERE program_key = ?`).get(programKey) as any;
  if (!program) return res.status(404).json({ error: 'Monetization program not found.' });

  const evaluation = evaluateCreatorEligibility(uid, programKey);
  const nextStatus = evaluation.overallEligible ? 'Under Review' : 'Not Eligible';
  const workflowStage = evaluation.overallEligible ? 'Admin Review Queue' : 'Automatic Eligibility Check';
  const rejectionReason = evaluation.overallEligible ? null : evaluation.reasons.join(' ');

  const existing = db.prepare(`SELECT * FROM creator_applications WHERE user_id = ? AND program_key = ?`).get(uid, programKey) as any;
  if (existing && existing.eligibility_status === 'Approved') {
    return res.json({ application: existing, evaluation });
  }

  if (!existing) {
    db.prepare(`
      INSERT INTO creator_applications (id, user_id, program_key, eligibility_status, workflow_stage, rejection_reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), uid, programKey, nextStatus, workflowStage, rejectionReason);
  } else {
    db.prepare(`
      UPDATE creator_applications
      SET eligibility_status = ?, workflow_stage = ?, rejection_reason = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, workflowStage, rejectionReason, existing.id);
  }

  const application = db.prepare(`SELECT * FROM creator_applications WHERE user_id = ? AND program_key = ?`).get(uid, programKey);
  res.json({ application, evaluation });
});

app.post('/api/monetization/appeal', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { programKey, appealText } = req.body || {};
  if (!appealText || String(appealText).trim().length < 10) {
    return res.status(400).json({ error: 'Please explain your appeal (minimum 10 characters).' });
  }
  const appRow = db.prepare(`SELECT * FROM creator_applications WHERE user_id = ? AND program_key = ?`).get(uid, programKey) as any;
  if (!appRow) return res.status(404).json({ error: 'Application not found.' });

  db.prepare(`
    UPDATE creator_applications
    SET appeal_text = ?, appeal_status = 'submitted', eligibility_status = 'Under Review', workflow_stage = 'Admin Review Queue', updated_at = datetime('now')
    WHERE id = ?
  `).run(String(appealText).trim().slice(0, 2000), appRow.id);

  res.json({ application: db.prepare(`SELECT * FROM creator_applications WHERE id = ?`).get(appRow.id) });
});

// ============================================================================
// 5. SUBSCRIPTIONS, STARS & VIRTUAL GIFTS
// ============================================================================

app.get('/api/creators', optionalAuth, (req: AuthedRequest, res) => {
  const viewerId = req.currentUser?.id || null;
  const creators = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.avatar_url, u.bio, u.country, u.is_verified, u.followers_count,
           pp.category, pp.headline, pp.subscription_price_usd, pp.subscription_enabled, pp.gifts_enabled
    FROM users u
    JOIN professional_profiles pp ON pp.user_id = u.id
    WHERE pp.is_active = 1
    ORDER BY u.followers_count DESC
  `).all() as any[];

  const mySubs = viewerId
    ? (db.prepare(`SELECT * FROM subscriptions WHERE subscriber_id = ?`).all(viewerId) as any[])
    : [];

  res.json({
    creators: creators.map((c) => ({
      ...c,
      mySubscription: mySubs.find((s) => s.creator_id === c.id) || null,
    })),
  });
});

app.post('/api/subscriptions/checkout', requireAuth, rateLimit('sub_checkout', 10, 60_000), (req: AuthedRequest, res) => {
  const subscriberId = req.currentUser!.id;
  const { creatorId, providerKey, idempotencyKey } = req.body || {};
  if (!creatorId || creatorId === subscriberId) {
    return res.status(400).json({ error: 'Valid creator selection required.' });
  }
  const idem = String(idempotencyKey || `sub_${subscriberId}_${creatorId}_${Date.now()}`);
  const dup = db.prepare(`SELECT * FROM subscription_payments WHERE idempotency_key = ?`).get(idem);
  if (dup) return res.json({ duplicate: true, payment: dup });

  const prof = db.prepare(`SELECT * FROM professional_profiles WHERE user_id = ? AND subscription_enabled = 1`).get(creatorId) as any;
  if (!prof) {
    return res.status(400).json({ error: 'This creator is not yet approved for Creator Subscriptions.' });
  }
  const price = Number(prof.subscription_price_usd);
  const provider = ['stripe', 'paypal', 'bkash', 'nagad'].includes(providerKey) ? providerKey : 'stripe';
  const providerRef = `TEST_${provider.toUpperCase()}_${crypto.randomBytes(5).toString('hex')}`;
  const periodStart = new Date().toISOString();
  const periodEnd = new Date(Date.now() + 30 * 86400000).toISOString();

  const runTx = db.transaction(() => {
    db.prepare(`
      INSERT INTO subscriptions (id, subscriber_id, creator_id, monthly_price_usd, status, badge_label, current_period_start, current_period_end, auto_renew)
      VALUES (?, ?, ?, ?, 'active', 'Creator Supporter', ?, ?, 1)
      ON CONFLICT(subscriber_id, creator_id) DO UPDATE SET
        monthly_price_usd = excluded.monthly_price_usd,
        status = 'active',
        current_period_start = excluded.current_period_start,
        current_period_end = excluded.current_period_end,
        auto_renew = 1,
        updated_at = datetime('now')
    `).run(crypto.randomUUID(), subscriberId, creatorId, price, periodStart, periodEnd);

    const sub = db.prepare(`SELECT * FROM subscriptions WHERE subscriber_id = ? AND creator_id = ?`).get(subscriberId, creatorId) as any;

    db.prepare(`
      INSERT INTO subscription_payments (id, subscription_id, subscriber_id, creator_id, amount, currency, provider_key, provider_reference, idempotency_key, status, is_test_mode)
      VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, ?, 'confirmed', 1)
    `).run(crypto.randomUUID(), sub.id, subscriberId, creatorId, price, provider, providerRef, idem);

    return sub;
  });

  const subscription = runTx();
  const ledgerResult = recordBalancedRevenue({
    creatorUserId: creatorId,
    programKey: 'creator_subscriptions',
    transactionType: 'subscription_earning',
    grossAmount: price,
    referenceId: subscription.id,
    providerReference: providerRef,
    idempotencyKey: `sub_rev:${idem}`,
    metadata: { subscriberId, provider, mode: 'test_sandbox' },
  });

  res.status(201).json({ subscription, ledgerResult, isTestMode: true });
});

app.post('/api/subscriptions/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
  const sub = db.prepare(`SELECT * FROM subscriptions WHERE id = ? AND subscriber_id = ?`).get(req.params.id, req.currentUser!.id) as any;
  if (!sub) return res.status(404).json({ error: 'Subscription not found.' });
  db.prepare(`UPDATE subscriptions SET auto_renew = 0, status = 'cancelled', updated_at = datetime('now') WHERE id = ?`).run(sub.id);
  res.json({ subscription: db.prepare(`SELECT * FROM subscriptions WHERE id = ?`).get(sub.id) });
});

app.post('/api/subscriptions/:id/renew', requireAuth, (req: AuthedRequest, res) => {
  const sub = db.prepare(`SELECT * FROM subscriptions WHERE id = ? AND subscriber_id = ?`).get(req.params.id, req.currentUser!.id) as any;
  if (!sub) return res.status(404).json({ error: 'Subscription not found.' });
  const simulateFailure = Boolean(req.body?.simulateFailure);
  const idem = String(req.body?.idempotencyKey || `renew_${sub.id}_${Date.now()}`);
  const providerRef = `TEST_RENEW_${crypto.randomBytes(5).toString('hex')}`;

  if (simulateFailure) {
    db.transaction(() => {
      db.prepare(`UPDATE subscriptions SET status = 'past_due', updated_at = datetime('now') WHERE id = ?`).run(sub.id);
      db.prepare(`
        INSERT INTO subscription_payments (id, subscription_id, subscriber_id, creator_id, amount, currency, provider_key, provider_reference, idempotency_key, status, is_test_mode)
        VALUES (?, ?, ?, ?, ?, 'USD', 'stripe', ?, ?, 'failed', 1)
      `).run(crypto.randomUUID(), sub.id, sub.subscriber_id, sub.creator_id, sub.monthly_price_usd, providerRef, idem);
    })();
    return res.status(402).json({ error: 'Test payment failed; subscription moved to past_due and exclusive content locked.', subscription: db.prepare(`SELECT * FROM subscriptions WHERE id = ?`).get(sub.id) });
  }

  const nextEnd = new Date(Date.now() + 30 * 86400000).toISOString();
  db.transaction(() => {
    db.prepare(`UPDATE subscriptions SET status = 'active', auto_renew = 1, current_period_end = ?, updated_at = datetime('now') WHERE id = ?`).run(nextEnd, sub.id);
    db.prepare(`
      INSERT INTO subscription_payments (id, subscription_id, subscriber_id, creator_id, amount, currency, provider_key, provider_reference, idempotency_key, status, is_test_mode)
      VALUES (?, ?, ?, ?, ?, 'USD', 'stripe', ?, ?, 'confirmed', 1)
    `).run(crypto.randomUUID(), sub.id, sub.subscriber_id, sub.creator_id, sub.monthly_price_usd, providerRef, idem);
  })();

  recordBalancedRevenue({
    creatorUserId: sub.creator_id,
    programKey: 'creator_subscriptions',
    transactionType: 'subscription_earning',
    grossAmount: sub.monthly_price_usd,
    referenceId: sub.id,
    providerReference: providerRef,
    idempotencyKey: `sub_renew:${idem}`,
  });

  res.json({ subscription: db.prepare(`SELECT * FROM subscriptions WHERE id = ?`).get(sub.id) });
});

app.get('/api/subscriptions/history', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const payments = db.prepare(`
    SELECT sp.*, cu.full_name as creator_name, su.full_name as subscriber_name
    FROM subscription_payments sp
    JOIN users cu ON cu.id = sp.creator_id
    JOIN users su ON su.id = sp.subscriber_id
    WHERE sp.subscriber_id = ? OR sp.creator_id = ?
    ORDER BY sp.created_at DESC
    LIMIT 40
  `).all(uid, uid);

  const mySubscribers = db.prepare(`
    SELECT s.*, u.full_name as subscriber_name, u.username as subscriber_username, u.avatar_url as subscriber_avatar, u.is_verified as subscriber_verified, u.country as subscriber_country
    FROM subscriptions s
    JOIN users u ON u.id = s.subscriber_id
    WHERE s.creator_id = ?
    ORDER BY s.updated_at DESC
  `).all(uid) as any[];

  const mySupporting = db.prepare(`
    SELECT s.*, u.full_name as creator_name, u.username as creator_username, u.avatar_url as creator_avatar, u.is_verified as creator_verified
    FROM subscriptions s
    JOIN users u ON u.id = s.creator_id
    WHERE s.subscriber_id = ?
    ORDER BY s.updated_at DESC
  `).all(uid) as any[];

  const activeSubscribers = mySubscribers.filter((s) => s.status === 'active').length;
  const monthlyRecurringRevenue = Number(
    mySubscribers
      .filter((s) => s.status === 'active')
      .reduce((acc, s) => acc + Number(s.monthly_price_usd || 0) * 0.7, 0)
      .toFixed(2)
  );

  res.json({
    payments,
    mySubscribers,
    mySupporting,
    summary: {
      activeSubscribers,
      monthlyRecurringRevenue,
      supportingCount: mySupporting.filter((s) => s.status === 'active').length,
    },
  });
});

app.get('/api/brand-collaborations', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const rows = db.prepare(`SELECT * FROM brand_collaborations WHERE creator_id = ? ORDER BY created_at DESC`).all(uid);
  res.json({ collaborations: rows });
});

app.post('/api/brand-collaborations', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { brandName, campaignTitle, budgetUsd } = req.body || {};
  if (!brandName || !campaignTitle) return res.status(400).json({ error: 'Brand and campaign title required.' });
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO brand_collaborations (id, creator_id, brand_name, campaign_title, budget_usd) VALUES (?, ?, ?, ?, ?)`).run(
    id, uid, String(brandName).trim(), String(campaignTitle).trim(), Math.max(50, Number(budgetUsd || 250))
  );
  res.status(201).json({ collaboration: db.prepare(`SELECT * FROM brand_collaborations WHERE id = ?`).get(id) });
});

app.get('/api/gifts/catalog', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const gifts = db.prepare(`SELECT * FROM virtual_gifts WHERE is_active = 1 ORDER BY star_cost ASC`).all();
  const history = db.prepare(`
    SELECT gt.*, vg.name_en, vg.name_bn, su.full_name as sender_name, cu.full_name as creator_name
    FROM gift_transactions gt
    JOIN virtual_gifts vg ON vg.id = gt.gift_id
    JOIN users su ON su.id = gt.sender_id
    JOIN users cu ON cu.id = gt.creator_id
    WHERE gt.sender_id = ? OR gt.creator_id = ?
    ORDER BY gt.created_at DESC
    LIMIT 30
  `).all(uid, uid);
  const user = db.prepare(`SELECT star_balance FROM users WHERE id = ?`).get(uid) as { star_balance: number };
  res.json({ starBalance: user.star_balance, gifts, history });
});

app.post('/api/stars/purchase', requireAuth, rateLimit('stars_buy', 10, 60_000), (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const stars = Math.min(10000, Math.max(100, Number(req.body?.stars || 500)));
  const usdCost = Number((stars * 0.01).toFixed(2));
  const idem = String(req.body?.idempotencyKey || `stars_${uid}_${Date.now()}`);

  const dup = db.prepare(`SELECT id FROM financial_ledger WHERE idempotency_key = ?`).get(idem);
  if (dup) return res.json({ duplicate: true });

  const txId = `tx_stars_${crypto.randomBytes(6).toString('hex')}`;
  const providerRef = `TEST_STARS_${crypto.randomBytes(5).toString('hex')}`;

  db.transaction(() => {
    db.prepare(`UPDATE users SET star_balance = star_balance + ?, updated_at = datetime('now') WHERE id = ?`).run(stars, uid);
    db.prepare(`
      INSERT INTO financial_ledger (
        id, transaction_id, user_id, entry_direction, account_bucket, transaction_type,
        gross_amount, amount, currency, reference_id, provider_reference, idempotency_key, status, is_test_mode, metadata_json
      ) VALUES (?, ?, ?, 'debit', 'user_payment', 'star_purchase', ?, ?, 'USD', ?, ?, ?, 'confirmed', 1, ?)
    `).run(crypto.randomUUID(), txId, uid, usdCost, usdCost, txId, providerRef, idem, JSON.stringify({ starsPurchased: stars, mode: 'test_sandbox' }));
  })();

  const updated = db.prepare(`SELECT star_balance FROM users WHERE id = ?`).get(uid) as { star_balance: number };
  res.status(201).json({ starBalance: updated.star_balance, usdCost, isTestMode: true });
});

app.post('/api/gifts/send', requireAuth, rateLimit('gift_send', 15, 60_000), (req: AuthedRequest, res) => {
  const senderId = req.currentUser!.id;
  const { creatorId, giftId, postId, idempotencyKey } = req.body || {};
  if (!creatorId || !giftId) return res.status(400).json({ error: 'Creator and gift selection required.' });
  if (creatorId === senderId) return res.status(400).json({ error: 'You cannot send virtual gifts to yourself.' });

  const idem = String(idempotencyKey || `gift_${senderId}_${creatorId}_${giftId}_${Date.now()}`);
  const dup = db.prepare(`SELECT * FROM gift_transactions WHERE idempotency_key = ?`).get(idem);
  if (dup) return res.json({ duplicate: true, transaction: dup });

  const prof = db.prepare(`SELECT * FROM professional_profiles WHERE user_id = ? AND gifts_enabled = 1`).get(creatorId);
  if (!prof) return res.status(400).json({ error: 'Creator is not enabled for Stars & Virtual Gifts.' });

  const gift = db.prepare(`SELECT * FROM virtual_gifts WHERE id = ? AND is_active = 1`).get(giftId) as any;
  if (!gift) return res.status(404).json({ error: 'Gift not found.' });

  // Fraud check: burst transfers (>5 gifts in 15s)
  const recentBurst = db.prepare(`
    SELECT COUNT(*) as cnt FROM gift_transactions
    WHERE sender_id = ? AND created_at >= datetime('now', '-15 seconds')
  `).get(senderId) as { cnt: number };
  if (recentBurst.cnt >= 5) {
    return res.status(429).json({ error: 'Gift velocity limit triggered for fraud protection. Please wait 15 seconds.' });
  }

  const sender = db.prepare(`SELECT star_balance FROM users WHERE id = ?`).get(senderId) as { star_balance: number };
  if (sender.star_balance < gift.star_cost) {
    return res.status(400).json({ error: `Insufficient Stars. Need ${gift.star_cost}, available ${sender.star_balance}.` });
  }

  // Deduct stars first atomically
  db.prepare(`UPDATE users SET star_balance = star_balance - ? WHERE id = ? AND star_balance >= ?`).run(gift.star_cost, senderId, gift.star_cost);

  const ledger = recordBalancedRevenue({
    creatorUserId: creatorId,
    programKey: 'stars_virtual_gifts',
    transactionType: 'gift_earning',
    grossAmount: gift.usd_value,
    referenceId: postId || creatorId,
    providerReference: `STARS_${gift.gift_key}`,
    idempotencyKey: `gift_rev:${idem}`,
    metadata: { senderId, giftKey: gift.gift_key, starsSpent: gift.star_cost },
  });

  const gtId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO gift_transactions (id, sender_id, creator_id, post_id, gift_id, stars_spent, usd_gross, creator_net, platform_share, idempotency_key, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed')
  `).run(gtId, senderId, creatorId, postId || null, gift.id, gift.star_cost, gift.usd_value, ledger.creatorNet || 0, ledger.platformShare || 0, idem);

  const updated = db.prepare(`SELECT star_balance FROM users WHERE id = ?`).get(senderId) as { star_balance: number };
  res.status(201).json({ starBalance: updated.star_balance, giftTransactionId: gtId, ledger });
});

// ============================================================================
// 6. EARNINGS, PAYOUT ACCOUNTS, WITHDRAWALS & SIGNED WEBHOOKS
// ============================================================================

app.get('/api/earnings', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  ensureCreatorEarningsRow(uid);
  const earnings = db.prepare(`SELECT * FROM creator_earnings WHERE user_id = ?`).get(uid);
  const ledger = db.prepare(`
    SELECT * FROM financial_ledger
    WHERE user_id = ? AND account_bucket IN ('creator_available','creator_pending','creator_paid','user_payment','refund_reserve')
    ORDER BY created_at DESC
    LIMIT 60
  `).all(uid);
  const payoutAccounts = db.prepare(`SELECT * FROM payout_accounts WHERE user_id = ? ORDER BY created_at DESC`).all(uid);
  const payoutRequests = db.prepare(`
    SELECT pr.*, pa.provider_key, pa.account_identifier_masked
    FROM payout_requests pr
    JOIN payout_accounts pa ON pa.id = pr.payout_account_id
    WHERE pr.user_id = ?
    ORDER BY pr.created_at DESC
  `).all(uid);
  const payoutRecords = db.prepare(`SELECT * FROM payout_records WHERE user_id = ? ORDER BY paid_at DESC`).all(uid);
  const providers = getPaymentProviders();
  const minWithdrawal = getSettingValue('min_withdrawal_usd', 25.0);

  res.json({
    earnings,
    ledger,
    payoutAccounts,
    payoutRequests,
    payoutRecords,
    providers,
    minWithdrawalUsd: minWithdrawal,
    userCountry: req.currentUser!.country,
  });
});

app.post('/api/payout-accounts', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { providerKey, country, currency, accountHolderName, accountIdentifier, routingCode } = req.body || {};
  const targetCountry = String(country || req.currentUser!.country || 'US').toUpperCase();
  if (!isProviderAvailableInCountry(providerKey, targetCountry)) {
    return res.status(400).json({
      error: `Payment provider "${providerKey}" is not legally/technically available for country ${targetCountry}.`,
    });
  }
  if (!accountHolderName || !accountIdentifier || String(accountIdentifier).trim().length < 4) {
    return res.status(400).json({ error: 'Account holder name and account identifier are required.' });
  }
  const raw = String(accountIdentifier).trim();
  const masked = raw.length > 4 ? `****${raw.slice(-4)}` : `****${raw}`;
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO payout_accounts (id, user_id, provider_key, country, currency, account_holder_name, account_identifier_masked, routing_or_bank_code, verification_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'verified')
  `).run(id, uid, providerKey, targetCountry, currency || (targetCountry === 'BD' ? 'BDT' : 'USD'), String(accountHolderName).trim(), masked, routingCode || null);

  res.status(201).json({ payoutAccount: db.prepare(`SELECT * FROM payout_accounts WHERE id = ?`).get(id) });
});

app.post('/api/payout-requests', requireAuth, rateLimit('payout_req', 5, 60_000), (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { payoutAccountId, amount, idempotencyKey } = req.body || {};
  const reqAmount = Number(Number(amount).toFixed(2));
  const minWithdrawal = getSettingValue('min_withdrawal_usd', 25.0);

  if (!Number.isFinite(reqAmount) || reqAmount < minWithdrawal) {
    return res.status(400).json({ error: `Minimum withdrawal amount is $${minWithdrawal.toFixed(2)}.` });
  }

  const idem = String(idempotencyKey || `po_${uid}_${Date.now()}`);
  const dup = db.prepare(`SELECT * FROM payout_requests WHERE idempotency_key = ?`).get(idem);
  if (dup) return res.json({ duplicate: true, payoutRequest: dup });

  const account = db.prepare(`SELECT * FROM payout_accounts WHERE id = ? AND user_id = ?`).get(payoutAccountId, uid) as any;
  if (!account) return res.status(404).json({ error: 'Payout account not found.' });
  if (account.verification_status !== 'verified') {
    return res.status(400).json({ error: 'Payout account must be verified before requesting a withdrawal.' });
  }

  const prId = `po_req_${crypto.randomBytes(6).toString('hex')}`;
  try {
    db.transaction(() => {
      const earnings = db.prepare(`SELECT available_balance FROM creator_earnings WHERE user_id = ?`).get(uid) as any;
      if (!earnings || earnings.available_balance < reqAmount) {
        throw new Error('INSUFFICIENT_BALANCE');
      }
      db.prepare(`
        UPDATE creator_earnings
        SET available_balance = ROUND(available_balance - ?, 2),
            approved_balance = ROUND(approved_balance + ?, 2),
            updated_at = datetime('now')
        WHERE user_id = ?
      `).run(reqAmount, reqAmount, uid);

      db.prepare(`
        INSERT INTO payout_requests (id, user_id, payout_account_id, amount, currency, provider_key, status, idempotency_key)
        VALUES (?, ?, ?, ?, 'USD', ?, 'Pending', ?)
      `).run(prId, uid, account.id, reqAmount, account.provider_key, idem);

      const txId = `tx_hold_${crypto.randomBytes(6).toString('hex')}`;
      db.prepare(`
        INSERT INTO financial_ledger (
          id, transaction_id, user_id, entry_direction, account_bucket, transaction_type,
          gross_amount, amount, currency, reference_id, provider_reference, idempotency_key, status, is_test_mode
        ) VALUES (?, ?, ?, 'debit', 'creator_available', 'payout_hold', ?, ?, 'USD', ?, ?, ?, 'pending', 1)
      `).run(crypto.randomUUID(), txId, uid, reqAmount, reqAmount, prId, account.provider_key, `hold:${idem}`);
    })();
  } catch (err: any) {
    if (err.message === 'INSUFFICIENT_BALANCE') {
      return res.status(400).json({ error: 'Insufficient available balance.' });
    }
    throw err;
  }

  res.status(201).json({ payoutRequest: db.prepare(`SELECT * FROM payout_requests WHERE id = ?`).get(prId) });
});

// Signed Payment Webhook Receiver (duplicate event protection + HMAC verification)
app.post('/api/webhooks/payment', (req, res) => {
  const sig = String(req.headers['x-freebook-signature'] || '');
  const rawBody = JSON.stringify(req.body || {});
  const validSig = verifyWebhookSignature(rawBody, sig);

  const eventId = String(req.body?.eventId || '');
  const providerKey = String(req.body?.providerKey || 'stripe');
  const eventType = String(req.body?.eventType || '');

  if (!validSig) {
    db.prepare(`
      INSERT OR IGNORE INTO payment_webhooks (id, event_id, provider_key, event_type, signature_verified, payload_json, processing_status)
      VALUES (?, ?, ?, ?, 0, ?, 'rejected_signature')
    `).run(crypto.randomUUID(), eventId || `invalid_${Date.now()}`, providerKey, eventType, rawBody);
    return res.status(401).json({ error: 'Invalid webhook HMAC signature.' });
  }

  const existing = db.prepare(`SELECT id FROM payment_webhooks WHERE event_id = ?`).get(eventId);
  if (existing) {
    return res.status(200).json({ status: 'ignored_duplicate', eventId });
  }

  db.prepare(`
    INSERT INTO payment_webhooks (id, event_id, provider_key, event_type, signature_verified, payload_json, processing_status)
    VALUES (?, ?, ?, ?, 1, ?, 'processed')
  `).run(crypto.randomUUID(), eventId, providerKey, eventType, rawBody);

  res.json({ status: 'processed', eventId });
});

// ============================================================================
// 7. ADS MANAGER & BUSINESS SUITE & PAGE ANALYTICS
// ============================================================================

app.get('/api/ads/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  let adAccount = db.prepare(`SELECT * FROM ad_accounts WHERE owner_user_id = ?`).get(uid) as any;
  if (!adAccount) {
    const id = `ad_acc_${crypto.randomBytes(5).toString('hex')}`;
    db.prepare(`
      INSERT INTO ad_accounts (id, owner_user_id, account_name, currency, billing_verified, prepaid_balance, status)
      VALUES (?, ?, ?, 'USD', 0, 0, 'pending_billing')
    `).run(id, uid, `${req.currentUser!.full_name} Ads`);
    adAccount = db.prepare(`SELECT * FROM ad_accounts WHERE id = ?`).get(id);
  }

  const campaigns = db.prepare(`
    SELECT c.*, cr.media_type, cr.media_url, cr.primary_text, cr.headline, cr.destination_url, cr.call_to_action,
           (SELECT COUNT(*) FROM ad_impressions i WHERE i.campaign_id = c.id AND i.is_valid = 1) as impressions,
           (SELECT COUNT(*) FROM ad_clicks k WHERE k.campaign_id = c.id AND k.is_valid = 1) as clicks
    FROM ad_campaigns c
    LEFT JOIN ad_creatives cr ON cr.campaign_id = c.id
    WHERE c.advertiser_user_id = ?
    ORDER BY c.created_at DESC
  `).all(uid) as any[];

  const totalImpressions = campaigns.reduce((acc, c) => acc + Number(c.impressions || 0), 0);
  const totalClicks = campaigns.reduce((acc, c) => acc + Number(c.clicks || 0), 0);
  const totalSpend = Number(campaigns.reduce((acc, c) => acc + Number(c.spent_amount || 0), 0).toFixed(2));
  const avgCtr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;
  const activeCampaigns = campaigns.filter((c) => c.status === 'Active').length;

  const impByDate = db.prepare(`
    SELECT substr(i.created_at, 1, 10) as metric_date, COUNT(*) as impressions
    FROM ad_impressions i
    JOIN ad_campaigns c ON c.id = i.campaign_id
    WHERE c.advertiser_user_id = ? AND i.is_valid = 1
    GROUP BY metric_date
    ORDER BY metric_date ASC
    LIMIT 14
  `).all(uid) as { metric_date: string; impressions: number }[];

  const clicksByDate = db.prepare(`
    SELECT substr(k.created_at, 1, 10) as metric_date, COUNT(*) as clicks
    FROM ad_clicks k
    JOIN ad_campaigns c ON c.id = k.campaign_id
    WHERE c.advertiser_user_id = ? AND k.is_valid = 1
    GROUP BY metric_date
  `).all(uid) as { metric_date: string; clicks: number }[];

  const clicksMap = new Map(clicksByDate.map((r) => [r.metric_date, r.clicks]));
  const dailySeries = impByDate.map((row) => ({
    label: row.metric_date,
    value: row.impressions,
    secondary: clicksMap.get(row.metric_date) || 0,
  }));

  res.json({
    adAccount,
    campaigns,
    adMetrics: {
      totalImpressions,
      totalClicks,
      avgCtr,
      totalSpend,
      activeCampaigns,
      dailySeries,
    },
  });
});

app.post('/api/ads/fund', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const amount = Math.min(10000, Math.max(10, Number(req.body?.amount || 100)));
  const acc = db.prepare(`SELECT * FROM ad_accounts WHERE owner_user_id = ?`).get(uid) as any;
  if (!acc) return res.status(404).json({ error: 'Ad account not found.' });

  db.prepare(`
    UPDATE ad_accounts
    SET prepaid_balance = ROUND(prepaid_balance + ?, 2), billing_verified = 1, status = 'active'
    WHERE id = ?
  `).run(amount, acc.id);

  res.json({ adAccount: db.prepare(`SELECT * FROM ad_accounts WHERE id = ?`).get(acc.id), isTestMode: true });
});

app.post('/api/ads/campaigns', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const acc = db.prepare(`SELECT * FROM ad_accounts WHERE owner_user_id = ?`).get(uid) as any;
  if (!acc) return res.status(404).json({ error: 'Ad account not found.' });

  const {
    campaignName,
    objective,
    countries,
    languages,
    ageMin,
    ageMax,
    interests,
    budgetType,
    budgetAmount,
    startDate,
    endDate,
    mediaType,
    mediaUrl,
    primaryText,
    headline,
    destinationUrl,
    callToAction,
    submitForReview,
  } = req.body || {};

  if (!campaignName || !headline || !primaryText || !destinationUrl) {
    return res.status(400).json({ error: 'Campaign name, headline, primary text, and destination URL are required.' });
  }
  const safeDest = sanitizeSafeUrl(String(destinationUrl));
  if (!safeDest) {
    return res.status(400).json({ error: 'Invalid destination URL. Only http/https links are permitted.' });
  }
  const safeMedia = mediaUrl ? sanitizeSafeUrl(String(mediaUrl)) : '/src/assets/images/ad_creative_tech_1796709435449.jpg';
  if (!safeMedia) {
    return res.status(400).json({ error: 'Invalid creative media URL.' });
  }

  const campId = `camp_${crypto.randomBytes(6).toString('hex')}`;
  const status = submitForReview ? 'Pending Review' : 'Draft';

  db.transaction(() => {
    db.prepare(`
      INSERT INTO ad_campaigns (
        id, ad_account_id, advertiser_user_id, campaign_name, objective,
        target_countries_json, target_languages_json, age_min, age_max, interests_json,
        budget_type, budget_amount, start_date, end_date, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      campId,
      acc.id,
      uid,
      String(campaignName).trim(),
      objective || 'website_traffic',
      JSON.stringify(Array.isArray(countries) && countries.length ? countries : ['US', 'BD']),
      JSON.stringify(Array.isArray(languages) && languages.length ? languages : ['en', 'bn']),
      Math.max(18, Number(ageMin || 18)),
      Math.min(80, Number(ageMax || 65)),
      JSON.stringify(Array.isArray(interests) && interests.length ? interests : ['creators']),
      budgetType === 'lifetime' ? 'lifetime' : 'daily',
      Math.max(5, Number(budgetAmount || 25)),
      startDate || new Date().toISOString().slice(0, 10),
      endDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      status
    );

    db.prepare(`
      INSERT INTO ad_creatives (id, campaign_id, media_type, media_url, primary_text, headline, destination_url, call_to_action)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      campId,
      mediaType === 'video' ? 'video' : 'image',
      safeMedia,
      String(primaryText).trim(),
      String(headline).trim(),
      safeDest,
      String(callToAction || 'Learn More')
    );
  })();

  res.status(201).json({ campaign: db.prepare(`SELECT * FROM ad_campaigns WHERE id = ?`).get(campId) });
});

app.patch('/api/ads/campaigns/:id/status', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const camp = db.prepare(`SELECT * FROM ad_campaigns WHERE id = ? AND advertiser_user_id = ?`).get(req.params.id, uid) as any;
  if (!camp) return res.status(404).json({ error: 'Campaign not found.' });

  const requested = String(req.body?.status || '');
  // Advertisers can only submit Draft -> Pending Review, or toggle Active <-> Paused
  if (requested === 'Pending Review' && camp.status === 'Draft') {
    db.prepare(`UPDATE ad_campaigns SET status = 'Pending Review', updated_at = datetime('now') WHERE id = ?`).run(camp.id);
  } else if (requested === 'Paused' && camp.status === 'Active') {
    db.prepare(`UPDATE ad_campaigns SET status = 'Paused', updated_at = datetime('now') WHERE id = ?`).run(camp.id);
  } else if (requested === 'Active' && camp.status === 'Paused') {
    db.prepare(`UPDATE ad_campaigns SET status = 'Active', updated_at = datetime('now') WHERE id = ?`).run(camp.id);
  } else {
    return res.status(403).json({ error: 'Ad campaigns require Admin review before activation.' });
  }

  res.json({ campaign: db.prepare(`SELECT * FROM ad_campaigns WHERE id = ?`).get(camp.id) });
});

app.post('/api/ads/track', optionalAuth, (req: AuthedRequest, res) => {
  const { campaignId, eventType, creatorHostId, postId } = req.body || {};
  const camp = db.prepare(`SELECT * FROM ad_campaigns WHERE id = ? AND status = 'Active'`).get(campaignId) as any;
  if (!camp) return res.status(404).json({ error: 'Active campaign not found.' });

  const acc = db.prepare(`SELECT * FROM ad_accounts WHERE id = ?`).get(camp.ad_account_id) as any;
  if (!acc || !acc.billing_verified || acc.prepaid_balance < 0.5 || camp.spent_amount >= camp.budget_amount) {
    return res.status(400).json({ error: 'Campaign budget or billing exhausted.' });
  }

  const ipHash = crypto.createHash('sha256').update(String(req.ip || 'local')).digest('hex').slice(0, 16);
  const viewerId = req.currentUser?.id || null;

  // Invalid traffic protection: deduplicate clicks within 30s
  if (eventType === 'click') {
    const recentClick = db.prepare(`
      SELECT id FROM ad_clicks
      WHERE campaign_id = ? AND ip_hash = ? AND created_at >= datetime('now', '-30 seconds')
    `).get(camp.id, ipHash);
    if (recentClick) {
      db.prepare(`INSERT INTO ad_clicks (id, campaign_id, viewer_user_id, cpc_charge, is_valid, ip_hash) VALUES (?, ?, ?, 0, 0, ?)`).run(
        crypto.randomUUID(), camp.id, viewerId, ipHash
      );
      return res.json({ valid: false, reason: 'Duplicate traffic filtered' });
    }
    const charge = 0.45;
    db.transaction(() => {
      db.prepare(`INSERT INTO ad_clicks (id, campaign_id, viewer_user_id, cpc_charge, is_valid, ip_hash) VALUES (?, ?, ?, ?, 1, ?)`).run(
        crypto.randomUUID(), camp.id, viewerId, charge, ipHash
      );
      db.prepare(`UPDATE ad_campaigns SET spent_amount = ROUND(spent_amount + ?, 2) WHERE id = ?`).run(charge, camp.id);
      db.prepare(`UPDATE ad_accounts SET prepaid_balance = MAX(0, ROUND(prepaid_balance - ?, 2)), total_spent = ROUND(total_spent + ?, 2) WHERE id = ?`).run(charge, charge, acc.id);
    })();
    return res.json({ valid: true, eventType: 'click', charge });
  }

  // Impression tracking
  const impCharge = 0.05;
  db.transaction(() => {
    db.prepare(`INSERT INTO ad_impressions (id, campaign_id, viewer_user_id, creator_host_id, post_id, cpm_charge, is_valid, ip_hash) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`).run(
      crypto.randomUUID(), camp.id, viewerId, creatorHostId || null, postId || null, impCharge, ipHash
    );
    db.prepare(`UPDATE ad_campaigns SET spent_amount = ROUND(spent_amount + ?, 2) WHERE id = ?`).run(impCharge, camp.id);
    db.prepare(`UPDATE ad_accounts SET prepaid_balance = MAX(0, ROUND(prepaid_balance - ?, 2)), total_spent = ROUND(total_spent + ?, 2) WHERE id = ?`).run(impCharge, impCharge, acc.id);
  })();

  // If placed on an approved monetized creator's content, attribute creator ad revenue
  if (creatorHostId) {
    const prof = db.prepare(`SELECT ads_monetization_enabled FROM professional_profiles WHERE user_id = ?`).get(creatorHostId) as any;
    if (prof?.ads_monetization_enabled) {
      recordBalancedRevenue({
        creatorUserId: creatorHostId,
        programKey: 'video_content_ads',
        transactionType: 'content_ad_earning',
        grossAmount: impCharge,
        referenceId: camp.id,
        providerReference: `AD_IMP_${camp.id}`,
        idempotencyKey: `imp:${camp.id}:${Date.now()}:${crypto.randomBytes(3).toString('hex')}`,
      });
    }
  }

  res.json({ valid: true, eventType: 'impression', charge: impCharge });
});

app.get('/api/business/overview', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const businesses = db.prepare(`
    SELECT DISTINCT ba.*
    FROM business_accounts ba
    LEFT JOIN business_members bm ON bm.business_id = ba.id
    WHERE ba.owner_user_id = ? OR bm.user_id = ?
  `).all(uid, uid) as any[];

  const pages = db.prepare(`
    SELECT p.*, COALESCE(SUM(pa.impressions), 0) as total_impressions, COALESCE(SUM(pa.reach), 0) as total_reach,
           COALESCE(SUM(pa.engagement), 0) as total_engagement, COALESCE(SUM(pa.revenue_usd), 0) as total_revenue
    FROM pages p
    LEFT JOIN page_analytics pa ON pa.page_id = p.id
    WHERE p.owner_user_id = ? OR p.business_id IN (SELECT business_id FROM business_members WHERE user_id = ?)
    GROUP BY p.id
  `).all(uid, uid);

  const members = db.prepare(`
    SELECT bm.*, u.full_name, u.email, u.username, ba.business_name
    FROM business_members bm
    JOIN users u ON u.id = bm.user_id
    JOIN business_accounts ba ON ba.id = bm.business_id
    WHERE ba.owner_user_id = ? OR bm.business_id IN (SELECT business_id FROM business_members WHERE user_id = ?)
  `).all(uid, uid);

  const roles = db.prepare(`SELECT * FROM business_roles`).all();
  const pageAnalytics = db.prepare(`
    SELECT pa.* FROM page_analytics pa
    JOIN pages p ON p.id = pa.page_id
    WHERE p.owner_user_id = ?
    ORDER BY pa.metric_date ASC
    LIMIT 30
  `).all(uid);

  const groups = db.prepare(`SELECT * FROM groups ORDER BY members_count DESC LIMIT 20`).all();

  res.json({ businesses, pages, members, roles, pageAnalytics, groups });
});

app.post('/api/business/accounts', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { businessName, legalName, country } = req.body || {};
  if (!businessName) return res.status(400).json({ error: 'Business name is required.' });
  const id = `biz_${crypto.randomBytes(5).toString('hex')}`;
  db.transaction(() => {
    db.prepare(`INSERT INTO business_accounts (id, owner_user_id, business_name, legal_name, country) VALUES (?, ?, ?, ?, ?)`).run(
      id, uid, String(businessName).trim(), legalName || null, String(country || req.currentUser!.country || 'US').toUpperCase()
    );
    db.prepare(`INSERT INTO business_members (id, business_id, user_id, role_key) VALUES (?, ?, ?, 'Business Owner')`).run(
      crypto.randomUUID(), id, uid
    );
  })();
  res.status(201).json({ business: db.prepare(`SELECT * FROM business_accounts WHERE id = ?`).get(id) });
});

app.post('/api/business/pages', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { businessId, name, category, description } = req.body || {};
  if (!name || !category) return res.status(400).json({ error: 'Page name and category are required.' });
  const id = `page_${crypto.randomBytes(5).toString('hex')}`;
  db.prepare(`INSERT INTO pages (id, owner_user_id, business_id, name, category, description) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id, uid, businessId || null, String(name).trim(), String(category).trim(), description || ''
  );
  res.status(201).json({ page: db.prepare(`SELECT * FROM pages WHERE id = ?`).get(id) });
});

app.post('/api/business/members', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { businessId, email, roleKey } = req.body || {};
  const biz = db.prepare(`SELECT * FROM business_accounts WHERE id = ? AND owner_user_id = ?`).get(businessId, uid);
  if (!biz) return res.status(403).json({ error: 'Only the Business Owner can invite or assign team members.' });

  const targetUser = db.prepare(`SELECT id FROM users WHERE email = ?`).get(String(email || '').trim().toLowerCase()) as any;
  if (!targetUser) return res.status(404).json({ error: 'User with that email was not found on Freebook.' });

  db.prepare(`
    INSERT INTO business_members (id, business_id, user_id, role_key)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(business_id, user_id) DO UPDATE SET role_key = excluded.role_key
  `).run(crypto.randomUUID(), businessId, targetUser.id, roleKey || 'Analyst');

  res.status(201).json({ added: true });
});

// ============================================================================
// 8. SUPER ADMIN, FINANCE ADMIN, MODERATOR & SUPPORT CENTER
// ============================================================================

app.get('/api/admin/overview', requireAdminAuth, requireRoles(...ADMIN_STAFF_ROLES), (_req, res) => {
  const counts = {
    totalUsers: (db.prepare(`SELECT COUNT(*) as c FROM users`).get() as any).c,
    activeUsers: (db.prepare(`SELECT COUNT(*) as c FROM users WHERE account_status = 'active'`).get() as any).c,
    totalPosts: (db.prepare(`SELECT COUNT(*) as c FROM posts`).get() as any).c,
    totalComments: (db.prepare(`SELECT COUNT(*) as c FROM comments`).get() as any).c,
    totalReactions: (db.prepare(`SELECT COUNT(*) as c FROM reactions`).get() as any).c,
    totalMessages: (db.prepare(`SELECT COUNT(*) as c FROM messages`).get() as any).c,
    totalPages: (db.prepare(`SELECT COUNT(*) as c FROM pages`).get() as any).c,
    totalGroups: (db.prepare(`SELECT COUNT(*) as c FROM groups`).get() as any).c,
    openReports: (db.prepare(`SELECT COUNT(*) as c FROM moderation_reports WHERE status IN ('open','under_review','appealed')`).get() as any).c,
    pendingApps: (db.prepare(`SELECT COUNT(*) as c FROM creator_applications WHERE eligibility_status = 'Under Review'`).get() as any).c,
    pendingAds: (db.prepare(`SELECT COUNT(*) as c FROM ad_campaigns WHERE status = 'Pending Review'`).get() as any).c,
    pendingPayouts: (db.prepare(`SELECT COUNT(*) as c FROM payout_requests WHERE status IN ('Pending','Under Review','Approved')`).get() as any).c,
  };

  const financeSummary = db.prepare(`
    SELECT COALESCE(SUM(gross_amount), 0) as gross_volume,
           COALESCE(SUM(platform_amount), 0) as platform_revenue,
           COALESCE(SUM(creator_amount), 0) as creator_revenue,
           COALESCE(SUM(CASE WHEN source_type = 'video_content_ads' THEN gross_amount ELSE 0 END), 0) as ad_revenue,
           COALESCE(SUM(CASE WHEN source_type = 'creator_subscriptions' THEN gross_amount ELSE 0 END), 0) as subscription_revenue,
           COALESCE(SUM(CASE WHEN source_type = 'stars_virtual_gifts' THEN gross_amount ELSE 0 END), 0) as gift_revenue
    FROM platform_commissions
  `).get() as any;

  const payoutsTotal = (db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payout_records`).get() as any).total;
  const pendingPayoutsAmount = (db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payout_requests WHERE status IN ('Pending','Under Review','Approved','Processing')`).get() as any).total;
  const refundsTotal = (db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM financial_ledger WHERE transaction_type = 'refund'`).get() as any).total;
  const paymentFailures = (db.prepare(`SELECT COUNT(*) as c FROM payout_requests WHERE status = 'Failed'`).get() as any).c +
    (db.prepare(`SELECT COUNT(*) as c FROM subscription_payments WHERE status = 'failed'`).get() as any).c;
  const analyticsRows = db.prepare(`SELECT * FROM platform_analytics ORDER BY metric_date ASC LIMIT 30`).all();
  const countryBreakdown = db.prepare(`
    SELECT country, COUNT(*) as user_count
    FROM users
    GROUP BY country
    ORDER BY user_count DESC
  `).all();
  const roleBreakdown = db.prepare(`
    SELECT role, COUNT(*) as user_count
    FROM users
    GROUP BY role
    ORDER BY user_count DESC
  `).all();
  const contentFormatBreakdown = db.prepare(`
    SELECT media_type, COUNT(*) as post_count, COALESCE(SUM(views_count), 0) as total_views
    FROM posts
    WHERE status = 'published'
    GROUP BY media_type
    ORDER BY post_count DESC
  `).all();

  res.json({
    counts,
    financeSummary,
    payoutsTotal,
    pendingPayoutsAmount,
    refundsTotal,
    paymentFailures,
    analyticsRows,
    countryBreakdown,
    roleBreakdown,
    contentFormatBreakdown,
  });
});

app.get('/api/admin/users', requireAdminAuth, requireRoles('super_admin', 'admin', 'content_moderator'), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const users = q
    ? db.prepare(`
        SELECT id, email, username, full_name, role, account_status, is_verified, country, language, followers_count, policy_violations, created_at
        FROM users
        WHERE lower(email) LIKE ? OR lower(full_name) LIKE ? OR lower(username) LIKE ?
        ORDER BY created_at DESC LIMIT 100
      `).all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare(`
        SELECT id, email, username, full_name, role, account_status, is_verified, country, language, followers_count, policy_violations, created_at
        FROM users ORDER BY created_at DESC LIMIT 100
      `).all();
  res.json({ users });
});

app.patch('/api/admin/users/:id', requireAdminAuth, requireRoles('super_admin', 'admin'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const target = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.params.id) as any;
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.role === 'super_admin' && actor.id !== target.id) {
    return res.status(403).json({ error: 'Super Admin privileges cannot be modified by other users.' });
  }

  const { accountStatus, isVerified, role } = req.body || {};
  if (role && role !== target.role) {
    if (actor.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Admin may change staff or user roles.' });
    }
    if (role === 'super_admin') {
      return res.status(403).json({ error: 'Super Admin role cannot be reassigned via API.' });
    }
  }

  const nextStatus = ['active', 'suspended', 'banned', 'restricted'].includes(accountStatus) ? accountStatus : target.account_status;
  const nextVerified = isVerified !== undefined ? (isVerified ? 1 : 0) : target.is_verified;
  const nextRole = role || target.role;

  db.prepare(`UPDATE users SET account_status = ?, is_verified = ?, role = ?, updated_at = datetime('now') WHERE id = ?`).run(
    nextStatus, nextVerified, nextRole, target.id
  );
  recordAuditLog(actor.id, actor.role, 'USER_ADMIN_UPDATE', 'user', target.id, {
    previous: { status: target.account_status, verified: target.is_verified, role: target.role },
    next: { status: nextStatus, verified: nextVerified, role: nextRole },
  });

  res.json({ user: db.prepare(`SELECT id, email, username, full_name, role, account_status, is_verified, country FROM users WHERE id = ?`).get(target.id) });
});

app.get('/api/admin/monetization', requireAdminAuth, requireRoles('super_admin', 'admin', 'finance_admin'), (_req, res) => {
  const programs = db.prepare(`SELECT * FROM monetization_programs ORDER BY is_optional ASC`).all();
  const applications = db.prepare(`
    SELECT ca.*, u.full_name, u.email, u.country, u.followers_count, u.is_verified
    FROM creator_applications ca
    JOIN users u ON u.id = ca.user_id
    ORDER BY ca.updated_at DESC
  `).all();
  res.json({ programs, applications });
});

app.patch('/api/admin/monetization/applications/:id', requireAdminAuth, requireRoles('super_admin', 'admin', 'finance_admin'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const { decision, reason } = req.body || {};
  const appRow = db.prepare(`SELECT * FROM creator_applications WHERE id = ?`).get(req.params.id) as any;
  if (!appRow) return res.status(404).json({ error: 'Application not found.' });

  const valid = ['Approved', 'Rejected', 'Suspended', 'Under Review'];
  if (!valid.includes(decision)) return res.status(400).json({ error: 'Invalid decision.' });

  const workflowStage = decision === 'Approved' ? 'Monetization Activation' : decision === 'Rejected' ? 'Rejected' : decision;

  db.transaction(() => {
    db.prepare(`
      UPDATE creator_applications
      SET eligibility_status = ?, workflow_stage = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(decision, workflowStage, reason || null, actor.id, appRow.id);

    ensureCreatorEarningsRow(appRow.user_id);

    // Toggle flags on professional_profiles
    const colMap: Record<string, string> = {
      video_content_ads: 'ads_monetization_enabled',
      creator_subscriptions: 'subscription_enabled',
      stars_virtual_gifts: 'gifts_enabled',
    };
    const col = colMap[appRow.program_key];
    if (col) {
      db.prepare(`
        INSERT INTO professional_profiles (id, user_id, is_active, ${col}, activated_at)
        VALUES (?, ?, 1, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET ${col} = excluded.${col}, updated_at = datetime('now')
      `).run(crypto.randomUUID(), appRow.user_id, decision === 'Approved' ? 1 : 0);
    }

    recordAuditLog(actor.id, actor.role, 'MONETIZATION_DECISION', 'creator_application', appRow.id, {
      userId: appRow.user_id,
      programKey: appRow.program_key,
      decision,
      reason: reason || null,
    });
  })();

  res.json({ application: db.prepare(`SELECT * FROM creator_applications WHERE id = ?`).get(appRow.id) });
});

app.patch('/api/admin/monetization/programs/:programKey', requireAdminAuth, requireRoles('super_admin'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const existing = db.prepare(`SELECT * FROM monetization_programs WHERE program_key = ?`).get(req.params.programKey) as any;
  if (!existing) return res.status(404).json({ error: 'Program not found.' });

  const {
    minFollowers,
    minVideoViews,
    minWatchTimeMinutes,
    minAccountAgeDays,
    minOriginalScore,
    maxPolicyViolations,
    requirePaymentVerification,
    creatorSharePct,
    platformSharePct,
    providerFeePct,
    taxWithholdingPct,
    allowedCountries,
    isEnabled,
  } = req.body || {};

  const cShare = creatorSharePct !== undefined ? Number(creatorSharePct) : existing.creator_share_pct;
  const pShare = platformSharePct !== undefined ? Number(platformSharePct) : Number((100 - cShare).toFixed(2));
  if (Math.abs(cShare + pShare - 100) > 0.01) {
    return res.status(400).json({ error: 'Creator share % and Platform share % must sum to 100%.' });
  }

  db.prepare(`
    UPDATE monetization_programs
    SET min_followers = ?,
        min_video_views = ?,
        min_watch_time_minutes = ?,
        min_account_age_days = ?,
        min_original_score = ?,
        max_policy_violations = ?,
        require_payment_verification = ?,
        creator_share_pct = ?,
        platform_share_pct = ?,
        provider_fee_pct = ?,
        tax_withholding_pct = ?,
        allowed_countries_json = ?,
        is_enabled = ?,
        updated_at = datetime('now')
    WHERE program_key = ?
  `).run(
    minFollowers ?? existing.min_followers,
    minVideoViews ?? existing.min_video_views,
    minWatchTimeMinutes ?? existing.min_watch_time_minutes,
    minAccountAgeDays ?? existing.min_account_age_days,
    minOriginalScore ?? existing.min_original_score,
    maxPolicyViolations ?? existing.max_policy_violations,
    requirePaymentVerification !== undefined ? (requirePaymentVerification ? 1 : 0) : existing.require_payment_verification,
    cShare,
    pShare,
    providerFeePct ?? existing.provider_fee_pct,
    taxWithholdingPct ?? existing.tax_withholding_pct,
    allowedCountries ? JSON.stringify(allowedCountries) : existing.allowed_countries_json,
    isEnabled !== undefined ? (isEnabled ? 1 : 0) : existing.is_enabled,
    existing.program_key
  );

  recordAuditLog(actor.id, actor.role, 'PROGRAM_RULES_UPDATED', 'monetization_program', existing.program_key, req.body);
  res.json({ program: db.prepare(`SELECT * FROM monetization_programs WHERE program_key = ?`).get(existing.program_key) });
});

app.get('/api/admin/gifts', requireAdminAuth, requireRoles('super_admin', 'finance_admin'), (_req, res) => {
  res.json({ gifts: db.prepare(`SELECT * FROM virtual_gifts ORDER BY star_cost ASC`).all() });
});

app.patch('/api/admin/gifts/:id', requireAdminAuth, requireRoles('super_admin'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const gift = db.prepare(`SELECT * FROM virtual_gifts WHERE id = ?`).get(req.params.id) as any;
  if (!gift) return res.status(404).json({ error: 'Gift not found.' });
  const starCost = Math.max(10, Number(req.body?.starCost ?? gift.star_cost));
  const usdValue = Math.max(0.1, Number(req.body?.usdValue ?? gift.usd_value));
  db.prepare(`UPDATE virtual_gifts SET star_cost = ?, usd_value = ? WHERE id = ?`).run(starCost, usdValue, gift.id);
  recordAuditLog(actor.id, actor.role, 'GIFT_PRICE_UPDATED', 'virtual_gift', gift.id, { starCost, usdValue });
  res.json({ gift: db.prepare(`SELECT * FROM virtual_gifts WHERE id = ?`).get(gift.id) });
});

app.get('/api/admin/finance', requireAdminAuth, requireRoles('super_admin', 'finance_admin'), (_req, res) => {
  const payouts = db.prepare(`
    SELECT pr.*, u.full_name, u.email, u.country, pa.account_identifier_masked
    FROM payout_requests pr
    JOIN users u ON u.id = pr.user_id
    JOIN payout_accounts pa ON pa.id = pr.payout_account_id
    ORDER BY pr.created_at DESC
  `).all();
  const ledger = db.prepare(`
    SELECT fl.*, u.full_name, u.email
    FROM financial_ledger fl
    JOIN users u ON u.id = fl.user_id
    ORDER BY fl.created_at DESC
    LIMIT 100
  `).all();
  const commissions = db.prepare(`SELECT * FROM platform_commissions ORDER BY created_at DESC LIMIT 50`).all();
  const webhooks = db.prepare(`SELECT * FROM payment_webhooks ORDER BY received_at DESC LIMIT 30`).all();
  res.json({ payouts, ledger, commissions, webhooks });
});

app.patch('/api/admin/payouts/:id', requireAdminAuth, requireRoles('super_admin', 'finance_admin'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const { action, failureReason, providerRef } = req.body || {};
  const pr = db.prepare(`SELECT * FROM payout_requests WHERE id = ?`).get(req.params.id) as any;
  if (!pr) return res.status(404).json({ error: 'Payout request not found.' });

  if (action === 'under_review' || action === 'approve' || action === 'processing') {
    const nextStatus = action === 'under_review' ? 'Under Review' : action === 'processing' ? 'Processing' : 'Approved';
    db.prepare(`UPDATE payout_requests SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(nextStatus, actor.id, pr.id);
    recordAuditLog(actor.id, actor.role, `PAYOUT_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`, 'payout_request', pr.id, { amount: pr.amount });
    return res.json({ payoutRequest: db.prepare(`SELECT * FROM payout_requests WHERE id = ?`).get(pr.id) });
  }

  if (action === 'confirm_paid') {
    const ref = String(providerRef || `TEST_SETTLED_${crypto.randomBytes(5).toString('hex')}`);
    const result = confirmPayoutDisbursement(pr.id, actor.id, actor.role, ref, {
      confirmedByAdmin: actor.email,
      mode: process.env.STRIPE_SECRET_KEY ? 'live_reconciled' : 'test_sandbox_reconciled',
      settledAt: new Date().toISOString(),
    });
    return res.json({ result, payoutRequest: db.prepare(`SELECT * FROM payout_requests WHERE id = ?`).get(pr.id) });
  }

  if (action === 'reject' || action === 'fail') {
    const nextStatus = action === 'reject' ? 'Rejected' : 'Failed';
    db.transaction(() => {
      db.prepare(`UPDATE payout_requests SET status = ?, failure_reason = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(
        nextStatus, failureReason || 'Returned to available balance', actor.id, pr.id
      );
      db.prepare(`
        UPDATE creator_earnings
        SET approved_balance = MAX(0, ROUND(approved_balance - ?, 2)),
            available_balance = ROUND(available_balance + ?, 2),
            updated_at = datetime('now')
        WHERE user_id = ?
      `).run(pr.amount, pr.amount, pr.user_id);

      const txId = `tx_rev_${crypto.randomBytes(6).toString('hex')}`;
      db.prepare(`
        INSERT INTO financial_ledger (
          id, transaction_id, user_id, entry_direction, account_bucket, transaction_type,
          gross_amount, amount, currency, reference_id, provider_reference, idempotency_key, status, is_test_mode
        ) VALUES (?, ?, ?, 'credit', 'creator_available', 'payout_reversal', ?, ?, ?, ?, ?, ?, 'confirmed', 1)
      `).run(crypto.randomUUID(), txId, pr.user_id, pr.amount, pr.amount, pr.currency, pr.id, nextStatus, `rev:${pr.id}`);

      recordAuditLog(actor.id, actor.role, `PAYOUT_${nextStatus.toUpperCase()}`, 'payout_request', pr.id, { reason: failureReason || null });
    })();
    return res.json({ payoutRequest: db.prepare(`SELECT * FROM payout_requests WHERE id = ?`).get(pr.id) });
  }

  res.status(400).json({ error: 'Unsupported payout action.' });
});

// Signed webhook simulation test endpoint for Finance/Super Admin
app.post('/api/admin/payouts/:id/test-webhook', requireAdminAuth, requireRoles('super_admin', 'finance_admin'), (req: AuthedRequest, res) => {
  const pr = db.prepare(`SELECT * FROM payout_requests WHERE id = ?`).get(req.params.id) as any;
  if (!pr) return res.status(404).json({ error: 'Payout request not found.' });
  const eventPayload = {
    eventId: `evt_test_${pr.id}_${Date.now()}`,
    providerKey: pr.provider_key,
    eventType: 'payout.paid',
    payoutRequestId: pr.id,
  };
  const sig = signWebhookPayload(JSON.stringify(eventPayload));
  res.json({ eventPayload, signatureHex: sig, headerName: 'x-freebook-signature' });
});

app.post('/api/admin/refunds', requireAdminAuth, requireRoles('super_admin', 'finance_admin'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const { userId, amount, referenceId, reason } = req.body || {};
  const refundAmt = Number(Number(amount).toFixed(2));
  if (!userId || !Number.isFinite(refundAmt) || refundAmt <= 0) {
    return res.status(400).json({ error: 'Valid user and positive refund amount required.' });
  }
  const txId = `tx_ref_${crypto.randomBytes(6).toString('hex')}`;
  db.transaction(() => {
    db.prepare(`
      INSERT INTO financial_ledger (
        id, transaction_id, user_id, entry_direction, account_bucket, transaction_type,
        gross_amount, amount, currency, reference_id, provider_reference, idempotency_key, status, is_test_mode, metadata_json
      ) VALUES (?, ?, ?, 'debit', 'refund_reserve', 'refund', ?, ?, 'USD', ?, 'TEST_REFUND', ?, 'confirmed', 1, ?)
    `).run(crypto.randomUUID(), txId, userId, refundAmt, refundAmt, referenceId || txId, `refund:${txId}`, JSON.stringify({ reason: reason || 'Admin refund' }));

    recordAuditLog(actor.id, actor.role, 'REFUND_ISSUED', 'user', userId, { amount: refundAmt, reason });
  })();
  res.status(201).json({ transactionId: txId, amount: refundAmt });
});

app.get('/api/admin/ads', requireAdminAuth, requireRoles('super_admin', 'admin', 'content_moderator'), (_req, res) => {
  const campaigns = db.prepare(`
    SELECT c.*, u.full_name as advertiser_name, u.email as advertiser_email, aa.billing_verified, aa.prepaid_balance,
           cr.headline, cr.primary_text, cr.destination_url, cr.media_url,
           (SELECT COUNT(*) FROM ad_impressions i WHERE i.campaign_id = c.id AND i.is_valid = 1) as impressions,
           (SELECT COUNT(*) FROM ad_clicks k WHERE k.campaign_id = c.id AND k.is_valid = 1) as clicks
    FROM ad_campaigns c
    JOIN ad_accounts aa ON aa.id = c.ad_account_id
    JOIN users u ON u.id = c.advertiser_user_id
    LEFT JOIN ad_creatives cr ON cr.campaign_id = c.id
    ORDER BY c.created_at DESC
  `).all();
  res.json({ campaigns });
});

app.patch('/api/admin/ads/:id', requireAdminAuth, requireRoles('super_admin', 'admin', 'content_moderator'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const { decision, reason } = req.body || {};
  const camp = db.prepare(`SELECT * FROM ad_campaigns WHERE id = ?`).get(req.params.id) as any;
  if (!camp) return res.status(404).json({ error: 'Campaign not found.' });
  if (!['Active', 'Rejected', 'Paused'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Active, Rejected, or Paused.' });
  }
  db.prepare(`
    UPDATE ad_campaigns SET status = ?, rejection_reason = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?
  `).run(decision, reason || null, actor.id, camp.id);

  recordAuditLog(actor.id, actor.role, 'AD_CAMPAIGN_DECISION', 'ad_campaign', camp.id, { decision, reason: reason || null });
  res.json({ campaign: db.prepare(`SELECT * FROM ad_campaigns WHERE id = ?`).get(camp.id) });
});

app.get('/api/admin/moderation', requireAdminAuth, requireRoles('super_admin', 'admin', 'content_moderator'), (_req, res) => {
  const reports = db.prepare(`
    SELECT mr.*, ru.full_name as reporter_name, ru.email as reporter_email,
           CASE WHEN mr.target_type = 'post' THEN (SELECT content FROM posts WHERE id = mr.target_id) ELSE NULL END as target_excerpt
    FROM moderation_reports mr
    JOIN users ru ON ru.id = mr.reporter_id
    ORDER BY mr.created_at DESC
  `).all();
  const verifications = db.prepare(`
    SELECT vr.*, u.full_name, u.email, u.username, u.is_verified
    FROM verification_requests vr
    JOIN users u ON u.id = vr.user_id
    ORDER BY vr.created_at DESC
  `).all();
  const recentPosts = db.prepare(`
    SELECT p.id, p.content, p.media_type, p.media_url, p.status, p.views_count, p.likes_count, p.comments_count, p.created_at,
           u.full_name as author_name, u.email as author_email
    FROM posts p
    JOIN users u ON u.id = p.author_id
    ORDER BY p.created_at DESC
    LIMIT 30
  `).all();
  res.json({ reports, verifications, recentPosts });
});

app.patch('/api/admin/posts/:id/status', requireAdminAuth, requireRoles('super_admin', 'admin', 'content_moderator'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const post = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const nextStatus = req.body?.status === 'published' ? 'published' : 'removed';
  db.prepare(`UPDATE posts SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(nextStatus, post.id);
  recordAuditLog(actor.id, actor.role, 'POST_MODERATION_STATUS', 'post', post.id, { previous: post.status, next: nextStatus });
  res.json({ post: db.prepare(`SELECT id, status FROM posts WHERE id = ?`).get(post.id) });
});

app.patch('/api/admin/moderation/:id', requireAdminAuth, requireRoles('super_admin', 'admin', 'content_moderator'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const { status, resolutionNote, removeContent } = req.body || {};
  const report = db.prepare(`SELECT * FROM moderation_reports WHERE id = ?`).get(req.params.id) as any;
  if (!report) return res.status(404).json({ error: 'Report not found.' });

  db.transaction(() => {
    db.prepare(`UPDATE moderation_reports SET status = ?, resolution_note = ?, reviewed_by = ? WHERE id = ?`).run(
      status || 'resolved_removed', resolutionNote || null, actor.id, report.id
    );
    if (removeContent && report.target_type === 'post') {
      db.prepare(`UPDATE posts SET status = 'removed' WHERE id = ?`).run(report.target_id);
    }
    recordAuditLog(actor.id, actor.role, 'MODERATION_REVIEW', 'moderation_report', report.id, { status, removeContent: Boolean(removeContent) });
  })();

  res.json({ report: db.prepare(`SELECT * FROM moderation_reports WHERE id = ?`).get(report.id) });
});

app.get('/api/admin/settings', requireAdminAuth, requireRoles('super_admin'), (_req, res) => {
  const rows = db.prepare(`SELECT * FROM platform_settings`).all() as any[];
  const settings: Record<string, unknown> = {};
  rows.forEach((r) => {
    settings[r.key] = JSON.parse(r.value_json);
  });
  res.json({ settings });
});

app.patch('/api/admin/settings', requireAdminAuth, requireRoles('super_admin'), (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const updates = req.body || {};
  const upsert = db.prepare(`
    INSERT INTO platform_settings (key, value_json, updated_by, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = datetime('now')
  `);
  for (const [k, v] of Object.entries(updates)) {
    upsert.run(k, JSON.stringify(v), actor.id);
  }
  recordAuditLog(actor.id, actor.role, 'PLATFORM_SETTINGS_UPDATED', 'platform_settings', 'global', updates);
  res.json({ updated: true });
});

app.get('/api/admin/audit-logs', requireAdminAuth, requireRoles('super_admin', 'admin', 'finance_admin'), (_req, res) => {
  const logs = db.prepare(`
    SELECT al.*, u.full_name as actor_name, u.email as actor_email
    FROM admin_audit_logs al
    JOIN users u ON u.id = al.actor_user_id
    ORDER BY al.created_at DESC
    LIMIT 100
  `).all();
  res.json({ logs });
});

// ============================================================================
// 9. SUPPORT CENTER & MODERATION REPORTS
// ============================================================================

app.get('/api/support/tickets', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const isStaff = ADMIN_STAFF_ROLES.includes(user.role);
  const tickets = isStaff
    ? db.prepare(`
        SELECT t.*, u.full_name as user_name, u.email as user_email
        FROM support_tickets t
        JOIN users u ON u.id = t.user_id
        ORDER BY t.updated_at DESC
      `).all()
    : db.prepare(`SELECT * FROM support_tickets WHERE user_id = ? ORDER BY updated_at DESC`).all(user.id);

  const enriched = (tickets as any[]).map((t) => ({
    ...t,
    messages: db.prepare(`
      SELECT sm.*, u.full_name as sender_name
      FROM support_messages sm
      JOIN users u ON u.id = sm.sender_id
      WHERE sm.ticket_id = ?
      ORDER BY sm.created_at ASC
    `).all(t.id),
  }));

  res.json({ tickets: enriched });
});

app.post('/api/support/tickets', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.currentUser!.id;
  const { category, subject, message, priority } = req.body || {};
  if (!subject || !message) return res.status(400).json({ error: 'Subject and description are required.' });
  const tid = `tkt_${crypto.randomBytes(5).toString('hex')}`;
  db.transaction(() => {
    db.prepare(`INSERT INTO support_tickets (id, user_id, category, subject, priority) VALUES (?, ?, ?, ?, ?)`).run(
      tid, uid, category || 'general', String(subject).trim(), priority || 'normal'
    );
    db.prepare(`INSERT INTO support_messages (id, ticket_id, sender_id, body, is_staff_reply) VALUES (?, ?, ?, ?, 0)`).run(
      crypto.randomUUID(), tid, uid, String(message).trim()
    );
  })();
  res.status(201).json({ ticketId: tid });
});

app.post('/api/support/tickets/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(req.params.id) as any;
  if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });
  const isStaff = ADMIN_STAFF_ROLES.includes(user.role);
  if (ticket.user_id !== user.id && !isStaff) return res.status(403).json({ error: 'Forbidden.' });

  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Message required.' });

  db.prepare(`INSERT INTO support_messages (id, ticket_id, sender_id, body, is_staff_reply) VALUES (?, ?, ?, ?, ?)`).run(
    crypto.randomUUID(), ticket.id, user.id, body, isStaff ? 1 : 0
  );
  db.prepare(`UPDATE support_tickets SET updated_at = datetime('now') WHERE id = ?`).run(ticket.id);
  res.status(201).json({ sent: true });
});

app.patch('/api/support/tickets/:id', requireAuth, requireRoles(...ADMIN_STAFF_ROLES), (req: AuthedRequest, res) => {
  const { status, internalNotes } = req.body || {};
  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(req.params.id) as any;
  if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });
  db.prepare(`UPDATE support_tickets SET status = ?, internal_notes = COALESCE(?, internal_notes), assigned_agent_id = ?, updated_at = datetime('now') WHERE id = ?`).run(
    status || ticket.status, internalNotes ?? null, req.currentUser!.id, ticket.id
  );
  res.json({ updated: true });
});

app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
  const { targetType, targetId, reason, category } = req.body || {};
  if (!targetType || !targetId || !reason) return res.status(400).json({ error: 'Report details required.' });
  db.prepare(`INSERT INTO moderation_reports (id, reporter_id, target_type, target_id, reason, category) VALUES (?, ?, ?, ?, ?, ?)`).run(
    crypto.randomUUID(), req.currentUser!.id, targetType, targetId, String(reason).trim(), category || 'policy'
  );
  res.status(201).json({ submitted: true });
});

// ============================================================================
// API 404 GUARD & VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
// ============================================================================

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Freebook platform server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
