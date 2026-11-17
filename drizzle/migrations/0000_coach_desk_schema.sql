CREATE TYPE public.app_role AS ENUM ('coach');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.grant_coach_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) IN ('dhruv.gondalia@joinelevatenow.com') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'coach') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_grant_coach
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.grant_coach_role();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TABLE public.coach_settings (
  user_id uuid PRIMARY KEY,
  coach_name text NOT NULL DEFAULT 'Dhruv Gondalia',
  coach_first_name text NOT NULL DEFAULT 'Dhruv',
  default_zoom_link text,
  onboarding_template text,
  reminder_template text,
  confirm_template text,
  reschedule_template text,
  work_start_hour int NOT NULL DEFAULT 11,
  work_end_hour int NOT NULL DEFAULT 20,
  stretch_end_hour int NOT NULL DEFAULT 21,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coach_settings TO authenticated;
GRANT ALL ON public.coach_settings TO service_role;
ALTER TABLE public.coach_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach manages own settings" ON public.coach_settings FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.has_role(auth.uid(), 'coach'))
  WITH CHECK (user_id = auth.uid() AND public.has_role(auth.uid(), 'coach'));
CREATE TRIGGER coach_settings_updated_at BEFORE UPDATE ON public.coach_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id uuid NOT NULL DEFAULT auth.uid(),
  full_name text NOT NULL,
  phone text,
  ehr_id text,
  stage text NOT NULL DEFAULT 'new',
  notes text,
  onboarding_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (coach_id, ehr_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO authenticated;
GRANT ALL ON public.clients TO service_role;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach manages own clients" ON public.clients FOR ALL TO authenticated
  USING (coach_id = auth.uid() AND public.has_role(auth.uid(), 'coach'))
  WITH CHECK (coach_id = auth.uid() AND public.has_role(auth.uid(), 'coach'));
CREATE TRIGGER clients_updated_at BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX clients_coach_idx ON public.clients (coach_id, full_name);

CREATE TABLE public.message_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id uuid NOT NULL DEFAULT auth.uid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  event_id text,
  kind text NOT NULL,
  body text NOT NULL,
  channel text NOT NULL DEFAULT 'whatsapp_link',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_log TO authenticated;
GRANT ALL ON public.message_log TO service_role;
ALTER TABLE public.message_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach manages own message log" ON public.message_log FOR ALL TO authenticated
  USING (coach_id = auth.uid() AND public.has_role(auth.uid(), 'coach'))
  WITH CHECK (coach_id = auth.uid() AND public.has_role(auth.uid(), 'coach'));
CREATE INDEX message_log_coach_idx ON public.message_log (coach_id, created_at DESC);