import { NextResponse } from "next/server";
import type { UserInfo } from "@/lib/api/contracts";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { proxyResponse } from "@/lib/api/proxy-response";
import { validateAuthRequest } from "@/lib/auth/request-security";
import { safeHttpUrl } from "@/lib/content/safe-url";

export async function GET() {
  return proxyResponse(
    () => protectedFetch<UserInfo>("/api/users/info", { method: "GET" }),
    "获取用户信息成功",
  );
}

export async function PATCH(request: Request) {
  const requestError = validateAuthRequest(request, { requireJson: true });
  if (requestError) return requestError;

  const body = await readJsonBody(request);
  if (body === INVALID_JSON) return invalidJsonResponse();
  if (hasUnsafeAvatar(body)) return invalidAvatarResponse();

  return proxyResponse(
    () =>
      protectedFetch<UserInfo>("/api/users/info", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    "修改用户信息成功",
  );
}

const INVALID_JSON = Symbol("invalid-json");

async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return INVALID_JSON;
  }
}

function invalidJsonResponse() {
  return NextResponse.json(
    { code: 400, message: "请求格式错误", data: null },
    { status: 400 },
  );
}

function hasUnsafeAvatar(body: unknown): boolean {
  if (typeof body !== "object" || body === null || !("avatar" in body)) {
    return false;
  }

  const avatar = (body as Record<string, unknown>).avatar;
  if (avatar === null || (typeof avatar === "string" && avatar.trim() === "")) {
    return false;
  }
  return typeof avatar !== "string" || safeHttpUrl(avatar) === null;
}

function invalidAvatarResponse() {
  return NextResponse.json(
    {
      code: 422,
      message: "请求参数校验失败",
      data: [
        {
          location: ["body", "avatar"],
          message: "头像地址必须是绝对 HTTP(S) URL",
          type: "value_error",
        },
      ],
    },
    { status: 422 },
  );
}
