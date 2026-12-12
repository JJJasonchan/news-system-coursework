import type { NextRequest } from "next/server";
import type { FavoriteList } from "@/lib/api/contracts";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { proxyResponse } from "@/lib/api/proxy-response";

const PAGE_SIZE = 10;

export async function GET(request: NextRequest) {
  const page = readPage(request);
  if (page === null) {
    return Response.json(
      { code: 422, message: "page 必须为正整数", data: null },
      { status: 422 },
    );
  }

  return proxyResponse(
    () =>
      protectedFetch<FavoriteList>(
        `/api/favorite/list?page=${page}&pageSize=${PAGE_SIZE}`,
        { method: "GET" },
      ),
    "获取收藏列表成功",
  );
}

function readPage(request: NextRequest): number | null {
  const params = request.nextUrl.searchParams;
  if (!params.has("page")) return 1;
  const raw = params.get("page");
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const page = Number(raw);
  return Number.isSafeInteger(page) ? page : null;
}
