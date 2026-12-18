import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CircleSlash, AlertTriangle, CalendarPlus, LogOut, Megaphone, UserRoundCheck, Settings, Sun, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { accessQuery } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/app/BrandLogo";
import { LoadingScreen } from "@/components/app/LoadingScreen";

const NAV = [
  { to: "/today", label: "Today", icon: Sun },
  { to: "/attention", label: "Needs attention", short: "Attention", icon: AlertTriangle },
  { to: "/book", label: "Book call", icon: CalendarPlus },
  { to: "/schedule", label: "Schedule", icon: CalendarDays },
  { to: "/reschedule", label: "To reschedule", icon: CircleSlash, desktopOnly: true },
  { to: "/unr", label: "UNR clients", icon: UserRoundCheck, desktopOnly: true },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/broadcast", label: "Bulk message", icon: Megaphone },
  { to: "/settings", label: "Settings", icon: Settings },
] as { to: "/today" | "/unr" | "/book" | "/schedule" | "/reschedule" | "/attention" | "/clients" | "/broadcast" | "/settings"; label: string; short?: string; icon: typeof Sun; desktopOnly?: boolean }[];

export function AppShell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: access, isLoading } = useQuery(accessQuery);
  const initialCalendarLoads = useIsFetching({
    predicate: (query) => query.queryKey[0] === "calls" && query.state.data === undefined,
  });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (isLoading) return <LoadingScreen message="Opening your coach desk…" />;

  if (access && !access.isCoach) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="surface-card max-w-md p-8 text-center">
          <h1 className="text-2xl font-bold">No access for this account</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {access.user?.email} isn't the coach account. Sign in with your ElevateNow Google account.
          </p>
          <Button className="mt-6" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background md:flex">
      {initialCalendarLoads > 0 && (
        <div className="fixed inset-0 z-50">
          <LoadingScreen message="Syncing your schedule…" />
        </div>
      )}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-5 text-sidebar-foreground md:flex">
        <Brand />
        <nav className="mt-10 flex flex-1 flex-col gap-1">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent !text-sidebar-primary" }}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border pt-4">
          <p className="truncate text-xs text-sidebar-foreground/60">{access?.user?.email}</p>
          <button
            onClick={signOut}
            className="mt-2 flex items-center gap-2 text-sm text-sidebar-foreground/80 hover:text-sidebar-primary"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex pt-[max(0.75rem,env(safe-area-inset-top))] items-center justify-between bg-sidebar px-4 py-3 text-sidebar-foreground md:hidden">
        <Brand />
        <button onClick={signOut} aria-label="Sign out" className="flex size-11 items-center justify-center rounded-lg bg-sidebar-accent text-sidebar-foreground/80">
          <LogOut className="size-4" />
        </button>
      </header>

      <main className="min-w-0 flex-1 pb-24 md:pb-0">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-10 md:py-10">
          <Outlet />
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-t pb-[env(safe-area-inset-bottom)] border-sidebar-border bg-sidebar md:hidden">
        {NAV.filter((item) => !item.desktopOnly).map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium text-sidebar-foreground/70"
            activeProps={{ className: "!text-sidebar-primary" }}
          >
            <item.icon className="size-5" />
            {item.short ?? item.label.split(" ")[0]}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <Link to="/today" className="flex items-center gap-2.5">
      <BrandLogo />
    </Link>
  );
}
