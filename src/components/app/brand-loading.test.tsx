import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { AppShell } from "./AppShell";

const mocks = vi.hoisted(() => ({ fetchCalls: vi.fn() }));
vi.mock("@/lib/queries", () => ({
  accessQuery: { queryKey: ["access"], queryFn: async () => ({ isCoach: true, user: { email: "fixture@example.test" } }) },
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  Outlet: () => {
    const { data } = useQuery({ queryKey: ["calls", "fixture"], queryFn: mocks.fetchCalls });
    return <div>{data ? "Calendar ready" : "Calendar pending"}</div>;
  },
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("branded initial loading", () => {
  it("waits for access before mounting calendar content", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mocks.fetchCalls.mockResolvedValue({ calls: [] });
    render(<QueryClientProvider client={client}><AppShell /></QueryClientProvider>);
    expect(screen.getByText("Opening your coach desk…")).toBeInTheDocument();
    expect(screen.queryByText("Calendar pending")).not.toBeInTheDocument();
    await screen.findByText("Calendar ready");
  });

  it("mounts the calendar behind the splash and removes it when data arrives", async () => {
    let release!: (value: unknown) => void;
    mocks.fetchCalls.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["access"], { isCoach: true, user: { email: "fixture@example.test" } });
    render(<QueryClientProvider client={client}><AppShell /></QueryClientProvider>);
    await screen.findByText("Syncing your schedule…");
    expect(screen.getByText("Calendar pending")).toBeInTheDocument();
    release({ calls: [] });
    await screen.findByText("Calendar ready");
    await waitFor(() => expect(screen.queryByText("Syncing your schedule…")).not.toBeInTheDocument());
  });

  it("does not cover cached calls during background refresh", async () => {
    mocks.fetchCalls.mockImplementation(() => new Promise(() => {}));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["access"], { isCoach: true, user: { email: "fixture@example.test" } });
    client.setQueryData(["calls", "fixture"], { calls: [] });
    render(<QueryClientProvider client={client}><AppShell /></QueryClientProvider>);
    await waitFor(() => expect(mocks.fetchCalls).toHaveBeenCalled());
    expect(screen.getByText("Calendar ready")).toBeInTheDocument();
    expect(screen.queryByText("Syncing your schedule…")).not.toBeInTheDocument();
  });
});