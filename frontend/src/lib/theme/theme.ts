export type ThemeMode = "light" | "dark" | "system";

export function parseThemeMode(value: string | undefined): ThemeMode {
  return value === "light" || value === "dark" || value === "system"
    ? value
    : "system";
}
