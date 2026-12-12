import "server-only";

import type { ApiEnvelope, ApiPath, NextFetchOptions } from "./contracts";
import { ApiError } from "./errors";

const API_BASE_URL = process.env.FASTAPI_BASE_URL ?? "http://127.0.0.1:8000";

function isApiEnvelope(body: unknown): body is ApiEnvelope<unknown> {
  if (typeof body !== "object" || body === null) return false;

  const envelope = body as Record<string, unknown>;
  return (
    typeof envelope.code === "number" &&
    typeof envelope.message === "string" &&
    "data" in envelope
  );
}

export async function fetchApi<T>(
  path: ApiPath,
  init: RequestInit & { next?: NextFetchOptions } = {},
): Promise<T> {
  if (!path.startsWith("/api/")) throw new Error("非法 API 路径");

  const headers = new Headers(init.headers);
  if (!headers.has("accept")) headers.set("accept", "application/json");

  let response: Response;
  try {
    response = await fetch(new URL(path, API_BASE_URL), {
      ...init,
      headers,
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "服务暂时不可用");
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw new ApiError(response.status || 500, "服务返回了无法识别的响应");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(500, "服务返回了无法识别的响应");
  }

  if (!isApiEnvelope(body)) {
    throw new ApiError(500, "服务返回了无法识别的响应");
  }

  if (body.code >= 400) {
    throw new ApiError(body.code, body.message || "请求失败", body.data);
  }
  if (!response.ok) {
    throw new ApiError(response.status || 500, body.message || "请求失败", body.data);
  }

  return body.data as T;
}
