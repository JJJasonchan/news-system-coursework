import type { NextRequest } from "next/server";
import { protectedFetch } from "@/lib/api/protected-fetch";
import {
  invalidNewsIdResponse,
  proxyResponse,
  readPositiveNewsId,
} from "@/lib/api/proxy-response";
import { validateAuthRequest } from "@/lib/auth/request-security";

export async function POST(request: NextRequest) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  const newsId = readPositiveNewsId(request);
  if (newsId === null) return invalidNewsIdResponse();

  return proxyResponse(
    () =>
      protectedFetch<null>(`/api/history/add?newsId=${newsId}`, {
        method: "POST",
      }),
    "添加成功",
  );
}
