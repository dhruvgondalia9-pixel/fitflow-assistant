import { Badge } from "@/components/ui/badge";
import { CALL_TYPES, type CallType } from "@/lib/coach-rules";

export function CallTypeBadge({ type }: { type: CallType }) {
  return (
    <Badge variant={type} className="rounded-full">
      {CALL_TYPES[type].short} · {CALL_TYPES[type].duration}m
    </Badge>
  );
}
