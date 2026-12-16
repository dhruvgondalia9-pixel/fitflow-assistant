import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CallDTO } from "@/lib/calendar.functions";
import { useCallActions } from "./CallActions";
import { MorningBrief } from "./MorningBrief";
import { TextTasks } from "./TextTasks";

const mocks = vi.hoisted(() => ({ status: vi.fn(), open: vi.fn(), log: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/message-rephrase.functions", () => ({ rephraseMessage: vi.fn() }));
vi.mock("@/lib/calendar.functions", () => ({ setCallStatus: mocks.status }));
vi.mock("@/lib/whatsapp-send", () => ({ openWhatsApp: mocks.open, logMessage: mocks.log }));
vi.mock("./RescheduleDialog", () => ({ RescheduleDialog: () => null }));
vi.mock("@/lib/queries", async () => {
  const { mapSettings } = await import("@/lib/settings-shape");
  return {
    settingsQuery: { queryKey: ["settings"], queryFn: async () => mapSettings(null) },
    clientsQuery: { queryKey: ["clients"], queryFn: async () => [] },
    unrLogQuery: () => ({ queryKey: ["unr-log"], queryFn: async () => [] }),
  };
});

const call: CallDTO = { eventId: "fixture-1", clientId: "fixture-client", clientName: "Test Coach Client", clientPhone: "919000000001", ehrId: "fixture", type: "weekly", title: "Fixture", start: "2026-12-16T12:00:00+05:30", end: "2026-12-16T12:15:00+05:30", colorId: "9", status: "done", sentKinds: [], seriesId: null, link: "https://zoom.us/j/fixture", htmlLink: null };

function Outcomes() {
  const actions = useCallActions();
  return <><button onClick={() => void actions.setStatus(call, "video")}>Video outcome</button><button onClick={() => void actions.setStatus(call, "audio")}>Audio outcome</button><button onClick={() => void actions.setStatus(call, "missed")}>Missed outcome</button>{actions.dialogs}</>;
}
function Queue() {
  const actions = useCallActions();
  return <MorningBrief calls={[call, { ...call, eventId: "fixture-2", clientName: "Second Fixture" }]} texts={[]} counts={{}} loading={false} actions={actions} />;
}
function mount(child: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  client.setQueryData(["calls", "fixture"], { calls: [call] });
  const invalidation = vi.spyOn(client, "invalidateQueries");
  render(<QueryClientProvider client={client}>{child}</QueryClientProvider>);
  return { client, invalidation };
}
beforeEach(() => { vi.clearAllMocks(); mocks.status.mockResolvedValue({ eventId: call.eventId }); mocks.log.mockResolvedValue(undefined); });
afterEach(cleanup);

describe("outcome interactions with a fake Calendar", () => {
  it.each([["Video outcome", "video", "9"], ["Audio outcome", "audio", "2"]])("%s updates the call and refreshes monthly coverage", async (button, status, colorId) => {
    const { client, invalidation } = mount(<Outcomes />);
    fireEvent.click(screen.getByRole("button", { name: button }));
    await waitFor(() => expect(mocks.status).toHaveBeenCalledWith({ data: { eventId: "fixture-1", status } }));
    await waitFor(() => expect(invalidation).toHaveBeenCalledWith({ queryKey: ["monthly-calls"] }));
    expect(client.getQueryData<{ calls: CallDTO[] }>(["calls", "fixture"])?.calls[0]?.colorId).toBe(colorId);
  });
  it("missed adds yellow, refreshes rescheduling, and offers the requested draft without a checked link", async () => {
    const { client, invalidation } = mount(<Outcomes />);
    fireEvent.click(screen.getByRole("button", { name: "Missed outcome" }));
    await screen.findByRole("dialog");
    expect(screen.getByLabelText("Message")).toHaveValue("Hey Test, missed you on our call today! No worries at all — let me know when you're free today or tomorrow so we can reschedule your slot.");
    expect(screen.getByRole("checkbox", { name: "Add Zoom link" })).not.toBeChecked();
    expect(client.getQueryData<{ calls: CallDTO[] }>(["calls", "fixture"])?.calls[0]?.colorId).toBe("5");
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ["missed"] });
    expect(mocks.open).not.toHaveBeenCalled();
  });
});

describe("manual reminder queue interactions", () => {
  it("opens one named reminder, records it, advances, and resets the link checkbox", async () => {
    mount(<Queue />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Start Morning Reminders" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Start Morning Reminders" }));
    const toggle = screen.getByRole("checkbox", { name: "Add Zoom link" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "Open reminder in WhatsApp" }));
    await screen.findByRole("heading", { name: "Second Fixture" });
    expect(mocks.open).toHaveBeenCalledOnce();
    expect(mocks.open.mock.calls[0]?.[1]).toContain("https://zoom.us/j/fixture");
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ eventId: "fixture-1", kind: "reminder", requireSaved: true }));
    expect(screen.getByRole("checkbox", { name: "Add Zoom link" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Open reminder in WhatsApp" }));
    await screen.findByText(/All reminders reviewed/);
    expect(mocks.open.mock.calls[1]?.[1]).not.toContain("zoom.us");
    expect(mocks.open.mock.calls[0]?.[1]).toMatch(/^Hey Test!/);
    expect(mocks.open.mock.calls[1]?.[1]).toMatch(/^Hi Second!/);
  });
});

describe("workout queue rotation", () => {
  it("alternates variants and hides a task only after its history is saved", async () => {
    mount(<TextTasks tasks={[{ eventId: "text-1", kind: "workout_reminder", title: "Text fixture", start: call.start, clientId: call.clientId, clientName: "First Fixture", clientPhone: call.clientPhone, sent: false }, { eventId: "text-2", kind: "workout_reminder", title: "Text fixture", start: call.start, clientId: call.clientId, clientName: "Second Fixture", clientPhone: call.clientPhone, sent: false }]} />);
    await screen.findByText("Texts to send today · 2");
    fireEvent.click(screen.getAllByRole("button", { name: "Send", exact: true })[0]!);
    await screen.findByText("Texts to send today · 1");
    expect(mocks.open.mock.calls[0]?.[1]).toMatch(/^Hey First!/);
    fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
    await waitFor(() => expect(screen.queryByText(/Texts to send today/)).not.toBeInTheDocument());
    expect(mocks.open.mock.calls[1]?.[1]).toMatch(/^Hi Second!/);
    expect(mocks.log).toHaveBeenCalledTimes(2);
  });
});
