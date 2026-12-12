import type { Category } from "@/lib/api/contracts";

export function selectCategory(
  categories: Category[],
  raw: string | undefined,
): Category | null {
  if (categories.length === 0) return null;

  if (raw && /^\d+$/.test(raw)) {
    const requestedId = Number(raw);
    const requested = categories.find(({ id }) => id === requestedId);
    if (requested) return requested;
  }

  return categories[0] ?? null;
}

export function parsePositivePage(raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) return 1;

  const page = Number(raw);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
