-- Freebook Final Monetization & Financial System (PostgreSQL / Supabase Reference Migration)
-- Enforces UUID PKs, Foreign Keys, Constraints, Indexes, Append-Only Ledger Triggers, and Row Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Core Profiles & RBAC
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('super_admin','admin','finance_admin','content_moderator','support_agent','advertiser','creator','user')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','suspended','banned','restricted')),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  country TEXT NOT NULL DEFAULT 'US',
  language TEXT NOT NULL DEFAULT 'en',
  star_balance INTEGER NOT NULL DEFAULT 0 CHECK (star_balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Monetization Programs & Applications
CREATE TABLE IF NOT EXISTS public.monetization_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_key TEXT NOT NULL UNIQUE,
  title_en TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  min_followers INTEGER NOT NULL DEFAULT 1000,
  min_video_views INTEGER NOT NULL DEFAULT 5000,
  min_watch_time_minutes INTEGER NOT NULL DEFAULT 300,
  min_account_age_days INTEGER NOT NULL DEFAULT 30,
  creator_share_pct NUMERIC(5,2) NOT NULL DEFAULT 70.00,
  platform_share_pct NUMERIC(5,2) NOT NULL DEFAULT 30.00,
  provider_fee_pct NUMERIC(5,2) NOT NULL DEFAULT 2.90,
  tax_withholding_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  allowed_countries TEXT[] NOT NULL DEFAULT ARRAY['US','GB','CA','AU','BD','IN'],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.creator_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  program_key TEXT NOT NULL REFERENCES public.monetization_programs(program_key),
  eligibility_status TEXT NOT NULL DEFAULT 'Not Eligible' CHECK (eligibility_status IN ('Not Eligible','Eligible for Review','Under Review','Approved','Rejected','Suspended')),
  workflow_stage TEXT NOT NULL DEFAULT 'Creator Application',
  rejection_reason TEXT,
  appeal_text TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, program_key)
);

-- 3. Append-Only Financial Ledger & Creator Earnings
CREATE TABLE IF NOT EXISTS public.creator_earnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'USD',
  lifetime_earnings NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (lifetime_earnings >= 0),
  available_balance NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  pending_balance NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
  paid_balance NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (paid_balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.financial_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  entry_direction TEXT NOT NULL CHECK (entry_direction IN ('credit','debit')),
  account_bucket TEXT NOT NULL,
  transaction_type TEXT NOT NULL,
  gross_amount NUMERIC(14,2) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  reference_id TEXT NOT NULL,
  provider_reference TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'confirmed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.enforce_append_only() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Append-only audit/ledger table cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_financial_ledger_immutable
BEFORE UPDATE OR DELETE ON public.financial_ledger
FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

-- 4. Row Level Security (RLS)
ALTER TABLE public.creator_earnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Creators view own earnings" ON public.creator_earnings
  FOR SELECT USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin','finance_admin')));

CREATE POLICY "Creators view own ledger" ON public.financial_ledger
  FOR SELECT USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin','finance_admin')));

-- Direct client INSERT/UPDATE/DELETE on creator_earnings & financial_ledger intentionally omitted (server/Edge Function service_role only).
