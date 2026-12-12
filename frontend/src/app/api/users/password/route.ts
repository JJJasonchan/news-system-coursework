import { NextResponse } from "next/server";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { proxyResponse } from "@/lib/api/proxy-response";
import { validateAuthRequest } from "@/lib/auth/request-security";
import { clearSessionCookie } from "@/lib/auth/session";

export async function PATCH(request: Request) {
  const requestError = validateAuthRequest(request, { requireJson: true });
  if (requestError) return requestError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: 400, message: "请求格式错误", data: null },
      { status: 400 },
    );
  }

  const response = await proxyResponse(
    () =>
      protectedFetch<null>("/api/users/password", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    "修改密码成功，请重新登录",
  );

  if (response.status === 200) clearSessionCookie(response);
  return response;
}
