CREATE TABLE public.links (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  code text NOT NULL,
  url text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','VALID','INVALID','UNKNOWN','ERROR')),
  detail text NOT NULL DEFAULT '',
  added_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz,
  CONSTRAINT links_user_code_key UNIQUE (user_id, code)
);
CREATE INDEX links_user_status_idx ON public.links (user_id, status);
CREATE INDEX links_user_checked_idx ON public.links (user_id, checked_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.links TO authenticated;
GRANT ALL ON public.links TO service_role;
ALTER TABLE public.links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own links" ON public.links FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Users add own links" ON public.links FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users update own links" ON public.links FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users delete own links" ON public.links FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  event_type text NOT NULL,
  description text NOT NULL,
  result text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_user_id_idx ON public.activity (user_id, id DESC);
CREATE INDEX activity_user_type_idx ON public.activity (user_id, event_type, id DESC);
GRANT SELECT, INSERT, DELETE ON public.activity TO authenticated;
GRANT ALL ON public.activity TO service_role;
ALTER TABLE public.activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own activity" ON public.activity FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Users add own activity" ON public.activity FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users delete own activity" ON public.activity FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.user_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid(),
  discord_enabled boolean NOT NULL DEFAULT false,
  notify_on_invalid boolean NOT NULL DEFAULT true,
  notify_on_unknown boolean NOT NULL DEFAULT false,
  notify_on_error boolean NOT NULL DEFAULT true,
  page_size integer NOT NULL DEFAULT 50 CHECK (page_size BETWEEN 10 AND 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.user_settings TO authenticated;
GRANT ALL ON public.user_settings TO service_role;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own settings" ON public.user_settings FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Users add own settings" ON public.user_settings FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users update own settings" ON public.user_settings FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

-- Secret webhook: server only, never readable from the browser.
CREATE TABLE public.discord_webhooks (
  user_id uuid PRIMARY KEY,
  webhook text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.discord_webhooks TO service_role;
ALTER TABLE public.discord_webhooks ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.get_link_stats()
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT json_build_object(
    'total', count(*),
    'valid', count(*) FILTER (WHERE status = 'VALID'),
    'invalid', count(*) FILTER (WHERE status = 'INVALID'),
    'unknown', count(*) FILTER (WHERE status = 'UNKNOWN'),
    'pending', count(*) FILTER (WHERE status = 'PENDING'),
    'error', count(*) FILTER (WHERE status = 'ERROR'),
    'last_check', max(checked_at),
    'activity_count', (SELECT count(*) FROM public.activity WHERE user_id = (select auth.uid()))
  )
  FROM public.links
  WHERE user_id = (select auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.get_link_stats() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_link_stats() TO authenticated, service_role;