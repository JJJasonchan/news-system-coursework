import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionToken,
  requireSession,
  SESSION_COOKIE,
  setSessionCookie,
} from "./session";

const { getCookie, redirect } = vi.hoisted(() => ({
  getCookie: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: getCookie })),
}));
vi.mock("next/navigation", () => ({ redirect }));

afterEach(() => {
  getCookie.mockReset();
  redirect.mockClear();
  vi.unstubAllEnvs();
});

it("reads the session only from the server cookie store", async () => {
  getCookie.mockReturnValue({ name: SESSION_COOKIE, value: "server-token" });

  await expect(getSessionToken()).resolves.toBe("server-token");
  expect(getCookie).toHaveBeenCalledWith("fake_news_session");
});

it("sets a two-hour HttpOnly Lax production cookie", () => {
  vi.stubEnv("NODE_ENV", "production");
  const response = NextResponse.json({ ok: true });

  setSessionCookie(response, "server-token");

  expect(response.headers.get("set-cookie")).toContain(
    "fake_news_session=server-token",
  );
  expect(response.headers.get("set-cookie")).toContain("Path=/");
  expect(response.headers.get("set-cookie")).toContain("Max-Age=7200");
  expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  expect(response.headers.get("set-cookie")).toContain("Secure");
  expect(response.headers.get("set-cookie")).toContain("SameSite=lax");
});

it("clears the session using the same cookie boundary", () => {
  const response = NextResponse.json({ ok: true });

  clearSessionCookie(response);

  const header = response.headers.get("set-cookie");
  expect(header).toContain("fake_news_session=");
  expect(header).toContain("Max-Age=0");
  expect(header).toContain("HttpOnly");
  expect(header).toContain("SameSite=lax");
});

it("requires the server session without exposing it to the browser", async () => {
  getCookie.mockReturnValue({ name: SESSION_COOKIE, value: "server-token" });

  await expect(requireSession("/account/profile")).resolves.toBe(
    "server-token",
  );
  expect(redirect).not.toHaveBeenCalled();
});

it("redirects a missing session to login with the exact encoded return path", async () => {
  getCookie.mockReturnValue(undefined);

  await expect(requireSession("/account/security")).rejects.toThrow(
    "NEXT_REDIRECT:/login?returnTo=%2Faccount%2Fsecurity",
  );
  expect(redirect).toHaveBeenCalledWith(
    "/login?returnTo=%2Faccount%2Fsecurity",
  );
});
