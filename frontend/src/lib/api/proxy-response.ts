import "server-only";

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth/session";
import { ApiError } from "./errors";

export function readPositiveNewsId(request: NextRequest): number | null {
  const value = request.nextUrl.searchParams.get("newsId");
  if (!value || !/^[1-9]\d*$/.test(value)) return null;

  const newsId = Number(value);
  return Number.isSafeInteger(newsId) ? newsId : null;
}

export function invalidNewsIdResponse(): NextResponse {
  return NextResponse.json(
    { code: 422, message: "newsId 必须为正整数", data: null },
    { status: 422 },
  );
}

export async function proxyResponse<T>(
  operation: () => Promise<T>,
  successMessage: string,
): Promise<NextResponse> {
  try {
    const data = await operation();
    return NextResponse.json({ code: 200, message: successMessage, data });
  } catch (error) {
    const response =
      error instanceof ApiError
        ? NextResponse.json(
            {
              code: error.status,
              message: error.message,
              data: error.data,
            },
            { status: error.status },
          )
        : NextResponse.json(
            { code: 500, message: "服务暂时不可用", data: null },
            { status: 500 },
          );

    if (error instanceof ApiError && error.status === 401) {
      clearSessionCookie(response);
    }

    return response;
  }
}
