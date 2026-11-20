import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCalls, getMissedCalls } from "./calendar.functions";

export function useCalls(fromDate: string, days: number) {
  const fetchCalls = useServerFn(getCalls);
  return useQuery({
    queryKey: ["calls", fromDate, days],
    queryFn: () => fetchCalls({ data: { fromDate, days } }),
    refetchOnWindowFocus: true,
    refetchInterval: 2 * 60_000,
  });
}

/** Banana-yellow calls from the last two weeks that still need a new slot. */
export function useMissedCalls() {
  const fetchMissed = useServerFn(getMissedCalls);
  return useQuery({
    queryKey: ["missed"],
    queryFn: () => fetchMissed(),
    refetchOnWindowFocus: true,
  });
}
