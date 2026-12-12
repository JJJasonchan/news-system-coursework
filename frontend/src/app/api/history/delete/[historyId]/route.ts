import type { NextRequest } from "next/server";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { proxyResponse } from "@/lib/api/proxy-response";
import { validateAuthRequest } from "@/lib/auth/request-security";

type HistoryRouteContext = {
  params: Promise<{ historyId: string }>;
};

export async function DELETE(
  request: NextRequest,
  context: HistoryRouteContext,
) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  const { historyId: rawHistoryId } = await context.params;
  const historyId = readPositiveInteger(rawHistoryId);
  if (historyId === null) {
    return Response.json(
      { code: 422, message: "historyId 必须为正整数", data: null },
      { status: 422 },
    );
  }

  return proxyResponse(
    () =>
      protectedFetch<null>(`/api/history/delete/${historyId}`, {
        method: "DELETE",
      }),
    "删除历史记录成功",
  );
}

function readPositiveInteger(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}
