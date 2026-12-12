import { parsePositivePage, selectCategory } from "./news-query";

const categories = [
  { id: 3, name: "国内", sortOrder: 1 },
  { id: 8, name: "科技", sortOrder: 2 },
];

it("uses the requested enabled category", () => {
  expect(selectCategory(categories, "8")?.id).toBe(8);
});

it("falls back to the first category", () => {
  expect(selectCategory(categories, "999")?.id).toBe(3);
});

it("returns null for no categories", () => {
  expect(selectCategory([], undefined)).toBeNull();
});

it.each([
  [undefined, 1],
  ["0", 1],
  ["abc", 1],
  ["3", 3],
] as const)("normalizes page %s", (raw, expected) => {
  expect(parsePositivePage(raw)).toBe(expected);
});
