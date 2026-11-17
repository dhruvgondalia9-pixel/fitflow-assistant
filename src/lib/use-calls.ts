import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCalls } from "./calendar.functions";

export function useCalls(fromDate: string, days: number) {
  const fetchCalls = useServerFn(getCalls);
  return useQuery({
    queryKey: ["calls", fromDate, days],
    queryFn: () => fetchCalls({ data: { fromDate, days } }),
    refetchOnWindowFocus: true,
  });
}
