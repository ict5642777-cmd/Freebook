import crypto from 'crypto';
import { db } from './db.ts';
import { recordAuditLog } from './security.ts';

export interface ProviderConfig {
  key: 'stripe' | 'paypal' | 'bkash' | 'nagad' | 'bank_transfer';
  name: string;
  countries: string[];
  currencies: string[];
  isConfiguredLive: boolean;
  modeLabel: string;
}

export function getPaymentProviders(): ProviderConfig[] {
  const matrixRow = db.prepare(`SELECT value_json FROM platform_settings WHERE key = 'provider_country_matrix'`).get() as { value_json: string } | undefined;
  const matrix: Record<string, string[]> = matrixRow
    ? JSON.parse(matrixRow.value_json)
    : {
        stripe: ['US', 'GB', 'CA', 'AU', 'DE', 'SG'],
        paypal: ['US', 'GB', 'CA', 'AU', 'DE', 'SG', 'IN'],
        bkash: ['BD'],
        nagad: ['BD'],
        bank_transfer: ['US', 'GB', 'CA', 'AU', 'DE', 'SG', 'IN', 'BD'],
      };

  const stripeLive = Boolean(process.env.STRIPE_SECRET_KEY && !process.env.STRIPE_SECRET_KEY.includes('MY_'));
  const bkashLive = Boolean(process.env.BKASH_APP_KEY && !process.env.BKASH_APP_KEY.includes('MY_'));

  return [
    {
      key: 'stripe',
      name: 'Stripe Connect',
      countries: matrix.stripe || ['US', 'GB', 'CA', 'AU', 'DE', 'SG'],
      currencies: ['USD', 'GBP', 'EUR', 'CAD', 'AUD'],
      isConfiguredLive: stripeLive,
      modeLabel: stripeLive ? 'Live' : 'Test Mode (Sandbox)',
    },
    {
      key: 'paypal',
      name: 'PayPal Payouts',
      countries: matrix.paypal || ['US', 'GB', 'CA', 'AU', 'DE', 'SG', 'IN'],
      currencies: ['USD', 'GBP', 'EUR'],
      isConfiguredLive: false,
      modeLabel: 'Test Mode (Sandbox)',
    },
    {
      key: 'bkash',
      name: 'bKash Business Wallet',
      countries: matrix.bkash || ['BD'],
      currencies: ['BDT'],
      isConfiguredLive: bkashLive,
      modeLabel: bkashLive ? 'Live' : 'Test Mode (Sandbox)',
    },
    {
      key: 'nagad',
      name: 'Nagad Merchant Payout',
      countries: matrix.nagad || ['BD'],
      currencies: ['BDT'],
      isConfiguredLive: false,
      modeLabel: 'Test Mode (Sandbox)',
    },
    {
      key: 'bank_transfer',
      name: 'Global Bank Transfer (SWIFT / ACH / NPSB)',
      countries: matrix.bank_transfer || ['US', 'GB', 'CA', 'AU', 'DE', 'SG', 'IN', 'BD'],
      currencies: ['USD', 'BDT', 'EUR', 'GBP'],
      isConfiguredLive: false,
      modeLabel: 'Manual Reconciliation / Test Sandbox',
    },
  ];
}

export function isProviderAvailableInCountry(providerKey: string, country: string): boolean {
  const providers = getPaymentProviders();
  const found = providers.find((p) => p.key === providerKey);
  if (!found) return false;
  return found.countries.includes(country.toUpperCase());
}

export interface EligibilityEvaluation {
  programKey: string;
  overallEligible: boolean;
  recommendedStatus: 'Not Eligible' | 'Eligible for Review';
  reasons: string[];
  metrics: {
    followersActual: number;
    followersRequired: number;
    videoViewsActual: number;
    videoViewsRequired: number;
    watchMinutesActual: number;
    watchMinutesRequired: number;
    accountAgeDaysActual: number;
    accountAgeDaysRequired: number;
    originalScoreActual: number;
    originalScoreRequired: number;
    policyViolationsActual: number;
    policyViolationsMax: number;
    countryEligible: boolean;
    paymentVerified: boolean;
  };
}

export function evaluateCreatorEligibility(userId: string, programKey: string): EligibilityEvaluation {
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as any;
  const program = db.prepare(`SELECT * FROM monetization_programs WHERE program_key = ?`).get(programKey) as any;
  if (!user || !program) {
    throw new Error('User or monetization program not found');
  }

  const videoStats = db.prepare(`
    SELECT COALESCE(SUM(views_count), 0) as total_views,
           COALESCE(SUM(watch_time_seconds), 0) as total_watch_seconds
    FROM posts
    WHERE author_id = ? AND status = 'published'
  `).get(userId) as { total_views: number; total_watch_seconds: number };

  const payoutVerifiedRow = db.prepare(`
    SELECT COUNT(*) as cnt FROM payout_accounts WHERE user_id = ? AND verification_status = 'verified'
  `).get(userId) as { cnt: number };

  const createdMs = new Date(user.created_at).getTime();
  const ageDays = Math.max(0, Math.floor((Date.now() - createdMs) / (1000 * 60 * 60 * 24)));
  const watchMinutes = Math.floor((videoStats.total_watch_seconds || 0) / 60);
  const allowedCountries: string[] = JSON.parse(program.allowed_countries_json || '[]');
  const countryEligible = allowedCountries.includes(String(user.country || '').toUpperCase());
  const paymentVerified = payoutVerifiedRow.cnt > 0;

  const reasons: string[] = [];
  if (user.followers_count < program.min_followers) {
    reasons.push(`Need ${program.min_followers.toLocaleString()} followers (currently ${user.followers_count.toLocaleString()}).`);
  }
  if (videoStats.total_views < program.min_video_views) {
    reasons.push(`Need ${program.min_video_views.toLocaleString()} valid video views (currently ${videoStats.total_views.toLocaleString()}).`);
  }
  if (watchMinutes < program.min_watch_time_minutes) {
    reasons.push(`Need ${program.min_watch_time_minutes.toLocaleString()} watch minutes (currently ${watchMinutes.toLocaleString()}).`);
  }
  if (ageDays < program.min_account_age_days) {
    reasons.push(`Account age must be at least ${program.min_account_age_days} days (currently ${ageDays} days).`);
  }
  if (user.original_content_score < program.min_original_score) {
    reasons.push(`Original content score must be >= ${program.min_original_score}% (currently ${user.original_content_score}%).`);
  }
  if (user.policy_violations > program.max_policy_violations) {
    reasons.push(`Active policy violations (${user.policy_violations}) exceed maximum allowed (${program.max_policy_violations}).`);
  }
  if (!countryEligible) {
    reasons.push(`Country ${user.country} is not currently enabled for this program.`);
  }
  if (program.require_payment_verification && !paymentVerified) {
    reasons.push('A verified payout account is required before activation.');
  }
  if (user.account_status !== 'active') {
    reasons.push(`Account standing must be active (currently ${user.account_status}).`);
  }

  const overallEligible = reasons.length === 0;
  const evaluation: EligibilityEvaluation = {
    programKey,
    overallEligible,
    recommendedStatus: overallEligible ? 'Eligible for Review' : 'Not Eligible',
    reasons,
    metrics: {
      followersActual: user.followers_count,
      followersRequired: program.min_followers,
      videoViewsActual: videoStats.total_views,
      videoViewsRequired: program.min_video_views,
      watchMinutesActual: watchMinutes,
      watchMinutesRequired: program.min_watch_time_minutes,
      accountAgeDaysActual: ageDays,
      accountAgeDaysRequired: program.min_account_age_days,
      originalScoreActual: user.original_content_score,
      originalScoreRequired: program.min_original_score,
      policyViolationsActual: user.policy_violations,
      policyViolationsMax: program.max_policy_violations,
      countryEligible,
      paymentVerified,
    },
  };

  db.prepare(`
    INSERT INTO eligibility_checks (
      id, user_id, program_key, followers_actual, followers_required,
      video_views_actual, video_views_required, watch_minutes_actual, watch_minutes_required,
      account_age_days_actual, account_age_days_required, original_score_actual, original_score_required,
      policy_violations_actual, policy_violations_max, country_eligible, payment_verified, overall_eligible, reasons_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    userId,
    programKey,
    evaluation.metrics.followersActual,
    evaluation.metrics.followersRequired,
    evaluation.metrics.videoViewsActual,
    evaluation.metrics.videoViewsRequired,
    evaluation.metrics.watchMinutesActual,
    evaluation.metrics.watchMinutesRequired,
    evaluation.metrics.accountAgeDaysActual,
    evaluation.metrics.accountAgeDaysRequired,
    evaluation.metrics.originalScoreActual,
    evaluation.metrics.originalScoreRequired,
    evaluation.metrics.policyViolationsActual,
    evaluation.metrics.policyViolationsMax,
    countryEligible ? 1 : 0,
    paymentVerified ? 1 : 0,
    overallEligible ? 1 : 0,
    JSON.stringify(reasons)
  );

  return evaluation;
}

export function ensureCreatorEarningsRow(userId: string) {
  db.prepare(`
    INSERT INTO creator_earnings (id, user_id)
    VALUES (?, ?)
    ON CONFLICT(user_id) DO NOTHING
  `).run(crypto.randomUUID(), userId);
}

interface RevenueSplitInput {
  creatorUserId: string;
  programKey: 'video_content_ads' | 'creator_subscriptions' | 'stars_virtual_gifts';
  transactionType: 'video_ad_earning' | 'content_ad_earning' | 'subscription_earning' | 'gift_earning';
  grossAmount: number;
  referenceId: string;
  providerReference: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
}

export function recordBalancedRevenue(input: RevenueSplitInput) {
  const existing = db.prepare(`SELECT transaction_id FROM financial_ledger WHERE idempotency_key = ?`).get(input.idempotencyKey) as { transaction_id: string } | undefined;
  if (existing) {
    return { duplicate: true, transactionId: existing.transaction_id };
  }

  const program = db.prepare(`SELECT * FROM monetization_programs WHERE program_key = ?`).get(input.programKey) as any;
  if (!program) throw new Error('Monetization program configuration not found');

  let effectiveCreatorPct = Number(program.creator_share_pct);
  if (input.transactionType === 'content_ad_earning') {
    const contentSplitRow = db.prepare(`SELECT value_json FROM platform_settings WHERE key = 'content_ad_creator_share_pct'`).get() as { value_json: string } | undefined;
    if (contentSplitRow) {
      effectiveCreatorPct = Number(JSON.parse(contentSplitRow.value_json));
    }
  }
  const effectivePlatformPct = Number((100 - effectiveCreatorPct).toFixed(2));

  const gross = Number(input.grossAmount.toFixed(2));
  const providerFee = Number(((gross * program.provider_fee_pct) / 100).toFixed(2));
  const distributable = Math.max(0, Number((gross - providerFee).toFixed(2)));
  const creatorGrossShare = Number(((distributable * effectiveCreatorPct) / 100).toFixed(2));
  const taxAmount = Number(((creatorGrossShare * program.tax_withholding_pct) / 100).toFixed(2));
  const creatorNet = Number((creatorGrossShare - taxAmount).toFixed(2));
  const platformShare = Number((distributable - creatorGrossShare).toFixed(2));

  const txId = `tx_${crypto.randomBytes(8).toString('hex')}`;

  const runTx = db.transaction(() => {
    ensureCreatorEarningsRow(input.creatorUserId);

    const ins = db.prepare(`
      INSERT INTO financial_ledger (
        id, transaction_id, user_id, entry_direction, account_bucket, transaction_type,
        gross_amount, amount, currency, reference_id, provider_reference, idempotency_key,
        status, is_test_mode, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, 'confirmed', 1, ?)
    `);

    // 1. Credit creator available balance
    ins.run(
      crypto.randomUUID(), txId, input.creatorUserId, 'credit', 'creator_available',
      input.transactionType, gross, creatorNet, input.referenceId, input.providerReference,
      input.idempotencyKey, JSON.stringify({ ...(input.metadata || {}), creator_share_pct: effectiveCreatorPct })
    );

    // 2. Credit platform commission
    ins.run(
      crypto.randomUUID(), txId, input.creatorUserId, 'credit', 'platform_commission',
      input.transactionType, gross, platformShare, input.referenceId, input.providerReference,
      `${input.idempotencyKey}:plat`, JSON.stringify({ platform_share_pct: effectivePlatformPct })
    );

    // 3. Provider fee entry if > 0
    if (providerFee > 0) {
      ins.run(
        crypto.randomUUID(), txId, input.creatorUserId, 'debit', 'provider_fee',
        input.transactionType, gross, providerFee, input.referenceId, input.providerReference,
        `${input.idempotencyKey}:fee`, JSON.stringify({ provider_fee_pct: program.provider_fee_pct })
      );
    }

    // 4. Tax reserve if > 0
    if (taxAmount > 0) {
      ins.run(
        crypto.randomUUID(), txId, input.creatorUserId, 'debit', 'tax_reserve',
        input.transactionType, gross, taxAmount, input.referenceId, input.providerReference,
        `${input.idempotencyKey}:tax`, JSON.stringify({ tax_withholding_pct: program.tax_withholding_pct })
      );
    }

    // 5. Platform Commission table
    db.prepare(`
      INSERT INTO platform_commissions (
        id, transaction_id, source_type, creator_user_id, gross_amount,
        creator_amount, platform_amount, provider_fee, tax_amount, currency, is_test_mode
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', 1)
    `).run(crypto.randomUUID(), txId, input.programKey, input.creatorUserId, gross, creatorNet, platformShare, providerFee, taxAmount);

    // 6. Update creator_earnings bucket
    const colMap: Record<string, string> = {
      video_ad_earning: 'video_ad_revenue',
      content_ad_earning: 'content_ad_revenue',
      subscription_earning: 'subscription_revenue',
      gift_earning: 'gift_revenue',
    };
    const col = colMap[input.transactionType];
    db.prepare(`
      UPDATE creator_earnings
      SET lifetime_earnings = ROUND(lifetime_earnings + ?, 2),
          available_balance = ROUND(available_balance + ?, 2),
          ${col} = ROUND(${col} + ?, 2),
          updated_at = datetime('now')
      WHERE user_id = ?
    `).run(creatorNet, creatorNet, creatorNet, input.creatorUserId);
  });

  runTx();
  return { duplicate: false, transactionId: txId, creatorNet, platformShare, providerFee, taxAmount };
}

export function confirmPayoutDisbursement(payoutRequestId: string, adminUserId: string, adminRole: string, providerRef: string, evidence: Record<string, unknown>) {
  const reqRow = db.prepare(`SELECT * FROM payout_requests WHERE id = ?`).get(payoutRequestId) as any;
  if (!reqRow) throw new Error('Payout request not found');
  if (reqRow.status === 'Paid') {
    return { alreadyPaid: true, payoutRequestId };
  }
  if (!['Approved', 'Processing', 'Pending', 'Under Review'].includes(reqRow.status)) {
    throw new Error(`Cannot settle payout in status ${reqRow.status}`);
  }

  const runTx = db.transaction(() => {
    db.prepare(`
      UPDATE payout_requests
      SET status = 'Paid', provider_reference = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(providerRef, adminUserId, payoutRequestId);

    db.prepare(`
      INSERT INTO payout_records (id, payout_request_id, user_id, amount, currency, provider_key, provider_transaction_ref, evidence_json, is_test_mode, confirmed_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(crypto.randomUUID(), payoutRequestId, reqRow.user_id, reqRow.amount, reqRow.currency, reqRow.provider_key, providerRef, JSON.stringify(evidence), adminUserId);

    db.prepare(`
      UPDATE creator_earnings
      SET approved_balance = MAX(0, ROUND(approved_balance - ?, 2)),
          paid_balance = ROUND(paid_balance + ?, 2),
          updated_at = datetime('now')
      WHERE user_id = ?
    `).run(reqRow.amount, reqRow.amount, reqRow.user_id);

    const txId = `tx_po_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`
      INSERT INTO financial_ledger (
        id, transaction_id, user_id, entry_direction, account_bucket, transaction_type,
        gross_amount, amount, currency, reference_id, provider_reference, idempotency_key,
        status, is_test_mode, metadata_json
      ) VALUES (?, ?, ?, 'debit', 'creator_paid', 'payout_disbursement', ?, ?, ?, ?, ?, ?, 'confirmed', 1, ?)
    `).run(crypto.randomUUID(), txId, reqRow.user_id, reqRow.amount, reqRow.amount, reqRow.currency, payoutRequestId, providerRef, `po_paid:${payoutRequestId}`, JSON.stringify(evidence));

    recordAuditLog(adminUserId, adminRole, 'PAYOUT_CONFIRMED_PAID', 'payout_request', payoutRequestId, {
      amount: reqRow.amount,
      currency: reqRow.currency,
      providerRef,
    });
  });

  runTx();
  return { alreadyPaid: false, payoutRequestId, providerRef };
}
