const LOCAL_ORIGIN = "http://local";
const AUTH_PATHS = new Set(["/login", "/register"]);

export function safeReturnTo(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/";

  try {
    const target = new URL(value, LOCAL_ORIGIN);
    const isAuthPath = [...AUTH_PATHS].some(
      (path) => target.pathname === path || target.pathname.startsWith(`${path}/`),
    );
    if (target.origin !== LOCAL_ORIGIN || isAuthPath) {
      return "/";
    }

    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/";
  }
}

export function sessionInvalidationPath(returnTo: string): string {
  return `/api/auth/session?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;
}
