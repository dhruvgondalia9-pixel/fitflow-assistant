import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/AppShell";
import { LoadingScreen } from "@/components/app/LoadingScreen";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  pendingComponent: () => <LoadingScreen message="Opening your coach desk…" />,
  pendingMs: 0,
  pendingMinMs: 0,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: AppShell,
});
