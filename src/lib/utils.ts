import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function matchesClientSearch(name: string, ehrId: string | null | undefined, query: string): boolean {
  const term = query.trim().toLowerCase();
  return !term || name.toLowerCase().includes(term) || (ehrId ?? "").toLowerCase().includes(term);
}
