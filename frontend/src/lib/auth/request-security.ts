import "server-only";

import { NextResponse } from "next/server";

type AuthRequestOptions = {
  requireJson?: boolean;
};

export function validateAuthRequest(
  request: Request,
  { requireJson = false }: AuthRequestOptions = {},
): NextResponse | null {
  const trustedOrigin = process.env.APP_ORIGIN || new URL(request.url).origin;
  const requestOrigin = request.headers.get("origin");

  if (!requestOrigin || requestOrigin !== trustedOrigin) {
    return NextResponse.json(
      { code: 403, message: "请求来源无效", data: null },
      { status: 403 },
    );
  }

  if (requireJson) {
    const mediaType = request.headers
      .get("content-type")
      ?.split(";", 1)[0]
      .trim()
      .toLowerCase();
    if (mediaType !== "application/json") {
      return NextResponse.json(
        { code: 415, message: "仅支持 application/json 请求", data: null },
        { status: 415 },
      );
    }
  }

  return null;
}
