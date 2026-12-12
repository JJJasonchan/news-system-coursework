import { NextResponse } from "next/server";
import { safeReturnTo } from "@/lib/auth/safe-return";
import { clearSessionCookie } from "@/lib/auth/session";

export function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const returnTo = safeReturnTo(requestUrl.searchParams.get("returnTo"));
  const loginUrl = new URL("/login", requestUrl.origin);
  loginUrl.searchParams.set("returnTo", returnTo);

  const response = NextResponse.redirect(loginUrl);
  clearSessionCookie(response);
  return response;
}
