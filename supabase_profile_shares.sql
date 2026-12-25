-- ============================================================================
-- NOOR-E-NIKAH: PROFILE SHARES & FOLLOW-UP TRACKING TABLE (STEP 1)
-- Standalone idempotent migration for public.profile_shares.
-- Zero modifications to existing profiles, confirmed_pairs, match_shortlists,
-- or notes structures.
-- ============================================================================

-- 1. Create public.profile_shares table
CREATE TABLE IF NOT EXISTS public.profile_shares (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shared_profile_id text NOT NULL,
    recipient_profile_id text NULL,
    recipient_name text NOT NULL,
    recipient_phone text NOT NULL,
    privacy_contact_shared boolean NOT NULL DEFAULT false,
    sent_at timestamptz NOT NULL DEFAULT now(),
    next_follow_up_date date NOT NULL DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date + 3),
    status text NOT NULL DEFAULT 'Sent' CHECK (status IN ('Sent', 'Follow-Up', 'Interested', 'Rejected')),
    share_note text NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.profile_shares IS 'Tracks WhatsApp profile shares to registered candidates or external contacts with a default 3-day follow-up reminder.';
COMMENT ON COLUMN public.profile_shares.share_note IS 'Admin note for this share log (named share_note to avoid conflict with existing notes structures).';

-- 2. Indexes for instant duplicate detection and follow-up queries
CREATE INDEX IF NOT EXISTS idx_profile_shares_shared_recipient
    ON public.profile_shares (shared_profile_id, recipient_profile_id);

CREATE INDEX IF NOT EXISTS idx_profile_shares_shared_phone
    ON public.profile_shares (shared_profile_id, recipient_phone);

CREATE INDEX IF NOT EXISTS idx_profile_shares_status_followup
    ON public.profile_shares (status, next_follow_up_date);

-- 3. Keep updated_at current on future updates
CREATE OR REPLACE FUNCTION public.set_profile_shares_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_profile_shares_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profile_shares_updated_at ON public.profile_shares;
CREATE TRIGGER trg_profile_shares_updated_at
    BEFORE UPDATE ON public.profile_shares
    FOR EACH ROW
    EXECUTE FUNCTION public.set_profile_shares_updated_at();

-- 4. Strict Row Level Security (Admin UID only — matches supabase_ai_matching_rpc.sql)
ALTER TABLE public.profile_shares ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profile_shares FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profile_shares TO authenticated;

DROP POLICY IF EXISTS "Strict Admin Profile Shares" ON public.profile_shares;
CREATE POLICY "Strict Admin Profile Shares" ON public.profile_shares
    FOR ALL TO authenticated
    USING (auth.uid() = '0aef2513-034c-4940-a611-e43ae188190f')
    WITH CHECK (auth.uid() = '0aef2513-034c-4940-a611-e43ae188190f');
