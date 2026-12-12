import type { NextRequest } from "next/server";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { proxyResponse } from "@/lib/api/proxy-response";
import { validateAuthRequest } from "@/lib/auth/request-security";

export async function DELETE(request: NextRequest) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  return proxyResponse(
    () => protectedFetch<null>("/api/favorite/clear", { method: "DELETE" }),
    "清空收藏成功",
  );
}
