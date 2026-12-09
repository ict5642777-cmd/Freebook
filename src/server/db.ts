import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'freebook.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function initDatabase() {
  db.exec(`
    -- Core Users & Roles
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('super_admin','admin','finance_admin','content_moderator','support_agent','advertiser','creator','user')),
      account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','suspended','banned','restricted')),
      is_verified INTEGER NOT NULL DEFAULT 0,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      country TEXT NOT NULL DEFAULT 'US',
      language TEXT NOT NULL DEFAULT 'en',
      avatar_url TEXT,
      cover_url TEXT,
      bio TEXT,
      work TEXT,
      city TEXT,
      birthday TEXT,
      star_balance INTEGER NOT NULL DEFAULT 0 CHECK (star_balance >= 0),
      policy_violations INTEGER NOT NULL DEFAULT 0 CHECK (policy_violations >= 0),
      original_content_score INTEGER NOT NULL DEFAULT 95 CHECK (original_content_score BETWEEN 0 AND 100),
      followers_count INTEGER NOT NULL DEFAULT 0 CHECK (followers_count >= 0),
      following_count INTEGER NOT NULL DEFAULT 0 CHECK (following_count >= 0),
      profile_visits INTEGER NOT NULL DEFAULT 0 CHECK (profile_visits >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_country ON users(country);

    -- Follows
    CREATE TABLE IF NOT EXISTS follows (
      id TEXT PRIMARY KEY,
      follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      following_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(follower_id, following_id)
    );

    -- Pages & Groups
    CREATE TABLE IF NOT EXISTS business_accounts (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      business_name TEXT NOT NULL,
      legal_name TEXT,
      country TEXT NOT NULL DEFAULT 'US',
      verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified','pending','verified','rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS business_roles (
      id TEXT PRIMARY KEY,
      role_key TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS business_members (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES business_accounts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_key TEXT NOT NULL REFERENCES business_roles(role_key),
      added_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(business_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS pages (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      business_id TEXT REFERENCES business_accounts(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      avatar_url TEXT,
      cover_url TEXT,
      website TEXT,
      is_verified INTEGER NOT NULL DEFAULT 0,
      monetization_enabled INTEGER NOT NULL DEFAULT 0,
      followers_count INTEGER NOT NULL DEFAULT 0,
      page_visits INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS page_followers (
      id TEXT PRIMARY KEY,
      page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(page_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      cover_url TEXT,
      members_count INTEGER NOT NULL DEFAULT 1,
      privacy TEXT NOT NULL DEFAULT 'public' CHECK (privacy IN ('public','private')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Posts, Videos, Reels, Stories, Drafts, Scheduled
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      page_id TEXT REFERENCES pages(id) ON DELETE SET NULL,
      group_id TEXT REFERENCES groups(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'text' CHECK (media_type IN ('text','image','video','reel','story')),
      media_url TEXT,
      media_urls_json TEXT,
      audience TEXT NOT NULL DEFAULT 'public' CHECK (audience IN ('public','friends','only_me')),
      feeling TEXT,
      location TEXT,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','scheduled','published','removed')),
      scheduled_for TEXT,
      is_subscriber_only INTEGER NOT NULL DEFAULT 0,
      monetization_enabled INTEGER NOT NULL DEFAULT 1,
      views_count INTEGER NOT NULL DEFAULT 0,
      impressions_count INTEGER NOT NULL DEFAULT 0,
      reach_count INTEGER NOT NULL DEFAULT 0,
      watch_time_seconds INTEGER NOT NULL DEFAULT 0,
      likes_count INTEGER NOT NULL DEFAULT 0,
      comments_count INTEGER NOT NULL DEFAULT 0,
      shares_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);
    CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','hidden','removed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reactions (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reaction_type TEXT NOT NULL DEFAULT 'like' CHECK (reaction_type IN ('like','love','care','haha','wow','sad','angry','celebrate','insightful')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS saved_posts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, post_id)
    );

    CREATE TABLE IF NOT EXISTS hidden_posts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, post_id)
    );

    CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(requester_id, addressee_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Workshop',
      location TEXT NOT NULL,
      event_date TEXT NOT NULL,
      description TEXT,
      cover_url TEXT,
      is_online INTEGER NOT NULL DEFAULT 0,
      attendees_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS event_rsvps (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'interested' CHECK (status IN ('going','interested','declined')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS event_invitations (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invitee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, invitee_id)
    );

    CREATE TABLE IF NOT EXISTS group_members (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(group_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS marketplace_listings (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      price_usd REAL NOT NULL CHECK (price_usd >= 0),
      category TEXT NOT NULL,
      condition TEXT NOT NULL DEFAULT 'used_like_new' CHECK (condition IN ('new','used_like_new','used_good','used_fair')),
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      images_json TEXT,
      delivery_options TEXT NOT NULL DEFAULT 'pickup_or_shipping' CHECK (delivery_options IN ('local_pickup','shipping','pickup_or_shipping')),
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','pending','sold')),
      views_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_marketplace_category ON marketplace_listings(category);
    CREATE INDEX IF NOT EXISTS idx_marketplace_status ON marketplace_listings(status);

    CREATE TABLE IF NOT EXISTS marketplace_saved (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id TEXT NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, listing_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      page_id TEXT REFERENCES pages(id) ON DELETE SET NULL,
      body TEXT NOT NULL,
      attachment_url TEXT,
      reaction TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Professional Profiles
    CREATE TABLE IF NOT EXISTS professional_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      is_active INTEGER NOT NULL DEFAULT 0,
      category TEXT NOT NULL DEFAULT 'Digital Creator',
      headline TEXT,
      subscription_price_usd REAL NOT NULL DEFAULT 4.99 CHECK (subscription_price_usd >= 0.99),
      subscription_enabled INTEGER NOT NULL DEFAULT 0,
      ads_monetization_enabled INTEGER NOT NULL DEFAULT 0,
      gifts_enabled INTEGER NOT NULL DEFAULT 0,
      brand_collab_open INTEGER NOT NULL DEFAULT 0,
      activated_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Monetization Programs & Configurable Rules
    CREATE TABLE IF NOT EXISTS monetization_programs (
      id TEXT PRIMARY KEY,
      program_key TEXT NOT NULL UNIQUE CHECK (program_key IN ('video_content_ads','creator_subscriptions','stars_virtual_gifts','brand_collaborations','creator_bonuses')),
      title_en TEXT NOT NULL,
      title_bn TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_bn TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      is_optional INTEGER NOT NULL DEFAULT 0,
      min_followers INTEGER NOT NULL DEFAULT 1000,
      min_video_views INTEGER NOT NULL DEFAULT 5000,
      min_watch_time_minutes INTEGER NOT NULL DEFAULT 600,
      min_account_age_days INTEGER NOT NULL DEFAULT 30,
      min_original_score INTEGER NOT NULL DEFAULT 80,
      max_policy_violations INTEGER NOT NULL DEFAULT 0,
      require_payment_verification INTEGER NOT NULL DEFAULT 1,
      allowed_countries_json TEXT NOT NULL DEFAULT '["US","GB","CA","AU","BD","IN","DE","SG"]',
      creator_share_pct REAL NOT NULL DEFAULT 70.0 CHECK (creator_share_pct >= 0 AND creator_share_pct <= 100),
      platform_share_pct REAL NOT NULL DEFAULT 30.0 CHECK (platform_share_pct >= 0 AND platform_share_pct <= 100),
      provider_fee_pct REAL NOT NULL DEFAULT 2.9 CHECK (provider_fee_pct >= 0 AND provider_fee_pct <= 25),
      tax_withholding_pct REAL NOT NULL DEFAULT 0.0 CHECK (tax_withholding_pct >= 0 AND tax_withholding_pct <= 50),
      refund_policy TEXT NOT NULL DEFAULT 'deduct_from_pending',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Creator Applications & Eligibility Checks
    CREATE TABLE IF NOT EXISTS creator_applications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      program_key TEXT NOT NULL REFERENCES monetization_programs(program_key),
      eligibility_status TEXT NOT NULL DEFAULT 'Not Eligible' CHECK (eligibility_status IN ('Not Eligible','Eligible for Review','Under Review','Approved','Rejected','Suspended')),
      workflow_stage TEXT NOT NULL DEFAULT 'Creator Application',
      rejection_reason TEXT,
      appeal_text TEXT,
      appeal_status TEXT DEFAULT 'none' CHECK (appeal_status IN ('none','submitted','reviewed_approved','reviewed_rejected')),
      reviewed_by TEXT REFERENCES users(id),
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, program_key)
    );

    CREATE TABLE IF NOT EXISTS eligibility_checks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      program_key TEXT NOT NULL REFERENCES monetization_programs(program_key),
      followers_actual INTEGER NOT NULL,
      followers_required INTEGER NOT NULL,
      video_views_actual INTEGER NOT NULL,
      video_views_required INTEGER NOT NULL,
      watch_minutes_actual INTEGER NOT NULL,
      watch_minutes_required INTEGER NOT NULL,
      account_age_days_actual INTEGER NOT NULL,
      account_age_days_required INTEGER NOT NULL,
      original_score_actual INTEGER NOT NULL,
      original_score_required INTEGER NOT NULL,
      policy_violations_actual INTEGER NOT NULL,
      policy_violations_max INTEGER NOT NULL,
      country_eligible INTEGER NOT NULL,
      payment_verified INTEGER NOT NULL,
      overall_eligible INTEGER NOT NULL,
      reasons_json TEXT NOT NULL,
      checked_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Creator Earnings Summary (server-controlled)
    CREATE TABLE IF NOT EXISTS creator_earnings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      currency TEXT NOT NULL DEFAULT 'USD',
      lifetime_earnings REAL NOT NULL DEFAULT 0 CHECK (lifetime_earnings >= 0),
      available_balance REAL NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
      pending_balance REAL NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
      approved_balance REAL NOT NULL DEFAULT 0 CHECK (approved_balance >= 0),
      paid_balance REAL NOT NULL DEFAULT 0 CHECK (paid_balance >= 0),
      video_ad_revenue REAL NOT NULL DEFAULT 0,
      content_ad_revenue REAL NOT NULL DEFAULT 0,
      subscription_revenue REAL NOT NULL DEFAULT 0,
      gift_revenue REAL NOT NULL DEFAULT 0,
      bonus_revenue REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Append-only Auditable Financial Ledger
    CREATE TABLE IF NOT EXISTS financial_ledger (
      id TEXT PRIMARY KEY,
      transaction_id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      entry_direction TEXT NOT NULL CHECK (entry_direction IN ('credit','debit')),
      account_bucket TEXT NOT NULL CHECK (account_bucket IN ('creator_available','creator_pending','creator_paid','platform_commission','provider_fee','tax_reserve','advertiser_spend','user_payment','refund_reserve')),
      transaction_type TEXT NOT NULL CHECK (transaction_type IN ('video_ad_earning','content_ad_earning','subscription_earning','gift_earning','bonus_earning','star_purchase','payout_hold','payout_disbursement','payout_reversal','refund','ad_campaign_charge')),
      gross_amount REAL NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      reference_id TEXT NOT NULL,
      provider_reference TEXT,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','reversed','failed')),
      is_test_mode INTEGER NOT NULL DEFAULT 1,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_ledger_user ON financial_ledger(user_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_tx ON financial_ledger(transaction_id);

    CREATE TRIGGER IF NOT EXISTS prevent_ledger_update
    BEFORE UPDATE ON financial_ledger
    BEGIN
      SELECT RAISE(ABORT, 'financial_ledger is append-only and cannot be updated');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_ledger_delete
    BEFORE DELETE ON financial_ledger
    BEGIN
      SELECT RAISE(ABORT, 'financial_ledger is append-only and cannot be deleted');
    END;

    -- Platform Commissions
    CREATE TABLE IF NOT EXISTS platform_commissions (
      id TEXT PRIMARY KEY,
      transaction_id TEXT NOT NULL,
      source_type TEXT NOT NULL,
      creator_user_id TEXT REFERENCES users(id),
      gross_amount REAL NOT NULL,
      creator_amount REAL NOT NULL,
      platform_amount REAL NOT NULL,
      provider_fee REAL NOT NULL,
      tax_amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      is_test_mode INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Payout Accounts, Requests, Records & Webhooks
    CREATE TABLE IF NOT EXISTS payout_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider_key TEXT NOT NULL CHECK (provider_key IN ('stripe','paypal','bkash','nagad','bank_transfer')),
      country TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      account_holder_name TEXT NOT NULL,
      account_identifier_masked TEXT NOT NULL,
      routing_or_bank_code TEXT,
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending','verified','rejected')),
      is_default INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payout_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      payout_account_id TEXT NOT NULL REFERENCES payout_accounts(id),
      amount REAL NOT NULL CHECK (amount > 0),
      currency TEXT NOT NULL DEFAULT 'USD',
      provider_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Under Review','Approved','Processing','Paid','Rejected','Failed')),
      idempotency_key TEXT NOT NULL UNIQUE,
      provider_reference TEXT,
      failure_reason TEXT,
      reviewed_by TEXT REFERENCES users(id),
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payout_records (
      id TEXT PRIMARY KEY,
      payout_request_id TEXT NOT NULL UNIQUE REFERENCES payout_requests(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      provider_key TEXT NOT NULL,
      provider_transaction_ref TEXT NOT NULL,
      evidence_json TEXT NOT NULL,
      is_test_mode INTEGER NOT NULL DEFAULT 1,
      confirmed_by TEXT REFERENCES users(id),
      paid_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_webhooks (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL UNIQUE,
      provider_key TEXT NOT NULL,
      event_type TEXT NOT NULL,
      signature_verified INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL,
      processing_status TEXT NOT NULL DEFAULT 'processed' CHECK (processing_status IN ('processed','ignored_duplicate','rejected_signature','failed')),
      received_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Subscriptions & Subscription Payments
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      subscriber_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      monthly_price_usd REAL NOT NULL CHECK (monthly_price_usd > 0),
      status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment','active','past_due','cancelled','refunded')),
      badge_label TEXT NOT NULL DEFAULT 'Supporter',
      current_period_start TEXT,
      current_period_end TEXT,
      auto_renew INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(subscriber_id, creator_id)
    );

    CREATE TABLE IF NOT EXISTS subscription_payments (
      id TEXT PRIMARY KEY,
      subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
      subscriber_id TEXT NOT NULL REFERENCES users(id),
      creator_id TEXT NOT NULL REFERENCES users(id),
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      provider_key TEXT NOT NULL,
      provider_reference TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('confirmed','failed','refunded')),
      is_test_mode INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Virtual Gifts & Star Transactions
    CREATE TABLE IF NOT EXISTS virtual_gifts (
      id TEXT PRIMARY KEY,
      gift_key TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_bn TEXT NOT NULL,
      star_cost INTEGER NOT NULL CHECK (star_cost > 0),
      usd_value REAL NOT NULL CHECK (usd_value > 0),
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS gift_transactions (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL REFERENCES users(id),
      creator_id TEXT NOT NULL REFERENCES users(id),
      post_id TEXT REFERENCES posts(id),
      gift_id TEXT NOT NULL REFERENCES virtual_gifts(id),
      stars_spent INTEGER NOT NULL CHECK (stars_spent > 0),
      usd_gross REAL NOT NULL,
      creator_net REAL NOT NULL,
      platform_share REAL NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','flagged_fraud','refunded')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Advertising System
    CREATE TABLE IF NOT EXISTS ad_accounts (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      business_id TEXT REFERENCES business_accounts(id),
      account_name TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      billing_verified INTEGER NOT NULL DEFAULT 0,
      prepaid_balance REAL NOT NULL DEFAULT 0 CHECK (prepaid_balance >= 0),
      total_spent REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','pending_billing')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ad_campaigns (
      id TEXT PRIMARY KEY,
      ad_account_id TEXT NOT NULL REFERENCES ad_accounts(id) ON DELETE CASCADE,
      advertiser_user_id TEXT NOT NULL REFERENCES users(id),
      campaign_name TEXT NOT NULL,
      objective TEXT NOT NULL CHECK (objective IN ('brand_awareness','website_traffic','engagement','video_views','page_followers','lead_generation')),
      target_countries_json TEXT NOT NULL DEFAULT '["US","BD","GB"]',
      target_languages_json TEXT NOT NULL DEFAULT '["en","bn"]',
      age_min INTEGER NOT NULL DEFAULT 18,
      age_max INTEGER NOT NULL DEFAULT 65,
      interests_json TEXT NOT NULL DEFAULT '["technology","creators"]',
      budget_type TEXT NOT NULL DEFAULT 'daily' CHECK (budget_type IN ('daily','lifetime')),
      budget_amount REAL NOT NULL CHECK (budget_amount >= 5),
      spent_amount REAL NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Pending Review','Approved','Active','Paused','Rejected','Completed')),
      rejection_reason TEXT,
      reviewed_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ad_creatives (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image','video')),
      media_url TEXT NOT NULL,
      primary_text TEXT NOT NULL,
      headline TEXT NOT NULL,
      destination_url TEXT NOT NULL,
      call_to_action TEXT NOT NULL DEFAULT 'Learn More',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ad_impressions (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
      viewer_user_id TEXT REFERENCES users(id),
      creator_host_id TEXT REFERENCES users(id),
      post_id TEXT REFERENCES posts(id),
      cpm_charge REAL NOT NULL,
      is_valid INTEGER NOT NULL DEFAULT 1,
      ip_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ad_clicks (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
      viewer_user_id TEXT REFERENCES users(id),
      cpc_charge REAL NOT NULL,
      is_valid INTEGER NOT NULL DEFAULT 1,
      ip_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Analytics Tables
    CREATE TABLE IF NOT EXISTS page_analytics (
      id TEXT PRIMARY KEY,
      page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      metric_date TEXT NOT NULL,
      impressions INTEGER NOT NULL DEFAULT 0,
      reach INTEGER NOT NULL DEFAULT 0,
      engagement INTEGER NOT NULL DEFAULT 0,
      visits INTEGER NOT NULL DEFAULT 0,
      followers_gained INTEGER NOT NULL DEFAULT 0,
      revenue_usd REAL NOT NULL DEFAULT 0,
      UNIQUE(page_id, metric_date)
    );

    CREATE TABLE IF NOT EXISTS content_analytics (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      metric_date TEXT NOT NULL,
      impressions INTEGER NOT NULL DEFAULT 0,
      reach INTEGER NOT NULL DEFAULT 0,
      views INTEGER NOT NULL DEFAULT 0,
      watch_time_seconds INTEGER NOT NULL DEFAULT 0,
      engagement INTEGER NOT NULL DEFAULT 0,
      revenue_usd REAL NOT NULL DEFAULT 0,
      UNIQUE(post_id, metric_date)
    );

    CREATE TABLE IF NOT EXISTS platform_analytics (
      metric_date TEXT PRIMARY KEY,
      dau INTEGER NOT NULL DEFAULT 0,
      new_registrations INTEGER NOT NULL DEFAULT 0,
      posts_created INTEGER NOT NULL DEFAULT 0,
      ad_revenue REAL NOT NULL DEFAULT 0,
      subscription_revenue REAL NOT NULL DEFAULT 0,
      gift_revenue REAL NOT NULL DEFAULT 0,
      creator_payouts REAL NOT NULL DEFAULT 0
    );

    -- Optional Future-Ready Brand Collaborations Module
    CREATE TABLE IF NOT EXISTS brand_collaborations (
      id TEXT PRIMARY KEY,
      creator_id TEXT NOT NULL REFERENCES users(id),
      brand_name TEXT NOT NULL,
      campaign_title TEXT NOT NULL,
      sponsored_disclosure TEXT NOT NULL DEFAULT 'Paid partnership',
      budget_usd REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','accepted','completed','declined')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Verification, Moderation, Support & Audit Logs
    CREATE TABLE IF NOT EXISTS verification_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL CHECK (entity_type IN ('creator','business','page','identity')),
      entity_id TEXT NOT NULL,
      document_ref TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
      reviewed_by TEXT REFERENCES users(id),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS moderation_reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id),
      target_type TEXT NOT NULL CHECK (target_type IN ('user','post','comment','page','group')),
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('spam','copyright','harassment','policy','fraud')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','under_review','resolved_removed','dismissed','appealed')),
      resolution_note TEXT,
      reviewed_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('payment','account','moderation_appeal','monetization','general')),
      subject TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','resolved','closed')),
      assigned_agent_id TEXT REFERENCES users(id),
      internal_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      is_staff_reply INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT NOT NULL REFERENCES users(id),
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_audit_actor ON admin_audit_logs(actor_user_id);

    CREATE TRIGGER IF NOT EXISTS prevent_audit_update
    BEFORE UPDATE ON admin_audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'admin_audit_logs is immutable');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_audit_delete
    BEFORE DELETE ON admin_audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'admin_audit_logs is immutable');
    END;

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_by TEXT REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS internal_runtime_keys (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe additive column migrations for existing databases
  const safeAlters = [
    `ALTER TABLE users ADD COLUMN cover_url TEXT`,
    `ALTER TABLE users ADD COLUMN work TEXT`,
    `ALTER TABLE users ADD COLUMN city TEXT`,
    `ALTER TABLE users ADD COLUMN birthday TEXT`,
    `ALTER TABLE posts ADD COLUMN media_urls_json TEXT`,
    `ALTER TABLE posts ADD COLUMN audience TEXT NOT NULL DEFAULT 'public'`,
    `ALTER TABLE posts ADD COLUMN feeling TEXT`,
    `ALTER TABLE posts ADD COLUMN location TEXT`,
    `ALTER TABLE messages ADD COLUMN attachment_url TEXT`,
    `ALTER TABLE messages ADD COLUMN reaction TEXT`,
    `ALTER TABLE groups ADD COLUMN cover_url TEXT`,
    `ALTER TABLE posts ADD COLUMN group_id TEXT`,
    `ALTER TABLE pages ADD COLUMN cover_url TEXT`,
    `ALTER TABLE pages ADD COLUMN website TEXT`,
    `ALTER TABLE events ADD COLUMN category TEXT NOT NULL DEFAULT 'Workshop'`,
    `ALTER TABLE events ADD COLUMN cover_url TEXT`,
    `ALTER TABLE events ADD COLUMN is_online INTEGER NOT NULL DEFAULT 0`,
  ];
  for (const sql of safeAlters) {
    try { db.exec(sql); } catch { /* column already exists */ }
  }

  seedInitialData();
  ensureGroupDefaults();
  ensureMarketplaceDefaults();
  ensurePagesAndEventsDefaults();
  ensureSavedAndNotifDefaults();
  ensureCreatorDashboardDefaults();
}

function ensureGroupDefaults() {
  try {
    db.prepare(`UPDATE groups SET cover_url = '/src/assets/images/story_dhaka_street_1796710864952.jpg' WHERE id = 'grp_creators_bd' AND (cover_url IS NULL OR cover_url = '')`).run();

    const alexExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_alex'`).get();
    const nadiaExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_nadia'`).get();
    const tariqExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_fan_tariq'`).get();
    if (!alexExists || !nadiaExists || !tariqExists) return;

    const grpCount = (db.prepare(`SELECT COUNT(*) as cnt FROM groups`).get() as { cnt: number }).cnt;
    if (grpCount <= 1) {
      db.prepare(`
        INSERT OR IGNORE INTO groups (id, owner_user_id, name, description, cover_url, members_count, privacy)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        'grp_studio_gear',
        'usr_creator_alex',
        'Studio Cinematography & Lighting Lab',
        'Share daylight rigs, color grading pipelines, LUT tests, and production breakdowns.',
        '/src/assets/images/cover_creator_studio_1796709436030.jpg',
        2460,
        'public'
      );
      db.prepare(`
        INSERT OR IGNORE INTO groups (id, owner_user_id, name, description, cover_url, members_count, privacy)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        'grp_sound_design',
        'usr_fan_tariq',
        'South Asia Audio & Mastering Guild',
        'Analog preamps, podcast room acoustics, and live session recording tips.',
        '/src/assets/images/story_camera_rig_1796710867759.jpg',
        680,
        'private'
      );
      db.prepare(`INSERT OR IGNORE INTO group_members (id, group_id, user_id) VALUES (?, 'grp_studio_gear', 'usr_creator_alex')`).run(crypto.randomUUID());
      db.prepare(`INSERT OR IGNORE INTO group_members (id, group_id, user_id) VALUES (?, 'grp_studio_gear', 'usr_creator_nadia')`).run(crypto.randomUUID());
      db.prepare(`INSERT OR IGNORE INTO group_members (id, group_id, user_id) VALUES (?, 'grp_creators_bd', 'usr_creator_alex')`).run(crypto.randomUUID());
      db.prepare(`INSERT OR IGNORE INTO group_members (id, group_id, user_id) VALUES (?, 'grp_sound_design', 'usr_fan_tariq')`).run(crypto.randomUUID());
    }

    const groupPostCount = (db.prepare(`SELECT COUNT(*) as cnt FROM posts WHERE group_id IS NOT NULL`).get() as { cnt: number }).cnt;
    if (groupPostCount === 0) {
      const insGp = db.prepare(`
        INSERT OR IGNORE INTO posts (id, author_id, group_id, content, media_type, media_url, audience, status, views_count, likes_count, comments_count, shares_count, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'public', 'published', ?, ?, ?, ?, ?)
      `);
      insGp.run(
        'post_grp_lighting_rig',
        'usr_creator_alex',
        'grp_studio_gear',
        'Weekly gear check-in: what diffusion modifier are you pairing with your key light this month? Drop your favorite softbox or scrim setup below.',
        'image',
        '/src/assets/images/story_camera_rig_1796710867759.jpg',
        640, 42, 3, 4,
        '2026-12-06T14:20:00Z'
      );
      insGp.run(
        'post_grp_dhaka_shoot',
        'usr_creator_nadia',
        'grp_creators_bd',
        'ঢাকা ফিল্মমেকারস মিটআপ আপডেট: আগামী শুক্রবার বিকেলে আমরা আমাদের নতুন ডকুমেন্টারি এডিটিং ওয়ার্কফ্লো এবং সাউন্ড ডিজাইন নিয়ে আলোচনা করব।',
        'image',
        '/src/assets/images/story_dhaka_street_1796710864952.jpg',
        890, 67, 5, 8,
        '2026-12-06T18:10:00Z'
      );
      insGp.run(
        'post_grp_audio_room',
        'usr_fan_tariq',
        'grp_sound_design',
        'Tip for home studio creators: placing 4-inch rockwool panels at your first reflection points cuts room echo way better than thin foam.',
        'text',
        null,
        310, 29, 2, 3,
        '2026-12-07T07:45:00Z'
      );
    }
  } catch {
    // non-fatal seed safeguard
  }
}

function ensureMarketplaceDefaults() {
  try {
    const alexExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_alex'`).get();
    const nadiaExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_nadia'`).get();
    const tariqExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_fan_tariq'`).get();
    const advExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_adv_aurora'`).get();
    if (!alexExists || !nadiaExists || !tariqExists) return;

    const cnt = (db.prepare(`SELECT COUNT(*) as cnt FROM marketplace_listings`).get() as { cnt: number }).cnt;
    if (cnt === 0) {
      const ins = db.prepare(`
        INSERT OR IGNORE INTO marketplace_listings (
          id, seller_id, title, price_usd, category, condition, location, description,
          image_url, images_json, delivery_options, status, views_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)
      `);

      ins.run(
        'mkt_walnut_desk_01',
        'usr_creator_alex',
        'Solid Walnut Studio Desk & Ergonomic Chair Set',
        540,
        'Furniture',
        'used_like_new',
        'Los Angeles, CA',
        'Hand-finished solid walnut editing desk (60" x 30") paired with a breathable black mesh ergonomic task chair. Zero scratches, used in a smoke-free daylight studio. Local pickup preferred.',
        '/src/assets/images/mkt_walnut_desk_1796714451741.jpg',
        JSON.stringify(['/src/assets/images/mkt_walnut_desk_1796714451741.jpg', '/src/assets/images/cover_creator_studio_1796709436030.jpg']),
        'local_pickup',
        184,
        '2026-12-07T09:15:00Z'
      );

      ins.run(
        'mkt_audio_bundle_02',
        'usr_fan_tariq',
        'USB-C Studio Audio Interface + Broadcast Condenser Mic',
        265,
        'Electronics',
        'used_like_new',
        'Chattogram, Bangladesh',
        'Dual-preamp aluminum USB-C interface bundled with an XLR broadcast condenser microphone, shock mount, and braided cable. Tested and ready for podcasts or studio vocals.',
        '/src/assets/images/mkt_audio_interface_1796714452158.jpg',
        JSON.stringify(['/src/assets/images/mkt_audio_interface_1796714452158.jpg']),
        'pickup_or_shipping',
        242,
        '2026-12-07T08:00:00Z'
      );

      ins.run(
        'mkt_ebike_commuter_03',
        'usr_creator_alex',
        'Urban Electric Commuter E-Bike (500W, Leather Saddle)',
        890,
        'Vehicles',
        'used_good',
        'Los Angeles, CA',
        'Matte charcoal pedal-assist commuter e-bike with removable battery, rear pannier bag, front LED headlight, and genuine leather saddle. Roughly 320 miles total. Charger included.',
        '/src/assets/images/mkt_commuter_ebike_1796714454833.jpg',
        JSON.stringify(['/src/assets/images/mkt_commuter_ebike_1796714454833.jpg']),
        'local_pickup',
        319,
        '2026-12-06T19:30:00Z'
      );

      ins.run(
        'mkt_camera_pack_04',
        'usr_creator_nadia',
        'Waxed Canvas & Leather Camera Commuter Backpack',
        135,
        'Apparel',
        'new',
        'Dhaka, Bangladesh',
        'Brand-new weather-resistant olive waxed canvas camera pack with full-grain leather straps, padded 16" laptop sleeve, and side tripod mount. Fits two mirrorless bodies and three lenses.',
        '/src/assets/images/mkt_camera_backpack_1796714454559.jpg',
        JSON.stringify(['/src/assets/images/mkt_camera_backpack_1796714454559.jpg']),
        'pickup_or_shipping',
        167,
        '2026-12-06T15:10:00Z'
      );

      ins.run(
        'mkt_brass_lamp_05',
        'usr_creator_nadia',
        'Mid-Century Ceramic & Brushed Brass Table Lamp',
        95,
        'Home Goods',
        'used_like_new',
        'Dhaka, Bangladesh',
        'Warm glazed ceramic base with brushed brass neck and linen drum shade. Soft 2700K warm LED bulb included. Great for reading corners or video background accents.',
        '/src/assets/images/mkt_brass_lamp_1796714454092.jpg',
        JSON.stringify(['/src/assets/images/mkt_brass_lamp_1796714454092.jpg']),
        'local_pickup',
        112,
        '2026-12-06T11:45:00Z'
      );

      ins.run(
        'mkt_gimbal_rig_06',
        'usr_creator_alex',
        '3-Axis Cinema Gimbal Stabilizer & Cage Kit',
        380,
        'Cameras & Studio',
        'used_like_new',
        'Los Angeles, CA',
        'Carbon-fiber 3-axis motorized gimbal with quick-release baseplate, top handle, and focus motor support. Calibrated and lightly used for two documentary shoots.',
        '/src/assets/images/story_camera_rig_1796710867759.jpg',
        JSON.stringify(['/src/assets/images/story_camera_rig_1796710867759.jpg']),
        'pickup_or_shipping',
        295,
        '2026-12-05T17:20:00Z'
      );

      ins.run(
        'mkt_aurora_monitors_07',
        advExists ? 'usr_adv_aurora' : 'usr_creator_alex',
        'Aurora Studio Reference Wireless Monitors (Pair)',
        420,
        'Electronics',
        'new',
        'Austin, TX',
        'Factory-sealed pair of Aurora Audio low-latency wireless studio monitors engineered for video editors and music producers. Includes desk isolation pads and balanced cables.',
        '/src/assets/images/ad_creative_tech_1796709435449.jpg',
        JSON.stringify(['/src/assets/images/ad_creative_tech_1796709435449.jpg']),
        'shipping',
        408,
        '2026-12-05T13:00:00Z'
      );

      ins.run(
        'mkt_daylight_kit_08',
        'usr_creator_alex',
        'Dual-Key COB Daylight Studio Lighting Kit + Softboxes',
        310,
        'Cameras & Studio',
        'used_good',
        'Los Angeles, CA',
        'Two 150W 5600K Bowens-mount LED lights with 36-inch octagonal softboxes, grids, and heavy-duty C-stands. Quiet fan mode suitable for close mic recording.',
        '/src/assets/images/cover_creator_studio_1796709436030.jpg',
        JSON.stringify(['/src/assets/images/cover_creator_studio_1796709436030.jpg']),
        'local_pickup',
        219,
        '2026-12-04T16:40:00Z'
      );

      db.prepare(`INSERT OR IGNORE INTO marketplace_saved (id, user_id, listing_id) VALUES (?, 'usr_creator_alex', 'mkt_audio_bundle_02')`).run(crypto.randomUUID());
      db.prepare(`INSERT OR IGNORE INTO marketplace_saved (id, user_id, listing_id) VALUES (?, 'usr_creator_alex', 'mkt_camera_pack_04')`).run(crypto.randomUUID());
    }
  } catch {
    // non-fatal seed safeguard
  }
}

function ensurePagesAndEventsDefaults() {
  try {
    const alexExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_alex'`).get();
    const nadiaExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_nadia'`).get();
    const tariqExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_fan_tariq'`).get();
    const advExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_adv_aurora'`).get();
    if (!alexExists || !nadiaExists || !tariqExists) return;

    // Backfill default covers/avatars on existing pages
    db.prepare(`
      UPDATE pages
      SET cover_url = COALESCE(NULLIF(cover_url, ''), '/src/assets/images/cover_creator_studio_1796709436030.jpg'),
          avatar_url = COALESCE(NULLIF(avatar_url, ''), '/src/assets/images/avatar_creator_alex_1796709435588.jpg'),
          website = COALESCE(NULLIF(website, ''), 'https://mercermedia.freebook.social')
      WHERE id = 'page_mercer_studio'
    `).run();

    const pageCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM pages`).get() as { cnt: number }).cnt;
    if (pageCnt <= 1) {
      db.prepare(`
        INSERT OR IGNORE INTO pages (id, owner_user_id, name, category, description, avatar_url, cover_url, website, is_verified, monetization_enabled, followers_count, page_visits)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
      `).run(
        'page_dhaka_visuals',
        'usr_creator_nadia',
        'Dhaka Visuals Collective',
        'Documentary & Arts',
        'Independent documentary storytelling, heritage craft films, and community screenings across South Asia.',
        '/src/assets/images/avatar_creator_nadia_1796709435008.jpg',
        '/src/assets/images/story_dhaka_street_1796710864952.jpg',
        'https://dhakavisuals.freebook.social',
        8450,
        2940
      );

      db.prepare(`
        INSERT OR IGNORE INTO pages (id, owner_user_id, name, category, description, avatar_url, cover_url, website, is_verified, monetization_enabled, followers_count, page_visits)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
      `).run(
        'page_aurora_audio',
        advExists ? 'usr_adv_aurora' : 'usr_fan_tariq',
        'Aurora Audio Labs',
        'Audio Hardware & Engineering',
        'Wireless studio monitors, acoustic room design notes, and creator audio workflows.',
        '/src/assets/images/ad_creative_tech_1796709435449.jpg',
        '/src/assets/images/mkt_audio_interface_1796714452158.jpg',
        'https://auroralabs.example.com',
        5200,
        1620
      );
    }

    // Seed initial page followers
    db.prepare(`INSERT OR IGNORE INTO page_followers (id, page_id, user_id) VALUES (?, 'page_mercer_studio', 'usr_creator_nadia')`).run(crypto.randomUUID());
    db.prepare(`INSERT OR IGNORE INTO page_followers (id, page_id, user_id) VALUES (?, 'page_mercer_studio', 'usr_fan_tariq')`).run(crypto.randomUUID());
    db.prepare(`INSERT OR IGNORE INTO page_followers (id, page_id, user_id) VALUES (?, 'page_dhaka_visuals', 'usr_creator_alex')`).run(crypto.randomUUID());
    db.prepare(`INSERT OR IGNORE INTO page_followers (id, page_id, user_id) VALUES (?, 'page_dhaka_visuals', 'usr_fan_tariq')`).run(crypto.randomUUID());

    // Backfill event covers & categories
    db.prepare(`
      UPDATE events
      SET cover_url = COALESCE(NULLIF(cover_url, ''), '/src/assets/images/cover_creator_studio_1796709436030.jpg'),
          category = 'Workshop',
          is_online = 1
      WHERE id = 'evt_creator_summit'
    `).run();

    db.prepare(`
      UPDATE events
      SET cover_url = COALESCE(NULLIF(cover_url, ''), '/src/assets/images/story_dhaka_street_1796710864952.jpg'),
          category = 'Meetup',
          is_online = 0
      WHERE id = 'evt_dhaka_doc'
    `).run();

    const evtCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM events`).get() as { cnt: number }).cnt;
    if (evtCnt <= 2) {
      db.prepare(`
        INSERT OR IGNORE INTO events (id, creator_id, title, category, location, event_date, description, cover_url, is_online, attendees_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        'evt_audio_clinic',
        'usr_fan_tariq',
        'Studio Acoustics & Podcast Vocal Mastering Clinic',
        'Music & Audio',
        'Freebook Live · Chattogram & Global',
        '2026-12-26 19:00',
        'Hands-on EQ, compression, and microphone placement session for creators recording in untreated home studios.',
        '/src/assets/images/mkt_audio_interface_1796714452158.jpg',
        94
      );
    }

    // Seed initial RSVPs and Invitations
    db.prepare(`INSERT OR IGNORE INTO event_rsvps (id, event_id, user_id, status) VALUES (?, 'evt_creator_summit', 'usr_creator_alex', 'going')`).run(crypto.randomUUID());
    db.prepare(`INSERT OR IGNORE INTO event_rsvps (id, event_id, user_id, status) VALUES (?, 'evt_creator_summit', 'usr_creator_nadia', 'going')`).run(crypto.randomUUID());
    db.prepare(`INSERT OR IGNORE INTO event_rsvps (id, event_id, user_id, status) VALUES (?, 'evt_dhaka_doc', 'usr_creator_nadia', 'going')`).run(crypto.randomUUID());
    db.prepare(`INSERT OR IGNORE INTO event_rsvps (id, event_id, user_id, status) VALUES (?, 'evt_dhaka_doc', 'usr_fan_tariq', 'interested')`).run(crypto.randomUUID());

    const invCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM event_invitations`).get() as { cnt: number }).cnt;
    if (invCnt === 0) {
      db.prepare(`
        INSERT OR IGNORE INTO event_invitations (id, event_id, inviter_id, invitee_id, status)
        VALUES (?, 'evt_dhaka_doc', 'usr_creator_nadia', 'usr_creator_alex', 'pending')
      `).run(crypto.randomUUID());
      db.prepare(`
        INSERT OR IGNORE INTO event_invitations (id, event_id, inviter_id, invitee_id, status)
        VALUES (?, 'evt_audio_clinic', 'usr_fan_tariq', 'usr_creator_alex', 'pending')
      `).run(crypto.randomUUID());
      db.prepare(`
        INSERT OR IGNORE INTO event_invitations (id, event_id, inviter_id, invitee_id, status)
        VALUES (?, 'evt_creator_summit', 'usr_creator_alex', 'usr_fan_tariq', 'pending')
      `).run(crypto.randomUUID());
    }
  } catch {
    // non-fatal seed safeguard
  }
}

function ensureSavedAndNotifDefaults() {
  try {
    const alexExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_alex'`).get();
    const docExists = db.prepare(`SELECT id FROM posts WHERE id = 'post_dhaka_doc'`).get();
    const studioExists = db.prepare(`SELECT id FROM posts WHERE id = 'post_studio_tour'`).get();
    if (!alexExists || !docExists) return;

    const savedCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM saved_posts`).get() as { cnt: number }).cnt;
    if (savedCnt === 0) {
      db.prepare(`INSERT OR IGNORE INTO saved_posts (id, user_id, post_id) VALUES (?, 'usr_creator_alex', 'post_dhaka_doc')`).run(crypto.randomUUID());
      if (studioExists) {
        db.prepare(`INSERT OR IGNORE INTO saved_posts (id, user_id, post_id) VALUES (?, 'usr_creator_nadia', 'post_studio_tour')`).run(crypto.randomUUID());
      }
    }

    const reactCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM reactions`).get() as { cnt: number }).cnt;
    if (reactCnt === 0) {
      db.prepare(`INSERT OR IGNORE INTO reactions (id, post_id, user_id, reaction_type) VALUES (?, 'post_dhaka_doc', 'usr_creator_alex', 'love')`).run(crypto.randomUUID());
      if (studioExists) {
        db.prepare(`INSERT OR IGNORE INTO reactions (id, post_id, user_id, reaction_type) VALUES (?, 'post_studio_tour', 'usr_creator_nadia', 'celebrate')`).run(crypto.randomUUID());
      }
    }
  } catch {
    // non-fatal seed safeguard
  }
}

function ensureCreatorDashboardDefaults() {
  try {
    const alexExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_alex'`).get();
    const nadiaExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_creator_nadia'`).get();
    const tariqExists = db.prepare(`SELECT id FROM users WHERE id = 'usr_fan_tariq'`).get();
    if (!alexExists || !nadiaExists || !tariqExists) return;

    // Seed active subscription from Tariq -> Alex if subscriptions table is empty
    const subCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM subscriptions`).get() as { cnt: number }).cnt;
    if (subCnt === 0) {
      const subId = 'sub_seed_tariq_alex';
      const periodStart = '2026-12-01T10:00:00Z';
      const periodEnd = '2027-01-01T10:00:00Z';
      db.prepare(`
        INSERT OR IGNORE INTO subscriptions (id, subscriber_id, creator_id, monthly_price_usd, status, badge_label, current_period_start, current_period_end, auto_renew)
        VALUES (?, 'usr_fan_tariq', 'usr_creator_alex', 4.99, 'active', 'Creator Supporter', ?, ?, 1)
      `).run(subId, periodStart, periodEnd);
      db.prepare(`
        INSERT OR IGNORE INTO subscription_payments (id, subscription_id, subscriber_id, creator_id, amount, currency, provider_key, provider_reference, idempotency_key, status, is_test_mode, created_at)
        VALUES (?, ?, 'usr_fan_tariq', 'usr_creator_alex', 4.99, 'USD', 'bkash', 'TEST_BKASH_SEED01', 'seed_sub_pay_01', 'confirmed', 1, ?)
      `).run(crypto.randomUUID(), subId, periodStart);
    }

    // Seed gift transactions to Alex if gift_transactions table is empty
    const giftTxCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM gift_transactions`).get() as { cnt: number }).cnt;
    if (giftTxCnt === 0) {
      const starGift = db.prepare(`SELECT id FROM virtual_gifts WHERE gift_key = 'blue_star'`).get() as { id: string } | undefined;
      const lensGift = db.prepare(`SELECT id FROM virtual_gifts WHERE gift_key = 'studio_camera'`).get() as { id: string } | undefined;
      if (starGift) {
        db.prepare(`
          INSERT OR IGNORE INTO gift_transactions (id, sender_id, creator_id, post_id, gift_id, stars_spent, usd_gross, creator_net, platform_share, idempotency_key, status, created_at)
          VALUES (?, 'usr_fan_tariq', 'usr_creator_alex', 'post_studio_tour', ?, 50, 0.50, 0.35, 0.15, 'seed_gift_01', 'completed', '2026-12-04T18:10:00Z')
        `).run(crypto.randomUUID(), starGift.id);
      }
      if (lensGift) {
        db.prepare(`
          INSERT OR IGNORE INTO gift_transactions (id, sender_id, creator_id, post_id, gift_id, stars_spent, usd_gross, creator_net, platform_share, idempotency_key, status, created_at)
          VALUES (?, 'usr_creator_nadia', 'usr_creator_alex', 'post_studio_tour', ?, 500, 5.00, 3.50, 1.50, 'seed_gift_02', 'completed', '2026-12-05T19:20:00Z')
        `).run(crypto.randomUUID(), lensGift.id);
      }
    }

    // Seed creator ad account & campaigns for Alex if none exist yet
    const alexCampCnt = (db.prepare(`SELECT COUNT(*) as cnt FROM ad_campaigns WHERE advertiser_user_id = 'usr_creator_alex'`).get() as { cnt: number }).cnt;
    if (alexCampCnt === 0) {
      let alexAdAcc = db.prepare(`SELECT id FROM ad_accounts WHERE owner_user_id = 'usr_creator_alex'`).get() as { id: string } | undefined;
      if (!alexAdAcc) {
        const accId = 'ad_acc_alex';
        db.prepare(`
          INSERT OR IGNORE INTO ad_accounts (id, owner_user_id, account_name, currency, billing_verified, prepaid_balance, total_spent, status)
          VALUES (?, 'usr_creator_alex', 'Alex Mercer Creator Ads', 'USD', 1, 450.00, 128.40, 'active')
        `).run(accId);
        alexAdAcc = { id: accId };
      } else {
        db.prepare(`UPDATE ad_accounts SET billing_verified = 1, prepaid_balance = CASE WHEN prepaid_balance <= 0 THEN 450.00 ELSE prepaid_balance END, status = 'active' WHERE id = ?`).run(alexAdAcc.id);
      }

      const c1 = 'camp_alex_studio_01';
      const c2 = 'camp_alex_luts_02';
      db.prepare(`
        INSERT OR IGNORE INTO ad_campaigns (id, ad_account_id, advertiser_user_id, campaign_name, objective, target_countries_json, target_languages_json, age_min, age_max, interests_json, budget_type, budget_amount, spent_amount, start_date, end_date, status)
        VALUES (?, ?, 'usr_creator_alex', 'Daylight Studio Workflow Series', 'video_views', '["US","GB","CA"]', '["en"]', 18, 48, '["filmmaking","lighting","creators"]', 'daily', 35.00, 84.20, '2026-12-01', '2026-12-28', 'Active')
      `).run(c1, alexAdAcc.id);
      db.prepare(`
        INSERT OR IGNORE INTO ad_creatives (id, campaign_id, media_type, media_url, primary_text, headline, destination_url, call_to_action)
        VALUES (?, ?, 'image', '/src/assets/images/cover_creator_studio_1796709436030.jpg', 'Master dual-key studio lighting and cinema color grading in 12 minutes.', 'Studio Lighting & Color Pipeline', 'https://mercerstudio.example.com/lighting', 'Watch Now')
      `).run(crypto.randomUUID(), c1);

      db.prepare(`
        INSERT OR IGNORE INTO ad_campaigns (id, ad_account_id, advertiser_user_id, campaign_name, objective, target_countries_json, target_languages_json, age_min, age_max, interests_json, budget_type, budget_amount, spent_amount, start_date, end_date, status)
        VALUES (?, ?, 'usr_creator_alex', 'Creator LUT Pack Q4 Retargeting', 'website_traffic', '["US","BD","GB","SG"]', '["en","bn"]', 20, 50, '["color grading","video editing"]', 'lifetime', 200.00, 44.20, '2026-11-24', '2026-12-20', 'Paused')
      `).run(c2, alexAdAcc.id);
      db.prepare(`
        INSERT OR IGNORE INTO ad_creatives (id, campaign_id, media_type, media_url, primary_text, headline, destination_url, call_to_action)
        VALUES (?, ?, 'image', '/src/assets/images/story_camera_rig_1796710867759.jpg', 'Subscriber-ready cinema LUTs calibrated for log footage and creator shoots.', 'Download 2026 Studio Color LUTs', 'https://mercerstudio.example.com/luts', 'Learn More')
      `).run(crypto.randomUUID(), c2);

      const insImp = db.prepare(`INSERT INTO ad_impressions (id, campaign_id, viewer_user_id, creator_host_id, post_id, cpm_charge, is_valid, created_at) VALUES (?, ?, 'usr_fan_tariq', 'usr_creator_nadia', 'post_dhaka_doc', 0.012, 1, ?)`);
      for (let i = 0; i < 18; i++) {
        insImp.run(crypto.randomUUID(), i < 12 ? c1 : c2, `2026-12-0${(i % 7) + 1}T10:30:00Z`);
      }
      const insClk = db.prepare(`INSERT INTO ad_clicks (id, campaign_id, viewer_user_id, cpc_charge, is_valid, created_at) VALUES (?, ?, 'usr_fan_tariq', 0.42, 1, ?)`);
      for (let i = 0; i < 6; i++) {
        insClk.run(crypto.randomUUID(), i < 4 ? c1 : c2, `2026-12-0${(i % 6) + 2}T14:15:00Z`);
      }
    }
  } catch {
    // non-fatal seed safeguard
  }
}

function seedInitialData() {
  const existingPrograms = db.prepare('SELECT COUNT(*) as cnt FROM monetization_programs').get() as { cnt: number };
  if (existingPrograms.cnt === 0) {
    const insertProgram = db.prepare(`
      INSERT INTO monetization_programs (
        id, program_key, title_en, title_bn, description_en, description_bn,
        is_enabled, is_optional, min_followers, min_video_views, min_watch_time_minutes,
        min_account_age_days, min_original_score, max_policy_violations,
        require_payment_verification, allowed_countries_json,
        creator_share_pct, platform_share_pct, provider_fee_pct, tax_withholding_pct, refund_policy
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertProgram.run(
      crypto.randomUUID(),
      'video_content_ads',
      'Video & Content Advertising',
      'ভিডিও এবং কন্টেন্ট বিজ্ঞাপন',
      'Earn configurable ad revenue share from valid monetized video and feed ad placements.',
      'বৈধ মনিটাইজড ভিডিও এবং ফিড বিজ্ঞাপন থেকে নির্ধারিত আয়ের অংশ অর্জন করুন।',
      1, 0, 1000, 5000, 300, 30, 80, 0, 1,
      JSON.stringify(['US', 'GB', 'CA', 'AU', 'BD', 'IN', 'DE', 'SG']),
      70.0, 30.0, 2.9, 0.0, 'deduct_from_pending'
    );

    insertProgram.run(
      crypto.randomUUID(),
      'creator_subscriptions',
      'Creator Subscriptions',
      'ক্রিয়েটর সাবস্ক্রিপশন',
      'Offer monthly fan memberships with subscriber badges and exclusive subscriber-only posts.',
      'সাবস্ক্রাইবার ব্যাজ এবং এক্সক্লুসিভ পোস্ট সহ মাসিক ফ্যান মেম্বারশিপ অফার করুন।',
      1, 0, 500, 1000, 120, 14, 80, 0, 1,
      JSON.stringify(['US', 'GB', 'CA', 'AU', 'BD', 'IN', 'DE', 'SG']),
      70.0, 30.0, 2.9, 0.0, 'deduct_from_pending'
    );

    insertProgram.run(
      crypto.randomUUID(),
      'stars_virtual_gifts',
      'Stars & Virtual Gifts',
      'স্টার এবং ভার্চুয়াল গিফট',
      'Receive virtual gifts purchased with Stars from viewers on your posts and videos.',
      'আপনার পোস্ট এবং ভিডিওতে দর্শকদের কাছ থেকে স্টার দিয়ে কেনা ভার্চুয়াল গিফট গ্রহণ করুন।',
      1, 0, 250, 500, 60, 7, 75, 0, 1,
      JSON.stringify(['US', 'GB', 'CA', 'AU', 'BD', 'IN', 'DE', 'SG']),
      70.0, 30.0, 2.9, 0.0, 'deduct_from_pending'
    );

    insertProgram.run(
      crypto.randomUUID(),
      'brand_collaborations',
      'Brand Collaborations (Optional)',
      'ব্র্যান্ড কোলাবোরেশন (ঐচ্ছিক)',
      'Future-ready creator partnership and paid disclosure tools.',
      'ভবিষ্যৎ-প্রস্তুত ক্রিয়েটর পার্টনারশিপ এবং স্পন্সরড কন্টেন্ট টুলস।',
      1, 1, 2500, 10000, 600, 30, 85, 0, 1,
      JSON.stringify(['US', 'GB', 'CA', 'AU', 'BD', 'IN']),
      85.0, 15.0, 2.9, 0.0, 'deduct_from_pending'
    );
  }

  // Business Roles
  const roleCount = db.prepare('SELECT COUNT(*) as cnt FROM business_roles').get() as { cnt: number };
  if (roleCount.cnt === 0) {
    const insertRole = db.prepare('INSERT INTO business_roles (id, role_key, label, permissions_json) VALUES (?, ?, ?, ?)');
    insertRole.run(crypto.randomUUID(), 'Business Owner', 'Business Owner', JSON.stringify(['manage_business', 'manage_team', 'manage_billing', 'manage_ads', 'publish', 'moderate', 'analytics']));
    insertRole.run(crypto.randomUUID(), 'Admin', 'Admin', JSON.stringify(['manage_team', 'manage_ads', 'publish', 'moderate', 'analytics']));
    insertRole.run(crypto.randomUUID(), 'Editor', 'Editor', JSON.stringify(['publish', 'moderate', 'analytics']));
    insertRole.run(crypto.randomUUID(), 'Moderator', 'Moderator', JSON.stringify(['moderate']));
    insertRole.run(crypto.randomUUID(), 'Analyst', 'Analyst', JSON.stringify(['analytics']));
    insertRole.run(crypto.randomUUID(), 'Advertiser', 'Advertiser', JSON.stringify(['manage_ads', 'analytics']));
  }

  // Virtual Gifts Catalog
  const giftCount = db.prepare('SELECT COUNT(*) as cnt FROM virtual_gifts').get() as { cnt: number };
  if (giftCount.cnt === 0) {
    const insertGift = db.prepare('INSERT INTO virtual_gifts (id, gift_key, name_en, name_bn, star_cost, usd_value, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)');
    insertGift.run(crypto.randomUUID(), 'blue_star', 'Blue Star', 'ব্লু স্টার', 50, 0.50);
    insertGift.run(crypto.randomUUID(), 'applause', 'Standing Ovation', 'করতালি', 150, 1.50);
    insertGift.run(crypto.randomUUID(), 'studio_camera', 'Cinema Lens', 'সিনেমা লেন্স', 500, 5.00);
    insertGift.run(crypto.randomUUID(), 'golden_crown', 'Creator Crown', 'ক্রিয়েটর ক্রাউন', 1500, 15.00);
  }

  // Platform Settings
  const settingsCount = db.prepare('SELECT COUNT(*) as cnt FROM platform_settings').get() as { cnt: number };
  if (settingsCount.cnt === 0) {
    const insertSetting = db.prepare('INSERT INTO platform_settings (key, value_json) VALUES (?, ?)');
    insertSetting.run('site_name', JSON.stringify('Freebook'));
    insertSetting.run('theme_accent', JSON.stringify('#1877F2'));
    insertSetting.run('maintenance_mode', JSON.stringify(false));
    insertSetting.run('registration_enabled', JSON.stringify(true));
    insertSetting.run('min_withdrawal_usd', JSON.stringify(25.00));
    insertSetting.run('payout_frequency', JSON.stringify('monthly_or_on_demand'));
    insertSetting.run('supported_currencies', JSON.stringify(['USD', 'BDT', 'EUR', 'GBP']));
    insertSetting.run('provider_country_matrix', JSON.stringify({
      stripe: ['US', 'GB', 'CA', 'AU', 'DE', 'SG'],
      paypal: ['US', 'GB', 'CA', 'AU', 'DE', 'SG', 'IN'],
      bkash: ['BD'],
      nagad: ['BD'],
      bank_transfer: ['US', 'GB', 'CA', 'AU', 'DE', 'SG', 'IN', 'BD'],
    }));
  }

  // Seed realistic initial accounts & records only if no users exist yet
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (userCount.cnt === 0) {
    const alexId = 'usr_creator_alex';
    const nadiaId = 'usr_creator_nadia';
    const fanId = 'usr_fan_tariq';
    const advId = 'usr_adv_aurora';
    const finId = 'usr_staff_finance';
    const modId = 'usr_staff_mod';

    // Default test-mode demo password is 'FreebookDemo2026!' (scrypt hashed) - NOT used for Super Admin (Super Admin uses env ADMIN_PASSCODE or first-run claim!)
    const demoPass = hashPasswordSync('FreebookDemo2026!');

    const insertUser = db.prepare(`
      INSERT INTO users (id, email, username, full_name, password_hash, role, account_status, is_verified, country, language, avatar_url, cover_url, bio, work, city, birthday, star_balance, followers_count, following_count, profile_visits, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run(alexId, 'alex@freebook.social', 'alex_studio', 'Alex Mercer', demoPass, 'creator', 1, 'US', 'en', '/src/assets/images/avatar_creator_alex_1796709435588.jpg', '/src/assets/images/cover_creator_studio_1796709436030.jpg', 'Filmmaker, tech reviewer, and Freebook Creator Studio educator.', 'Director at Mercer Media Collective', 'Los Angeles, CA', 'Dec 12', 600, 14820, 214, 3420, "2026-06-15T10:00:00Z");
    insertUser.run(nadiaId, 'nadia@freebook.social', 'nadia_dhaka', 'Nadia Rahman', demoPass, 'creator', 1, 'BD', 'bn', '/src/assets/images/avatar_creator_nadia_1796709435008.jpg', '/src/assets/images/cover_profile_urban_1796710866199.jpg', 'Documentary storyteller & digital media producer from Dhaka.', 'Lead Producer at Dhaka Visuals', 'Dhaka, Bangladesh', 'Dec 08', 1200, 8450, 189, 2190, "2026-07-01T10:00:00Z");
    insertUser.run(fanId, 'tariq@freebook.social', 'tariq_bd', 'Tariq Hasan', demoPass, 'user', 0, 'BD', 'bn', '/src/assets/images/avatar_tariq_engineer_1796710865025.jpg', '/src/assets/images/cover_profile_urban_1796710866199.jpg', 'Audio engineer and Freebook community supporter.', 'Mastering Engineer', 'Chattogram, Bangladesh', 'Jan 19', 2500, 142, 86, 44, "2026-09-10T10:00:00Z");
    insertUser.run(advId, 'ads@auroralabs.io', 'aurora_audio', 'Aurora Audio Labs', demoPass, 'advertiser', 1, 'US', 'en', '/src/assets/images/ad_creative_tech_1796709435449.jpg', '/src/assets/images/cover_creator_studio_1796709436030.jpg', 'Precision wireless studio monitors & acoustics.', 'Audio Hardware Brand', 'Austin, TX', null, 0, 5200, 12, 890, "2026-08-05T10:00:00Z");
    insertUser.run(finId, 'finance@freebook.social', 'finance_lead', 'Samira Khan', demoPass, 'finance_admin', 1, 'BD', 'en', null, '/src/assets/images/cover_profile_urban_1796710866199.jpg', 'Freebook Treasury & Payout Operations.', 'Finance Operations Lead', 'Dhaka, Bangladesh', null, 0, 0, 0, 0, "2026-05-01T10:00:00Z");
    insertUser.run(modId, 'trust@freebook.social', 'trust_mod', 'David Chen', demoPass, 'content_moderator', 1, 'GB', 'en', null, '/src/assets/images/cover_profile_urban_1796710866199.jpg', 'Trust, Safety & Ad Compliance Review.', 'Trust & Safety Specialist', 'London, UK', null, 0, 0, 0, 0, "2026-05-01T10:00:00Z");

    // Professional Profiles
    db.prepare(`
      INSERT INTO professional_profiles (id, user_id, is_active, category, headline, subscription_price_usd, subscription_enabled, ads_monetization_enabled, gifts_enabled, brand_collab_open, activated_at)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), alexId, 'Video Creator', 'Cinema Camera Breakdowns & Production Workflows', 4.99, 1, 1, 1, 1, "2026-09-01T12:00:00Z");

    db.prepare(`
      INSERT INTO professional_profiles (id, user_id, is_active, category, headline, subscription_price_usd, subscription_enabled, ads_monetization_enabled, gifts_enabled, brand_collab_open, activated_at)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), nadiaId, 'Documentary Filmmaker', 'Stories from South Asia in 4K', 3.99, 1, 1, 1, 1, "2026-09-15T12:00:00Z");

    // Business Account & Page
    const bizId = 'biz_studio_1';
    db.prepare('INSERT INTO business_accounts (id, owner_user_id, business_name, legal_name, country, verification_status) VALUES (?, ?, ?, ?, ?, ?)').run(bizId, alexId, 'Mercer Media Collective', 'Mercer Media LLC', 'US', 'verified');
    db.prepare('INSERT INTO business_members (id, business_id, user_id, role_key) VALUES (?, ?, ?, ?)').run(crypto.randomUUID(), bizId, alexId, 'Business Owner');
    db.prepare('INSERT INTO business_members (id, business_id, user_id, role_key) VALUES (?, ?, ?, ?)').run(crypto.randomUUID(), bizId, nadiaId, 'Editor');

    const pageId = 'page_mercer_studio';
    db.prepare('INSERT INTO pages (id, owner_user_id, business_id, name, category, description, is_verified, monetization_enabled, followers_count, page_visits) VALUES (?, ?, ?, ?, ?, ?, 1, 1, 12400, 4820)').run(pageId, alexId, bizId, 'Mercer Production Lab', 'Media & Studio', 'Behind-the-scenes gear tests, LUTs, and sound design sessions.');

    db.prepare('INSERT INTO groups (id, owner_user_id, name, description, members_count, privacy) VALUES (?, ?, ?, ?, 1840, ?)').run('grp_creators_bd', nadiaId, 'Bangladesh Independent Filmmakers', 'Collaborative community for documentary directors and editors.', 'public');

    // Posts (Videos, Articles, Subscriber-Only, Draft, Scheduled)
    const p1 = 'post_studio_tour';
    const p2 = 'post_dhaka_doc';
    const p3 = 'post_sub_only_luts';
    const p4 = 'post_draft_audio';
    const p5 = 'post_scheduled_2026';

    const insertPost = db.prepare(`
      INSERT INTO posts (id, author_id, page_id, content, media_type, media_url, status, scheduled_for, is_subscriber_only, monetization_enabled, views_count, impressions_count, reach_count, watch_time_seconds, likes_count, comments_count, shares_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPost.run(p1, alexId, pageId, 'Just wrapped lighting calibration in the new daylight studio. Full breakdown of our dual-key setup and dynamic range test is live for all creators.', 'video', '/src/assets/images/cover_creator_studio_1796709436030.jpg', 'published', null, 0, 18420, 32100, 24500, 114200, 940, 64, 112, "2026-12-03T14:00:00Z");
    insertPost.run(p2, nadiaId, null, 'ঢাকার পুরনো শহরের কারিগরদের নিয়ে আমাদের নতুন ডকুমেন্টারি প্রজেক্টের বিহাইন্ড-দ্য-সিনস। New short documentary cut exploring heritage craft studios.', 'video', '/src/assets/images/story_dhaka_street_1796710864952.jpg', 'published', null, 0, 11250, 19800, 15200, 68400, 720, 48, 88, "2026-12-04T16:30:00Z");
    insertPost.run(p3, alexId, pageId, '[Subscribers Exclusive] Download our 2026 Studio Color Pipeline Guide + raw camera log presets and full lighting diagram.', 'image', '/src/assets/images/cover_creator_studio_1796709436030.jpg', 'published', null, 1, 2140, 3400, 2900, 14800, 310, 29, 14, "2026-12-05T11:00:00Z");
    insertPost.run(p4, alexId, pageId, 'Draft: Comparing condenser vs ribbon microphones in untreated home rooms.', 'text', null, 'draft', null, 0, 0, 0, 0, 0, 0, 0, 0, "2026-12-06T09:00:00Z");
    insertPost.run(p5, nadiaId, null, 'Scheduled: Q1 2026 Creator Monetization Workshop — Live Q&A in English & বাংলা.', 'text', null, 'scheduled', "2026-12-12T15:00:00Z", 0, 0, 0, 0, 0, 0, 0, 0, "2026-12-06T12:00:00Z");
    insertPost.run('post_story_alex', alexId, null, 'On set testing the new gimbal stabilizer rig!', 'story', '/src/assets/images/story_camera_rig_1796710867759.jpg', 'published', null, 0, 1420, 1900, 1750, 1200, 84, 4, 2, "2026-12-07T08:00:00Z");
    insertPost.run('post_story_nadia', nadiaId, null, 'Morning light in Old Dhaka artisan quarter.', 'story', '/src/assets/images/story_dhaka_street_1796710864952.jpg', 'published', null, 0, 980, 1300, 1180, 900, 71, 3, 1, "2026-12-07T09:30:00Z");
    insertPost.run('post_story_tariq', fanId, null, 'Late-night mix session with analog preamps.', 'story', '/src/assets/images/avatar_tariq_engineer_1796710865025.jpg', 'published', null, 0, 310, 480, 420, 300, 29, 2, 0, "2026-12-07T11:00:00Z");

    db.prepare('INSERT INTO comments (id, post_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)').run(crypto.randomUUID(), p1, nadiaId, 'The window diffusion ratio looks super clean in this setup.', "2026-12-03T15:10:00Z");
    db.prepare('INSERT INTO comments (id, post_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)').run(crypto.randomUUID(), p2, fanId, 'অসাধারণ কাজ হয়েছে আপু! পরের পর্বের অপেক্ষায় রইলাম।', "2026-12-04T17:15:00Z");

    // Friendships, Notifications & Events
    db.prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?, ?, ?, 'accepted')`).run(crypto.randomUUID(), alexId, nadiaId);
    db.prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?, ?, ?, 'accepted')`).run(crypto.randomUUID(), alexId, fanId);
    db.prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?, ?, ?, 'pending')`).run(crypto.randomUUID(), advId, alexId);
    db.prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?, ?, ?, 'pending')`).run(crypto.randomUUID(), fanId, nadiaId);

    db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id, is_read) VALUES (?, ?, ?, 'comment', 'Nadia Rahman commented on your studio video.', 'post', ?, 0)`).run(crypto.randomUUID(), alexId, nadiaId, p1);
    db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id, is_read) VALUES (?, ?, ?, 'friend_request', 'Aurora Audio Labs sent you a friend request.', 'user', ?, 0)`).run(crypto.randomUUID(), alexId, advId, advId);
    db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id, is_read) VALUES (?, ?, ?, 'monetization', 'Your Video & Content Ads monetization is active.', 'monetization', 'video_content_ads', 1)`).run(crypto.randomUUID(), alexId, finId);
    db.prepare(`INSERT INTO notifications (id, user_id, actor_id, type, title, target_type, target_id, is_read) VALUES (?, ?, ?, 'comment', 'Tariq Hasan commented on your Dhaka documentary post.', 'post', ?, 0)`).run(crypto.randomUUID(), nadiaId, fanId, p2);

    db.prepare(`INSERT INTO events (id, creator_id, title, location, event_date, description, attendees_count) VALUES (?, ?, ?, ?, ?, ?, ?)`).run('evt_creator_summit', alexId, 'Freebook Creator Studio Lighting & Color Workshop', 'Live Stream · Los Angeles & Dhaka', '2026-12-18 18:00', 'Practical camera dynamic range and audio mastering walkthrough for creators.', 342);
    db.prepare(`INSERT INTO events (id, creator_id, title, location, event_date, description, attendees_count) VALUES (?, ?, ?, ?, ?, ?, ?)`).run('evt_dhaka_doc', nadiaId, 'South Asia Documentary Storytelling Meetup', 'Dhanmondi Studio, Dhaka', '2026-12-22 16:30', 'Screening and Q&A with independent creators and filmmakers.', 128);
    db.prepare(`INSERT INTO group_members (id, group_id, user_id) VALUES (?, 'grp_creators_bd', ?)`).run(crypto.randomUUID(), nadiaId);
    db.prepare(`INSERT INTO group_members (id, group_id, user_id) VALUES (?, 'grp_creators_bd', ?)`).run(crypto.randomUUID(), fanId);

    // Payout Accounts (Verified)
    const paAlex = 'pa_alex_stripe';
    const paNadia = 'pa_nadia_bkash';
    db.prepare('INSERT INTO payout_accounts (id, user_id, provider_key, country, currency, account_holder_name, account_identifier_masked, routing_or_bank_code, verification_status, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)').run(paAlex, alexId, 'stripe', 'US', 'USD', 'Alex Mercer', 'acct_****8821', 'ACH-021000021', 'verified');
    db.prepare('INSERT INTO payout_accounts (id, user_id, provider_key, country, currency, account_holder_name, account_identifier_masked, routing_or_bank_code, verification_status, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)').run(paNadia, nadiaId, 'bkash', 'BD', 'BDT', 'Nadia Rahman', '+88017****4920', 'BKASH-MERCHANT-BD', 'verified');

    // Creator Applications (Approved for Alex & Nadia)
    db.prepare('INSERT INTO creator_applications (id, user_id, program_key, eligibility_status, workflow_stage, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), alexId, 'video_content_ads', 'Approved', 'Monetization Activation', finId, "2026-10-01T10:00:00Z");
    db.prepare('INSERT INTO creator_applications (id, user_id, program_key, eligibility_status, workflow_stage, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), alexId, 'creator_subscriptions', 'Approved', 'Monetization Activation', finId, "2026-10-01T10:05:00Z");
    db.prepare('INSERT INTO creator_applications (id, user_id, program_key, eligibility_status, workflow_stage, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), alexId, 'stars_virtual_gifts', 'Approved', 'Monetization Activation', finId, "2026-10-01T10:10:00Z");
    db.prepare('INSERT INTO creator_applications (id, user_id, program_key, eligibility_status, workflow_stage, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), nadiaId, 'video_content_ads', 'Approved', 'Monetization Activation', finId, "2026-10-12T10:00:00Z");
    db.prepare('INSERT INTO creator_applications (id, user_id, program_key, eligibility_status, workflow_stage) VALUES (?, ?, ?, ?, ?)').run(crypto.randomUUID(), nadiaId, 'creator_subscriptions', 'Under Review', 'Admin Review Queue');

    // Creator Earnings & Balanced Financial Ledger Seed
    db.prepare(`
      INSERT INTO creator_earnings (id, user_id, currency, lifetime_earnings, available_balance, pending_balance, approved_balance, paid_balance, video_ad_revenue, content_ad_revenue, subscription_revenue, gift_revenue)
      VALUES (?, ?, 'USD', 842.50, 312.50, 80.00, 100.00, 350.00, 490.00, 120.00, 140.00, 92.50)
    `).run(crypto.randomUUID(), alexId);

    db.prepare(`
      INSERT INTO creator_earnings (id, user_id, currency, lifetime_earnings, available_balance, pending_balance, approved_balance, paid_balance, video_ad_revenue, content_ad_revenue, subscription_revenue, gift_revenue)
      VALUES (?, ?, 'USD', 425.00, 225.00, 50.00, 0.00, 150.00, 310.00, 65.00, 0.00, 50.00)
    `).run(crypto.randomUUID(), nadiaId);

    const insertLedger = db.prepare(`
      INSERT INTO financial_ledger (id, transaction_id, user_id, entry_direction, account_bucket, transaction_type, gross_amount, amount, currency, reference_id, provider_reference, idempotency_key, status, is_test_mode, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, 'confirmed', 1, ?, ?)
    `);
    insertLedger.run(crypto.randomUUID(), 'tx_seed_01', alexId, 'credit', 'creator_available', 'video_ad_earning', 700.00, 490.00, 'camp_aurora_01', 'TEST_AD_SETTLEMENT_01', 'seed_idem_01', JSON.stringify({ note: '70% creator share of $700.00 valid video ad impressions' }), '2026-11-28T10:00:00Z');
    insertLedger.run(crypto.randomUUID(), 'tx_seed_01', alexId, 'credit', 'platform_commission', 'video_ad_earning', 700.00, 210.00, 'camp_aurora_01', 'TEST_AD_SETTLEMENT_01', 'seed_idem_01_plat', JSON.stringify({ note: '30% platform share' }), '2026-11-28T10:00:00Z');
    insertLedger.run(crypto.randomUUID(), 'tx_seed_02', alexId, 'credit', 'creator_available', 'subscription_earning', 200.00, 140.00, 'sub_batch_nov', 'TEST_STRIPE_BATCH_02', 'seed_idem_02', JSON.stringify({ note: 'Monthly creator subscriptions' }), '2026-12-01T10:00:00Z');
    insertLedger.run(crypto.randomUUID(), 'tx_seed_03', nadiaId, 'credit', 'creator_available', 'video_ad_earning', 442.86, 310.00, 'camp_aurora_01', 'TEST_AD_SETTLEMENT_03', 'seed_idem_03', JSON.stringify({ note: '70% creator share on documentary video' }), '2026-12-02T10:00:00Z');

    db.prepare('INSERT INTO platform_commissions (id, transaction_id, source_type, creator_user_id, gross_amount, creator_amount, platform_amount, provider_fee, tax_amount, currency, is_test_mode, created_at) VALUES (?, ?, ?, ?, 700.00, 490.00, 210.00, 0, 0, ?, 1, ?)').run(crypto.randomUUID(), 'tx_seed_01', 'video_content_ads', alexId, 'USD', '2026-11-28T10:00:00Z');
    db.prepare('INSERT INTO platform_commissions (id, transaction_id, source_type, creator_user_id, gross_amount, creator_amount, platform_amount, provider_fee, tax_amount, currency, is_test_mode, created_at) VALUES (?, ?, ?, ?, 200.00, 140.00, 54.20, 5.80, 0, ?, 1, ?)').run(crypto.randomUUID(), 'tx_seed_02', 'creator_subscriptions', alexId, 'USD', '2026-12-01T10:00:00Z');

    // Payout Request & Record
    const prPaid = 'payout_req_01';
    db.prepare('INSERT INTO payout_requests (id, user_id, payout_account_id, amount, currency, provider_key, status, idempotency_key, provider_reference, reviewed_by, reviewed_at, created_at) VALUES (?, ?, ?, 350.00, ?, ?, ?, ?, ?, ?, ?, ?)').run(prPaid, alexId, paAlex, 'USD', 'stripe', 'Paid', 'seed_po_01', 'TEST_TR_STRIPE_9041', finId, '2026-11-29T14:00:00Z', '2026-11-29T09:00:00Z');
    db.prepare('INSERT INTO payout_records (id, payout_request_id, user_id, amount, currency, provider_key, provider_transaction_ref, evidence_json, is_test_mode, confirmed_by, paid_at) VALUES (?, ?, ?, 350.00, ?, ?, ?, ?, 1, ?, ?)').run(crypto.randomUUID(), prPaid, alexId, 'USD', 'stripe', 'TEST_TR_STRIPE_9041', JSON.stringify({ settled: true, mode: 'test_sandbox', provider: 'stripe' }), finId, '2026-11-29T14:05:00Z');

    const prPending = 'payout_req_02';
    db.prepare('INSERT INTO payout_requests (id, user_id, payout_account_id, amount, currency, provider_key, status, idempotency_key, created_at) VALUES (?, ?, ?, 100.00, ?, ?, ?, ?, ?)').run(prPending, alexId, paAlex, 'USD', 'stripe', 'Pending', 'seed_po_02', '2026-12-06T15:00:00Z');

    // Ad Account & Approved Active Campaign
    const adAccId = 'ad_acc_aurora';
    db.prepare('INSERT INTO ad_accounts (id, owner_user_id, account_name, currency, billing_verified, prepaid_balance, total_spent, status) VALUES (?, ?, ?, ?, 1, 2500.00, 412.50, ?)').run(adAccId, advId, 'Aurora Audio Global Ads', 'USD', 'active');

    const campId = 'camp_aurora_01';
    db.prepare(`
      INSERT INTO ad_campaigns (id, ad_account_id, advertiser_user_id, campaign_name, objective, target_countries_json, target_languages_json, age_min, age_max, interests_json, budget_type, budget_amount, spent_amount, start_date, end_date, status, reviewed_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 18, 54, ?, 'lifetime', 1500.00, 412.50, '2026-11-20', '2026-12-30', 'Active', ?)
    `).run(campId, adAccId, advId, 'Aurora Studio Reference Launch', 'website_traffic', JSON.stringify(['US', 'BD', 'GB']), JSON.stringify(['en', 'bn']), JSON.stringify(['audio', 'filmmaking', 'creators']), modId);

    db.prepare(`
      INSERT INTO ad_creatives (id, campaign_id, media_type, media_url, primary_text, headline, destination_url, call_to_action)
      VALUES (?, ?, 'image', '/src/assets/images/ad_creative_tech_1796709435449.jpg', ?, ?, ?, ?)
    `).run(crypto.randomUUID(), campId, 'Engineered for creators and studio editors. Hear every vocal transient with zero-latency wireless monitoring.', 'Aurora Studio Wireless Monitors', 'https://auroralabs.example.com/studio', 'Shop Studio');

    // Ad Impressions & Clicks (real DB rows)
    const insImp = db.prepare('INSERT INTO ad_impressions (id, campaign_id, viewer_user_id, creator_host_id, post_id, cpm_charge, is_valid, created_at) VALUES (?, ?, ?, ?, ?, 0.012, 1, ?)');
    for (let i = 0; i < 12; i++) {
      insImp.run(crypto.randomUUID(), campId, fanId, i % 2 === 0 ? alexId : nadiaId, i % 2 === 0 ? p1 : p2, `2026-12-0${(i % 6) + 1}T12:00:00Z`);
    }
    const insClk = db.prepare('INSERT INTO ad_clicks (id, campaign_id, viewer_user_id, cpc_charge, is_valid, created_at) VALUES (?, ?, ?, 0.45, 1, ?)');
    for (let i = 0; i < 4; i++) {
      insClk.run(crypto.randomUUID(), campId, fanId, `2026-12-0${i + 2}T13:00:00Z`);
    }

    // Content Analytics (7 days real rows for charts)
    const insCa = db.prepare('INSERT INTO content_analytics (id, post_id, user_id, metric_date, impressions, reach, views, watch_time_seconds, engagement, revenue_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
    dates.forEach((d, idx) => {
      insCa.run(crypto.randomUUID(), p1, alexId, d, 3800 + idx * 420, 2900 + idx * 310, 2100 + idx * 280, 14000 + idx * 1800, 125 + idx * 19, Number((48.5 + idx * 9.2).toFixed(2)));
      insCa.run(crypto.randomUUID(), p2, nadiaId, d, 2400 + idx * 290, 1900 + idx * 210, 1400 + idx * 190, 9200 + idx * 1200, 88 + idx * 14, Number((31.2 + idx * 5.6).toFixed(2)));
    });

    // Page Analytics
    const insPa = db.prepare('INSERT INTO page_analytics (id, page_id, metric_date, impressions, reach, engagement, visits, followers_gained, revenue_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    dates.forEach((d, idx) => {
      insPa.run(crypto.randomUUID(), pageId, d, 4200 + idx * 350, 3100 + idx * 240, 190 + idx * 22, 610 + idx * 45, 42 + idx * 7, Number((52.0 + idx * 8.4).toFixed(2)));
    });

    // Platform Analytics
    const insPlat = db.prepare('INSERT INTO platform_analytics (metric_date, dau, new_registrations, posts_created, ad_revenue, subscription_revenue, gift_revenue, creator_payouts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    dates.forEach((d, idx) => {
      insPlat.run(d, 1420 + idx * 95, 38 + idx * 6, 120 + idx * 14, 180 + idx * 24, 65 + idx * 8, 32 + idx * 5, idx === 0 ? 350 : 0);
    });

    // Support Ticket & Moderation Report
    const tId = 'tkt_seed_01';
    db.prepare('INSERT INTO support_tickets (id, user_id, category, subject, priority, status, assigned_agent_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(tId, nadiaId, 'monetization', 'Creator Subscriptions review inquiry', 'normal', 'open', finId);
    db.prepare('INSERT INTO support_messages (id, ticket_id, sender_id, body, is_staff_reply) VALUES (?, ?, ?, ?, 0)').run(crypto.randomUUID(), tId, nadiaId, 'Submitted my Creator Subscriptions application with verified bKash payout account. Looking forward to review.');

    db.prepare('INSERT INTO moderation_reports (id, reporter_id, target_type, target_id, reason, category, status) VALUES (?, ?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), fanId, 'post', p1, 'Automated test check: verify copyright clearance on background score.', 'copyright', 'open');

    // Unified Inbox Messages
    db.prepare('INSERT INTO messages (id, sender_id, recipient_id, page_id, body) VALUES (?, ?, ?, ?, ?)').run(crypto.randomUUID(), fanId, alexId, pageId, 'Hi Alex! Are the camera log LUTs included with the monthly Creator Subscription?');
    db.prepare('INSERT INTO messages (id, sender_id, recipient_id, page_id, body) VALUES (?, ?, ?, ?, ?)').run(crypto.randomUUID(), advId, nadiaId, null, 'Hello Nadia, we would love to discuss an optional future brand collaboration for our Dhaka launch.');
  }
}
