ALTER TABLE public.coach_settings ADD COLUMN IF NOT EXISTS message_templates jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE public.call_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id uuid NOT NULL DEFAULT auth.uid(),
  event_id text NOT NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  call_type text,
  client_name text,
  action text NOT NULL CHECK (action IN ('missed', 'done', 'cleared', 'rescheduled')),
  call_start timestamptz NOT NULL,
  new_start timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_activity TO authenticated;
GRANT ALL ON public.call_activity TO service_role;
ALTER TABLE public.call_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach manages own call activity" ON public.call_activity FOR ALL TO authenticated
  USING (coach_id = auth.uid() AND public.has_role(auth.uid(), 'coach'))
  WITH CHECK (coach_id = auth.uid() AND public.has_role(auth.uid(), 'coach'));
CREATE INDEX call_activity_coach_start_idx ON public.call_activity (coach_id, call_start DESC);