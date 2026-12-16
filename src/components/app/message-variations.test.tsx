import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MessageVariationControls } from "./MessageVariationControls";
const ai = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/message-rephrase.functions", () => ({ rephraseMessage: ai }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function Editor() {
  const [text, setText] = useState("Hi Asha, your weekly call is booked tomorrow at 3:30 PM.");
  const [withLink, setWithLink] = useState(false);
  return <><MessageVariationControls source="Hi Asha, your weekly call is booked tomorrow at 3:30 PM." text={text} kind="confirm" clientName="Asha Patel" link="https://zoom.us/j/test" withLink={withLink} onChange={setText} /><textarea aria-label="Draft" value={text} onChange={(e) => setText(e.target.value)} /><button onClick={() => setWithLink(!withLink)}>Toggle link</button></>;
}
function mount() { render(<QueryClientProvider client={new QueryClient()}><Editor /></QueryClientProvider>); }
describe("message editing interactions", () => {
  it("cycles four variations and keeps facts and the selected Zoom link", () => {
    mount(); fireEvent.click(screen.getByRole("button", { name: "Shuffle Variation" }));
    expect(screen.getByText("Variation 1 of 4")).toBeInTheDocument();
    expect((screen.getByLabelText("Draft") as HTMLTextAreaElement).value).toContain("3:30 PM");
    fireEvent.click(screen.getByRole("button", { name: "Toggle link" }));
    fireEvent.click(screen.getByRole("button", { name: "👔 Professional" }));
    expect((screen.getByLabelText("Draft") as HTMLTextAreaElement).value).toContain("https://zoom.us/j/test");
    fireEvent.click(screen.getByRole("button", { name: "Restore original" }));
    expect((screen.getByLabelText("Draft") as HTMLTextAreaElement).value).toContain("Hi Asha");
  });
  it("rephrases the current edited draft only after an explicit action", async () => {
    ai.mockResolvedValue({ text: "Hello Asha, your weekly call is booked tomorrow at 3:30 PM.", error: null }); mount();
    expect(ai).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "Hi Asha, edited call tomorrow at 3:30 PM." } });
    fireEvent.click(screen.getByRole("button", { name: "AI Rephrase" }));
    await screen.findByText("AI rewrite ready — review before sending.");
    expect(ai).toHaveBeenCalledWith({ data: { text: "Hi Asha, edited call tomorrow at 3:30 PM.", clientName: "Asha Patel", tone: "friendly" } });
  });
  it("keeps edited text when AI fails and still permits offline shuffle", async () => {
    ai.mockRejectedValue(new Error("offline")); mount();
    const original = (screen.getByLabelText("Draft") as HTMLTextAreaElement).value;
    fireEvent.click(screen.getByRole("button", { name: "AI Rephrase" }));
    await screen.findByText(/Your draft is unchanged/);
    expect(screen.getByLabelText("Draft")).toHaveValue(original);
    fireEvent.click(screen.getByRole("button", { name: "Shuffle Variation" }));
    expect(screen.getByLabelText("Draft")).not.toHaveValue(original);
  });
  it("does not overwrite edits made while AI runs", async () => {
    let resolve: ((value: { text: string; error: null }) => void) | undefined;
    ai.mockImplementation(() => new Promise((r) => { resolve = r; })); mount();
    fireEvent.click(screen.getByRole("button", { name: "AI Rephrase" }));
    await waitFor(() => expect(ai).toHaveBeenCalledOnce());
    fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "Keep my latest edit" } });
    resolve?.({ text: "Older rewrite", error: null });
    await screen.findByText(/Your edits were kept/);
    expect(screen.getByLabelText("Draft")).toHaveValue("Keep my latest edit");
  });
});
