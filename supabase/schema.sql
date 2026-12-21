-- ============================================================================
-- arahbelajar — Skema Database, RPC Anti-Race 30/30, RLS & Storage Policies
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Daftar akun peneliti (akses penuh Portal Peneliti)
CREATE TABLE IF NOT EXISTS public.researchers (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'researcher',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.is_researcher()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.researchers WHERE user_id = auth.uid()
  );
$$;

-- 2. Pengaturan aplikasi (kuota, referensi ethical clearance, kode lab manual)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ec_reference_no TEXT NOT NULL DEFAULT 'EC-PKMRSH-2027-DRAFT',
  quota_experiment INT NOT NULL DEFAULT 30,
  quota_control INT NOT NULL DEFAULT 30,
  enable_pre_anxiety BOOLEAN NOT NULL DEFAULT TRUE,
  enable_weighted_tlx BOOLEAN NOT NULL DEFAULT FALSE,
  manual_exp_code TEXT NOT NULL DEFAULT 'LAB-EXP',
  manual_ctrl_code TEXT NOT NULL DEFAULT 'LAB-CTL',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.app_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 3. Studi kasus dinamis yang diinput admin
CREATE TABLE IF NOT EXISTS public.study_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phase TEXT NOT NULL CHECK (phase IN ('screening', 'pre_test', 'learning', 'post_test')),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instructions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  dataset_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  answer_formulas_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  hotspots_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  control_video_url TEXT,
  poster_image_url TEXT,
  min_watch_pct INT NOT NULL DEFAULT 80 CHECK (min_watch_pct BETWEEN 0 AND 100),
  require_all_hotspots BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Data eksperimen 100% anonim (tanpa kolom email!)
CREATE TABLE IF NOT EXISTS public.responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  respondent_code TEXT NOT NULL UNIQUE,
  group_type TEXT NOT NULL CHECK (group_type IN ('experiment', 'control')),
  assignment_mode TEXT NOT NULL DEFAULT 'auto' CHECK (assignment_mode IN ('auto', 'manual')),
  consent_given BOOLEAN NOT NULL DEFAULT FALSE,
  consent_ec_ref TEXT,
  is_active_student BOOLEAN,
  semester INT,
  campus TEXT,
  prodi_raw TEXT,
  prodi_normalized TEXT,
  screening_passed BOOLEAN,
  screening_score NUMERIC(5,2),
  screening_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  current_step INT NOT NULL DEFAULT 2,
  pre_acc NUMERIC(5,2),
  pre_time_s INT,
  pre_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  pre_anxiety_items JSONB NOT NULL DEFAULT '{}'::jsonb,
  pre_anxiety_total NUMERIC(5,2),
  learning_time_s INT,
  learning_completed BOOLEAN NOT NULL DEFAULT FALSE,
  telemetry_log JSONB NOT NULL DEFAULT '{}'::jsonb,
  post_acc NUMERIC(5,2),
  post_time_s INT,
  post_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  tlx_mental NUMERIC(5,2),
  tlx_physical NUMERIC(5,2),
  tlx_temporal NUMERIC(5,2),
  tlx_performance NUMERIC(5,2),
  tlx_effort NUMERIC(5,2),
  tlx_frustration NUMERIC(5,2),
  tlx_raw_mean NUMERIC(5,2),
  tlx_weights_json JSONB,
  tlx_weighted NUMERIC(5,2),
  anxiety_items JSONB NOT NULL DEFAULT '{}'::jsonb,
  anxiety_total NUMERIC(5,2),
  validity_status TEXT NOT NULL DEFAULT 'valid' CHECK (validity_status IN ('valid', 'excluded', 'pending')),
  exclusion_note TEXT,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 5. Anti-duplikat & resume (email hanya disimpan sebagai SHA-256 hash; dilepas dari responses saat selesai!)
CREATE TABLE IF NOT EXISTS public.used_emails (
  email_hash TEXT PRIMARY KEY,
  email_masked TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  current_step INT NOT NULL DEFAULT 2 CHECK (current_step BETWEEN 1 AND 7),
  group_type TEXT NOT NULL CHECK (group_type IN ('experiment', 'control')),
  assignment_mode TEXT NOT NULL DEFAULT 'auto' CHECK (assignment_mode IN ('auto', 'manual')),
  response_id UUID REFERENCES public.responses(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 6. Kode bukti & klaim insentif terpisah total dari responses
CREATE TABLE IF NOT EXISTS public.issued_proof_codes (
  code TEXT PRIMARY KEY,
  redeemed BOOLEAN NOT NULL DEFAULT FALSE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reward_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proof_code TEXT NOT NULL UNIQUE REFERENCES public.issued_proof_codes(code),
  full_name TEXT,
  contact_info TEXT,
  ewallet_info TEXT,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- RPC Functions (Aman untuk publik tanpa membuka akses SELECT tabel sensitif)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_public_config()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'ec_reference_no', ec_reference_no,
    'enable_pre_anxiety', enable_pre_anxiety,
    'enable_weighted_tlx', enable_weighted_tlx
  )
  FROM public.app_settings
  WHERE id = 1;
$$;

CREATE OR REPLACE FUNCTION public.check_or_start_respondent(
  p_email_hash TEXT,
  p_email_masked TEXT,
  p_consent_given BOOLEAN,
  p_manual_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.used_emails%ROWTYPE;
  v_resp public.responses%ROWTYPE;
  v_settings public.app_settings%ROWTYPE;
  v_exp_count INT;
  v_ctrl_count INT;
  v_group TEXT;
  v_mode TEXT := 'auto';
  v_next_num INT;
  v_code TEXT;
  v_resp_id UUID;
BEGIN
  PERFORM pg_advisory_xact_lock(9021077);

  SELECT * INTO v_existing FROM public.used_emails WHERE email_hash = p_email_hash;
  IF FOUND THEN
    IF v_existing.status = 'completed' THEN
      RETURN jsonb_build_object('state', 'completed');
    END IF;

    SELECT * INTO v_resp FROM public.responses WHERE id = v_existing.response_id;
    RETURN jsonb_build_object(
      'state', 'resume',
      'response_id', v_existing.response_id,
      'respondent_code', v_resp.respondent_code,
      'group_type', v_existing.group_type,
      'assignment_mode', v_existing.assignment_mode,
      'current_step', v_existing.current_step,
      'saved_data', jsonb_build_object(
        'is_active_student', v_resp.is_active_student,
        'semester', v_resp.semester,
        'campus', v_resp.campus,
        'prodi_raw', v_resp.prodi_raw,
        'screening_passed', v_resp.screening_passed,
        'pre_acc', v_resp.pre_acc,
        'pre_time_s', v_resp.pre_time_s,
        'pre_anxiety_items', v_resp.pre_anxiety_items,
        'pre_anxiety_total', v_resp.pre_anxiety_total,
        'learning_completed', v_resp.learning_completed,
        'telemetry_log', v_resp.telemetry_log,
        'post_acc', v_resp.post_acc,
        'post_time_s', v_resp.post_time_s
      )
    );
  END IF;

  IF NOT COALESCE(p_consent_given, FALSE) THEN
    RAISE EXCEPTION 'Persetujuan informed consent wajib dicentang.';
  END IF;

  SELECT * INTO v_settings FROM public.app_settings WHERE id = 1;

  IF p_manual_code IS NOT NULL AND btrim(p_manual_code) <> '' THEN
    IF upper(btrim(p_manual_code)) = upper(v_settings.manual_exp_code) THEN
      v_group := 'experiment';
      v_mode := 'manual';
    ELSIF upper(btrim(p_manual_code)) = upper(v_settings.manual_ctrl_code) THEN
      v_group := 'control';
      v_mode := 'manual';
    ELSE
      RETURN jsonb_build_object('state', 'invalid_manual_code');
    END IF;
  ELSE
    SELECT COUNT(*) INTO v_exp_count FROM public.responses
      WHERE group_type = 'experiment' AND validity_status <> 'excluded';
    SELECT COUNT(*) INTO v_ctrl_count FROM public.responses
      WHERE group_type = 'control' AND validity_status <> 'excluded';

    IF v_exp_count >= v_settings.quota_experiment AND v_ctrl_count >= v_settings.quota_control THEN
      RETURN jsonb_build_object('state', 'quota_full');
    ELSIF v_exp_count >= v_settings.quota_experiment THEN
      v_group := 'control';
    ELSIF v_ctrl_count >= v_settings.quota_control THEN
      v_group := 'experiment';
    ELSIF v_exp_count <= v_ctrl_count THEN
      v_group := 'experiment';
    ELSE
      v_group := 'control';
    END IF;
  END IF;

  SELECT COALESCE(MAX(NULLIF(regexp_replace(respondent_code, '\D', '', 'g'), '')::INT), 0) + 1
  INTO v_next_num
  FROM public.responses;

  v_code := CASE
    WHEN v_next_num < 100 THEN 'R-' || LPAD(v_next_num::TEXT, 2, '0')
    ELSE 'R-' || v_next_num::TEXT
  END;

  INSERT INTO public.responses (
    respondent_code, group_type, assignment_mode, consent_given, consent_ec_ref, current_step
  ) VALUES (
    v_code, v_group, v_mode, TRUE, v_settings.ec_reference_no, 2
  )
  RETURNING id INTO v_resp_id;

  INSERT INTO public.used_emails (
    email_hash, email_masked, status, current_step, group_type, assignment_mode, response_id
  ) VALUES (
    p_email_hash, p_email_masked, 'in_progress', 2, v_group, v_mode, v_resp_id
  );

  RETURN jsonb_build_object(
    'state', 'started',
    'response_id', v_resp_id,
    'respondent_code', v_code,
    'group_type', v_group,
    'assignment_mode', v_mode,
    'current_step', 2,
    'saved_data', '{}'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.save_respondent_step(
  p_email_hash TEXT,
  p_response_id UUID,
  p_next_step INT,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email public.used_emails%ROWTYPE;
BEGIN
  SELECT * INTO v_email FROM public.used_emails
  WHERE email_hash = p_email_hash
    AND response_id = p_response_id
    AND status = 'in_progress';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'message', 'Sesi tidak ditemukan atau sudah selesai.');
  END IF;

  IF p_next_step < 2 OR p_next_step > 6 OR p_next_step > v_email.current_step + 1 THEN
    RETURN jsonb_build_object('ok', FALSE, 'message', 'Urutan tahap tidak valid.');
  END IF;

  UPDATE public.responses
  SET
    current_step = GREATEST(current_step, p_next_step),
    is_active_student = CASE WHEN p_payload ? 'is_active_student' THEN (p_payload->>'is_active_student')::BOOLEAN ELSE is_active_student END,
    semester = CASE WHEN p_payload ? 'semester' THEN NULLIF(p_payload->>'semester', '')::INT ELSE semester END,
    campus = CASE WHEN p_payload ? 'campus' THEN p_payload->>'campus' ELSE campus END,
    prodi_raw = CASE WHEN p_payload ? 'prodi_raw' THEN p_payload->>'prodi_raw' ELSE prodi_raw END,
    screening_passed = CASE WHEN p_payload ? 'screening_passed' THEN (p_payload->>'screening_passed')::BOOLEAN ELSE screening_passed END,
    screening_score = CASE WHEN p_payload ? 'screening_score' THEN NULLIF(p_payload->>'screening_score', '')::NUMERIC ELSE screening_score END,
    screening_details = CASE WHEN p_payload ? 'screening_details' THEN p_payload->'screening_details' ELSE screening_details END,
    pre_acc = CASE WHEN p_payload ? 'pre_acc' THEN NULLIF(p_payload->>'pre_acc', '')::NUMERIC ELSE pre_acc END,
    pre_time_s = CASE WHEN p_payload ? 'pre_time_s' THEN NULLIF(p_payload->>'pre_time_s', '')::INT ELSE pre_time_s END,
    pre_details = CASE WHEN p_payload ? 'pre_details' THEN p_payload->'pre_details' ELSE pre_details END,
    pre_anxiety_items = CASE WHEN p_payload ? 'pre_anxiety_items' THEN p_payload->'pre_anxiety_items' ELSE pre_anxiety_items END,
    pre_anxiety_total = CASE WHEN p_payload ? 'pre_anxiety_total' THEN NULLIF(p_payload->>'pre_anxiety_total', '')::NUMERIC ELSE pre_anxiety_total END,
    learning_time_s = CASE WHEN p_payload ? 'learning_time_s' THEN NULLIF(p_payload->>'learning_time_s', '')::INT ELSE learning_time_s END,
    learning_completed = CASE WHEN p_payload ? 'learning_completed' THEN (p_payload->>'learning_completed')::BOOLEAN ELSE learning_completed END,
    telemetry_log = CASE WHEN p_payload ? 'telemetry_log' THEN p_payload->'telemetry_log' ELSE telemetry_log END,
    post_acc = CASE WHEN p_payload ? 'post_acc' THEN NULLIF(p_payload->>'post_acc', '')::NUMERIC ELSE post_acc END,
    post_time_s = CASE WHEN p_payload ? 'post_time_s' THEN NULLIF(p_payload->>'post_time_s', '')::INT ELSE post_time_s END,
    post_details = CASE WHEN p_payload ? 'post_details' THEN p_payload->'post_details' ELSE post_details END
  WHERE id = p_response_id;

  UPDATE public.used_emails
  SET current_step = GREATEST(current_step, p_next_step), updated_at = NOW()
  WHERE email_hash = p_email_hash;

  RETURN jsonb_build_object('ok', TRUE, 'current_step', p_next_step);
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_respondent(
  p_email_hash TEXT,
  p_response_id UUID,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email public.used_emails%ROWTYPE;
  v_code TEXT;
  v_attempt INT := 0;
BEGIN
  SELECT * INTO v_email FROM public.used_emails
  WHERE email_hash = p_email_hash
    AND response_id = p_response_id
    AND status = 'in_progress';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'message', 'Sesi tidak valid atau sudah dikirim.');
  END IF;

  IF v_email.current_step < 6 THEN
    RETURN jsonb_build_object('ok', FALSE, 'message', 'Tahap sebelumnya belum diselesaikan.');
  END IF;

  UPDATE public.responses
  SET
    current_step = 7,
    tlx_mental = NULLIF(p_payload->>'tlx_mental', '')::NUMERIC,
    tlx_physical = NULLIF(p_payload->>'tlx_physical', '')::NUMERIC,
    tlx_temporal = NULLIF(p_payload->>'tlx_temporal', '')::NUMERIC,
    tlx_performance = NULLIF(p_payload->>'tlx_performance', '')::NUMERIC,
    tlx_effort = NULLIF(p_payload->>'tlx_effort', '')::NUMERIC,
    tlx_frustration = NULLIF(p_payload->>'tlx_frustration', '')::NUMERIC,
    tlx_raw_mean = NULLIF(p_payload->>'tlx_raw_mean', '')::NUMERIC,
    tlx_weights_json = CASE WHEN p_payload ? 'tlx_weights_json' THEN p_payload->'tlx_weights_json' ELSE NULL END,
    tlx_weighted = NULLIF(p_payload->>'tlx_weighted', '')::NUMERIC,
    anxiety_items = COALESCE(p_payload->'anxiety_items', '{}'::jsonb),
    anxiety_total = NULLIF(p_payload->>'anxiety_total', '')::NUMERIC,
    is_completed = TRUE,
    completed_at = NOW()
  WHERE id = p_response_id;

  -- Putus hubungan antara email_hash dan baris responses agar anonimitas permanen
  UPDATE public.used_emails
  SET status = 'completed', current_step = 7, response_id = NULL, completed_at = NOW(), updated_at = NOW()
  WHERE email_hash = p_email_hash;

  -- Terbitkan kode bukti selesai unik (terpisah dari responses)
  LOOP
    v_attempt := v_attempt + 1;
    v_code := 'AB-' || upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 6));
    BEGIN
      INSERT INTO public.issued_proof_codes (code) VALUES (v_code);
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt > 10 THEN RAISE EXCEPTION 'Gagal membuat kode bukti unik.'; END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object('ok', TRUE, 'proof_code', v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_reward_claim(
  p_proof_code TEXT,
  p_full_name TEXT,
  p_contact_info TEXT,
  p_ewallet_info TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT := upper(btrim(COALESCE(p_proof_code, '')));
  v_issued public.issued_proof_codes%ROWTYPE;
BEGIN
  SELECT * INTO v_issued FROM public.issued_proof_codes WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'message', 'Kode bukti tidak ditemukan.');
  END IF;
  IF v_issued.redeemed THEN
    RETURN jsonb_build_object('ok', FALSE, 'message', 'Kode bukti ini sudah digunakan untuk klaim.');
  END IF;

  INSERT INTO public.reward_claims (proof_code, full_name, contact_info, ewallet_info)
  VALUES (v_code, p_full_name, p_contact_info, p_ewallet_info);

  UPDATE public.issued_proof_codes SET redeemed = TRUE WHERE code = v_code;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

-- ============================================================================
-- Row Level Security (RLS) & Hak Akses
-- ============================================================================

ALTER TABLE public.researchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.used_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issued_proof_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_claims ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.researchers, public.app_settings, public.responses, public.used_emails, public.issued_proof_codes, public.reward_claims FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_config() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_or_start_respondent(TEXT, TEXT, BOOLEAN, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_respondent_step(TEXT, UUID, INT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_respondent(TEXT, UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_reward_claim(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_researcher() TO authenticated;

-- Hapus policy lama jika skrip dijalankan ulang
DROP POLICY IF EXISTS "researchers_self_read" ON public.researchers;
DROP POLICY IF EXISTS "settings_admin_all" ON public.app_settings;
DROP POLICY IF EXISTS "cases_public_read_active" ON public.study_cases;
DROP POLICY IF EXISTS "cases_admin_all" ON public.study_cases;
DROP POLICY IF EXISTS "responses_admin_all" ON public.responses;
DROP POLICY IF EXISTS "emails_admin_all" ON public.used_emails;
DROP POLICY IF EXISTS "proof_admin_all" ON public.issued_proof_codes;
DROP POLICY IF EXISTS "rewards_admin_all" ON public.reward_claims;

CREATE POLICY "researchers_self_read" ON public.researchers
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "settings_admin_all" ON public.app_settings
  FOR ALL TO authenticated USING (public.is_researcher()) WITH CHECK (public.is_researcher());

CREATE POLICY "cases_public_read_active" ON public.study_cases
  FOR SELECT TO anon, authenticated USING (is_active = TRUE OR public.is_researcher());

CREATE POLICY "cases_admin_all" ON public.study_cases
  FOR ALL TO authenticated USING (public.is_researcher()) WITH CHECK (public.is_researcher());

CREATE POLICY "responses_admin_all" ON public.responses
  FOR ALL TO authenticated USING (public.is_researcher()) WITH CHECK (public.is_researcher());

CREATE POLICY "emails_admin_all" ON public.used_emails
  FOR ALL TO authenticated USING (public.is_researcher()) WITH CHECK (public.is_researcher());

CREATE POLICY "proof_admin_all" ON public.issued_proof_codes
  FOR ALL TO authenticated USING (public.is_researcher()) WITH CHECK (public.is_researcher());

CREATE POLICY "rewards_admin_all" ON public.reward_claims
  FOR ALL TO authenticated USING (public.is_researcher()) WITH CHECK (public.is_researcher());

-- ============================================================================
-- Storage Bucket & Policy (learning-media: publik baca, peneliti upload/hapus)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('learning-media', 'learning-media', TRUE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "media_public_read" ON storage.objects;
DROP POLICY IF EXISTS "media_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "media_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "media_admin_delete" ON storage.objects;

CREATE POLICY "media_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'learning-media');

CREATE POLICY "media_admin_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'learning-media' AND public.is_researcher());

CREATE POLICY "media_admin_update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'learning-media' AND public.is_researcher());

CREATE POLICY "media_admin_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'learning-media' AND public.is_researcher());

-- Aktifkan Realtime pada tabel kuota & log
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.responses;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.used_emails;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
