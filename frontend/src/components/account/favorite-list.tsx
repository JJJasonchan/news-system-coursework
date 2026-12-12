"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NewsCard } from "@/components/news/news-card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineError } from "@/components/ui/inline-error";
import { ToastRegion } from "@/components/ui/toast-region";
import type { ApiEnvelope, FavoriteList } from "@/lib/api/contracts";
import { userMessageForStatus } from "@/lib/api/user-message";
import { safeReturnTo } from "@/lib/auth/safe-return";

export function FavoriteListView({
  data,
  page,
}: {
  data: FavoriteList;
  page: number;
}) {
  const router = useRouter();
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState("");
  const [failureStatus, setFailureStatus] = useState<number | null>(null);
  const [failedAction, setFailedAction] = useState<
    { kind: "remove"; newsId: number } | { kind: "clear" } | null
  >(null);
  const busy = removingId !== null || clearing;
  const clearFailed = failureStatus !== null && failedAction?.kind === "clear";

  async function runAction(
    path: string,
    successFallback: string,
    action: { kind: "remove"; newsId: number } | { kind: "clear" },
  ): Promise<boolean> {
    try {
      const response = await fetch(path, { method: "DELETE" });
      const result = await readEnvelope(response);
      if (response.status === 401) {
        router.replace(loginPath("favorites", page));
        return false;
      }
      if (!response.ok || !result || result.code >= 400) {
        if (response.status === 500 || response.status === 503) {
          setFailureStatus(response.status);
          setFailedAction(action);
        } else {
          setMessage(result?.message || failureMessage(response.status));
        }
        return false;
      }
      setFailureStatus(null);
      setFailedAction(null);
      setMessage(result.message || successFallback);
      router.refresh();
      return true;
    } catch {
      setFailureStatus(503);
      setFailedAction(action);
      return false;
    }
  }

  async function removeFavorite(newsId: number) {
    if (busy) return;
    setRemovingId(newsId);
    setMessage("");
    setFailureStatus(null);
    await runAction(
      `/api/favorite/remove?newsId=${newsId}`,
      "取消收藏成功",
      { kind: "remove", newsId },
    );
    setRemovingId(null);
  }

  async function clearFavorites() {
    if (busy) return;
    setClearing(true);
    setMessage("");
    setFailureStatus(null);
    const succeeded = await runAction(
      "/api/favorite/clear",
      "清空收藏成功",
      { kind: "clear" },
    );
    if (succeeded) setClearOpen(false);
    setClearing(false);
  }

  function retryFailedAction() {
    if (failedAction?.kind === "remove") {
      setFailureStatus(null);
      setFailedAction(null);
      router.refresh();
    } else if (failedAction?.kind === "clear") {
      setClearOpen(true);
    }
  }

  return (
    <div className="account-collection">
      <div className="account-collection__toolbar">
        <p>共 {data.total} 条收藏</p>
        {data.total > 0 ? (
          <button
            className="account-collection__clear"
            type="button"
            disabled={busy}
            onClick={() => {
              setMessage("");
              setFailureStatus(null);
              setFailedAction(null);
              setClearOpen(true);
            }}
          >
            清空收藏
          </button>
        ) : null}
      </div>

      {!clearOpen ? (
        <>
          <ToastRegion className="account-message" message={message} />
          {failureStatus ? (
            <InlineError
              status={failureStatus}
              disabled={busy}
              actionLabel={
                failedAction?.kind === "remove" ? "刷新收藏列表" : undefined
              }
              onAction={retryFailedAction}
            />
          ) : null}
        </>
      ) : null}

      {data.list.length > 0 ? (
        <div className="account-collection__list">
          {data.list.map((item) => (
            <div className="account-collection__item" key={item.favoriteId}>
              <NewsCard
                news={{
                  id: item.newsId,
                  title: item.title,
                  summary: item.summary,
                  coverImageUrl: item.coverImageUrl,
                  author: item.author,
                  sourceName: item.sourceName,
                  publishTime: item.publishTime,
                }}
              />
              <div className="account-collection__action">
                <time dateTime={item.favoriteTime}>
                  收藏于 {formatTime(item.favoriteTime)}
                </time>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeFavorite(item.newsId)}
                >
                  <Trash2 aria-hidden="true" size={16} />
                  {removingId === item.newsId ? "取消收藏中…" : "取消收藏"}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          className="account-collection__empty"
          title="还没有收藏新闻"
          description="浏览新闻后，可以把感兴趣的内容收藏到这里。"
        />
      )}

      <CollectionPagination
        basePath="/account/favorites"
        hasMore={data.hasMore}
        label="收藏分页"
        page={page}
      />

      <ConfirmDialog
        open={clearOpen}
        title="确认清空收藏"
        description="清空后无法恢复，确定删除全部收藏吗？"
        confirmLabel={clearFailed ? "重试清空收藏" : "确认清空收藏"}
        submittingLabel="清空中…"
        submitting={clearing}
        status={
          clearFailed ? userMessageForStatus(failureStatus).title : message
        }
        onCancel={() => setClearOpen(false)}
        onConfirm={clearFavorites}
      />
    </div>
  );
}

export function CollectionPagination({
  basePath,
  page,
  hasMore,
  label,
}: {
  basePath: string;
  page: number;
  hasMore: boolean;
  label: string;
}) {
  if (page <= 1 && !hasMore) return null;
  return (
    <nav className="account-collection__pagination" aria-label={label}>
      {page > 1 ? (
        <Link href={`${basePath}?page=${page - 1}`}>上一页</Link>
      ) : (
        <span />
      )}
      <span>第 {page} 页</span>
      {hasMore ? (
        <Link href={`${basePath}?page=${page + 1}`}>下一页</Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

export async function readEnvelope(
  response: Response,
): Promise<ApiEnvelope<unknown> | null> {
  try {
    const value: unknown = await response.json();
    if (typeof value !== "object" || value === null) return null;
    const result = value as Record<string, unknown>;
    if (typeof result.code !== "number" || typeof result.message !== "string") {
      return null;
    }
    return {
      code: result.code,
      message: result.message,
      data: result.data ?? null,
    };
  } catch {
    return null;
  }
}

export function failureMessage(status: number): string {
  return status === 503
    ? "服务暂时不可用，请稍后重试"
    : "操作失败，请稍后重试";
}

export function loginPath(
  section: "favorites" | "history",
  page: number,
): string {
  const path = `/account/${section}${page > 1 ? `?page=${page}` : ""}`;
  return `/login?returnTo=${encodeURIComponent(safeReturnTo(path))}`;
}

export function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Shanghai",
  }).format(date);
}
