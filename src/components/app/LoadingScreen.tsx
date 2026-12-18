import { BrandMark } from "@/components/app/BrandLogo";

export function LoadingScreen({ message = "Syncing today's schedule…" }: { message?: string }) {
  return (
    <div
      className="paper-grid relative grid min-h-screen place-items-center overflow-hidden bg-loading-background px-6"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/5 blur-3xl" />
      <div className="relative flex w-full max-w-xs flex-col items-center text-center">
        <div className="relative flex size-32 items-center justify-center">
          <div className="loading-halo absolute inset-3 rounded-full bg-primary/20 blur-2xl" />
          <div className="relative flex size-24 items-center justify-center rounded-3xl border border-primary/20 bg-card shadow-[var(--shadow-lift)]">
            <BrandMark className="size-16" />
          </div>
        </div>
        <p className="mt-6 font-display text-2xl font-bold tracking-tight">Coach Desk</p>
        <p className="mt-1 text-xs font-medium uppercase tracking-[0.18em] text-primary/70">Elevate Now</p>
        <div className="mt-8 h-0.5 w-44 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
          <div className="loading-glide h-full w-1/2 rounded-full bg-primary" />
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}
