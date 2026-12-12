import { NextResponse } from "next/server";
import type { UserAuthData } from "@/lib/api/contracts";
import { ApiError } from "@/lib/api/errors";
import { fetchApi } from "@/lib/api/fetch-api";
import { validateAuthRequest } from "@/lib/auth/request-security";
import { setSessionCookie } from "@/lib/auth/session";

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request, { requireJson: true });
  if (requestError) return requestError;

  try {
    const body: unknown = await request.json();
    const credentials = readCredentials(body);
    const data: unknown = await fetchApi<UserAuthData>("/api/users/login", {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(credentials),
    });
    if (!isUserAuthData(data)) {
      throw new ApiError(502, "认证服务返回了无效响应");
    }

    const response = NextResponse.json({
      code: 200,
      message: "登录成功",
      data: { userInfo: data.userInfo },
    });
    setSessionCookie(response, data.token);
    return response;
  } catch (error) {
    return authErrorResponse(error);
  }
}

function isUserAuthData(data: unknown): data is UserAuthData {
  if (typeof data !== "object" || data === null) return false;
  const record = data as Record<string, unknown>;
  if (typeof record.token !== "string" || record.token.length === 0) {
    return false;
  }
  if (typeof record.userInfo !== "object" || record.userInfo === null) {
    return false;
  }

  const userInfo = record.userInfo as Record<string, unknown>;
  return typeof userInfo.id === "number" && typeof userInfo.username === "string";
}

function readCredentials(body: unknown) {
  const record =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : {};

  return {
    username: typeof record.username === "string" ? record.username : "",
    password: typeof record.password === "string" ? record.password : "",
  };
}

function authErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { code: error.status, message: error.message, data: error.data },
      { status: error.status },
    );
  }

  return NextResponse.json(
    { code: 400, message: "请求格式错误", data: null },
    { status: 400 },
  );
}
