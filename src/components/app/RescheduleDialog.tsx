import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { rescheduleCall, type CallDTO } from "@/lib/calendar.functions";
import { CALL_TYPES, formatDateShort, formatTime12, istDateKey, istTimeKey, toIstIso } from "@/lib/coach-rules";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SlotPicker } from "./SlotPicker";

export function RescheduleDialog({
  call,
  onClose,
  onDone,
}: {
  call: CallDTO | null;
  onClose: () => void;
  onDone: (call: CallDTO, result: { start: string; link: string | null; eventId: string }) => void;
}) {
  const queryClient = useQueryClient();
  const move = useServerFn(rescheduleCall);
  const [dateKey, setDateKey] = useState("");
  const [time, setTime] = useState("");
  const [scope, setScope] = useState<"one" | "following">("one");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (call) {
      setDateKey(istDateKey(call.start));
      setTime(istTimeKey(call.start));
      setScope("one");
    }
  }, [call]);

  async function save() {
    if (!call || !dateKey || !time) return;
    setSaving(true);
    try {
      const result = await move({ data: { eventId: call.eventId, newStartIso: toIstIso(dateKey, time), scope } });
      toast.success("Calendar updated");
      queryClient.invalidateQueries({ queryKey: ["calls"] });
      queryClient.invalidateQueries({ queryKey: ["day"] });
      onDone(call, result);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const duration = call ? CALL_TYPES[call.type].duration : 15;

  return (
    <Dialog open={!!call} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Reschedule {call?.clientName}</DialogTitle>
          <DialogDescription>
            Currently {call ? `${formatDateShort(call.start)} at ${formatTime12(call.start)}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rs-date">New date</Label>
            <Input id="rs-date" type="date" value={dateKey} onChange={(e) => setDateKey(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rs-time">New time</Label>
            <Input id="rs-time" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        {call?.seriesId && (
          <RadioGroup value={scope} onValueChange={(v) => setScope(v as "one" | "following")} className="gap-2">
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="one" /> Only this week's call
            </label>
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="following" /> This and every following week
            </label>
          </RadioGroup>
        )}
        {dateKey && <SlotPicker dateKey={dateKey} durationMin={duration} time={time} onTimeChange={setTime} />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !time}>
            {saving && <Loader2 className="animate-spin" />} Move call
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
