import { safeReturnTo } from "./safe-return";

it.each([
  null,
  "",
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "/login",
  "/login/account",
  "/register?returnTo=/news/1",
])(
  "rejects unsafe return target %s",
  (value) => expect(safeReturnTo(value)).toBe("/"),
);

it("accepts a same-origin content path", () => {
  expect(safeReturnTo("/news/7?from=favorites")).toBe(
    "/news/7?from=favorites",
  );
});
