-- ============================================================================
-- NOOR-E-NIKAH: PAID ₹99 TRACKING & NIKAH DONE WORKFLOW MIGRATION
-- Standalone idempotent migration for:
--   1. public.profiles.is_paid_99 boolean column + partial index
--   2. public.confirmed_pairs.nikah_date column + 'Nikah Done' status support
--   3. Updated public.admin_get_pairs(text) including nikah_date
-- Zero modifications to existing rows, share logs, or profile statuses.
-- ============================================================================

-- 1. Add is_paid_99 column to public.profiles (does NOT alter existing status)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS is_paid_99 boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.is_paid_99 IS 'Tracks whether candidate paid the ₹99 maintenance fee without modifying matchmaking status.';

CREATE INDEX IF NOT EXISTS idx_profiles_is_paid_99
    ON public.profiles (is_paid_99)
    WHERE is_paid_99 = true;

-- 2. Add nikah_date and update CHECK constraint on public.confirmed_pairs.status
ALTER TABLE public.confirmed_pairs
    ADD COLUMN IF NOT EXISTS nikah_date date NULL;

COMMENT ON COLUMN public.confirmed_pairs.nikah_date IS 'Date (IST) on which the confirmed pair was marked as Nikah Done.';

DO $$
DECLARE
    v_con_name text;
BEGIN
    -- Safely drop any existing CHECK constraint on public.profiles.status (if present)
    FOR v_con_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.profiles'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%status%'
    LOOP
        EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', v_con_name);
    END LOOP;

    -- Safely drop any existing CHECK constraint on public.confirmed_pairs.status
    FOR v_con_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.confirmed_pairs'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%status%'
    LOOP
        EXECUTE format('ALTER TABLE public.confirmed_pairs DROP CONSTRAINT IF EXISTS %I', v_con_name);
    END LOOP;
END;
$$;

ALTER TABLE public.confirmed_pairs
    ADD CONSTRAINT chk_confirmed_pairs_status
    CHECK (status IN ('Active', 'Undone', 'Released', 'Archived', 'Nikah Done'));

CREATE INDEX IF NOT EXISTS idx_confirmed_pairs_status_nikah_date
    ON public.confirmed_pairs (status, nikah_date);

-- 3. Update public.admin_get_pairs to include nikah_date in pair payloads
CREATE OR REPLACE FUNCTION public.admin_get_pairs(p_status text DEFAULT 'Active')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    c_admin_uid CONSTANT uuid := '0aef2513-034c-4940-a611-e43ae188190f'::uuid;
    v_caller_uid uuid;
    v_pairs jsonb;
BEGIN
    v_caller_uid := auth.uid();
    IF v_caller_uid IS NULL THEN
        RAISE EXCEPTION 'Access denied. Authentication required.' USING ERRCODE = '42501';
    END IF;
    IF v_caller_uid != c_admin_uid THEN
        RAISE EXCEPTION 'Access denied. Administrator privileges required.' USING ERRCODE = '42501';
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', cp.id,
            'bride_profile_id', cp.bride_profile_id,
            'groom_profile_id', cp.groom_profile_id,
            'status', cp.status,
            'nikah_date', cp.nikah_date,
            'admin_notes', cp.admin_notes,
            'bride_original_status', cp.bride_original_status,
            'groom_original_status', cp.groom_original_status,
            'confirmed_at', cp.confirmed_at,
            'unpaired_at', cp.unpaired_at,
            'unpair_reason', cp.unpair_reason,
            'created_at', cp.created_at,
            'updated_at', cp.updated_at,
            'released_at', cp.released_at,
            'bride', jsonb_build_object(
                'profile_id', b.profile_id,
                'full_name', b.full_name,
                'gender', b.gender,
                'date_of_birth', b.date_of_birth,
                'age', b.age,
                'maslak', b.maslak,
                'city', b.city,
                'state', b.state,
                'education', b.education,
                'occupation', b.occupation,
                'salary', b.salary,
                'preferred_age_range', b.preferred_age_range,
                'photo_url', b.photo_url,
                'status', b.status,
                'is_paid_99', COALESCE(b.is_paid_99, false)
            ),
            'groom', jsonb_build_object(
                'profile_id', g.profile_id,
                'full_name', g.full_name,
                'gender', g.gender,
                'date_of_birth', g.date_of_birth,
                'age', g.age,
                'maslak', g.maslak,
                'city', g.city,
                'state', g.state,
                'education', g.education,
                'occupation', g.occupation,
                'salary', g.salary,
                'preferred_age_range', g.preferred_age_range,
                'photo_url', g.photo_url,
                'status', g.status,
                'is_paid_99', COALESCE(g.is_paid_99, false)
            )
        ) ORDER BY cp.nikah_date DESC NULLS LAST, cp.created_at DESC
    ), '[]'::jsonb) INTO v_pairs
    FROM public.confirmed_pairs cp
    JOIN public.profiles b ON cp.bride_profile_id = b.profile_id
    JOIN public.profiles g ON cp.groom_profile_id = g.profile_id
    WHERE (p_status = 'All' OR cp.status = p_status);

    RETURN v_pairs;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_pairs(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_pairs(text) TO authenticated;
