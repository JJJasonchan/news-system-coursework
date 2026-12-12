import type { NextRequest } from "next/server";
import { protectedFetch } from "@/lib/api/protected-fetch";
import {
  invalidNewsIdResponse,
  proxyResponse,
  readPositiveNewsId,
} from "@/lib/api/proxy-response";

type FavoriteCheck = { isFavorite: boolean };

export async function GET(request: NextRequest) {
  const newsId = readPositiveNewsId(request);
  if (newsId === null) return invalidNewsIdResponse();

  return proxyResponse(
    () =>
      protectedFetch<FavoriteCheck>(`/api/favorite/check?newsId=${newsId}`, {
        method: "GET",
      }),
    "检查收藏状态成功",
  );
}
