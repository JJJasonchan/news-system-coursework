import "server-only";

import { getSessionToken } from "@/lib/auth/session";
import type { ApiPath } from "./contracts";
import { ApiError } from "./errors";
import { fetchApi } from "./fetch-api";

export async function protectedFetch<T>(
  path: ApiPath,
  init: RequestInit = {},
): Promise<T> {
  const token = await getSessionToken();
  if (!token) throw new ApiError(401, "请先登录");

  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);

  return fetchApi<T>(path, {
    ...init,
    cache: "no-store",
    headers,
  });
}
