import { parseThemeMode } from "./theme";

it.each(["light", "dark", "system"])("accepts %s", (mode) => {
  expect(parseThemeMode(mode)).toBe(mode);
});

it("falls back to system", () => {
  expect(parseThemeMode("unknown")).toBe("system");
});
