import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api/errors";
import { fetchApi } from "@/lib/api/fetch-api";
import { validateAuthRequest } from "@/lib/auth/request-security";
import { clearSessionCookie, getSessionToken } from "@/lib/auth/session";

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  const token = await getSessionToken();

  if (!token) {
    const response = NextResponse.json({
      code: 200,
      message: "退出登录成功",
      data: null,
    });
    clearSessionCookie(response);
    return response;
  }

  try {
    await fetchApi<null>("/api/users/logout", {
      method: "POST",
      cache: "no-store",
      headers: { authorization: `Bearer ${token}` },
    });

    const response = NextResponse.json({
      code: 200,
      message: "退出登录成功",
      data: null,
    });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    const response =
      error instanceof ApiError
        ? NextResponse.json(
            { code: error.status, message: error.message, data: error.data },
            { status: error.status },
          )
        : NextResponse.json(
            { code: 500, message: "退出登录失败", data: null },
            { status: 500 },
          );
    clearSessionCookie(response);
    return response;
  }
}
