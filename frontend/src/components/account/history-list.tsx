"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NewsCard } from "@/components/news/news-card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineError } from "@/components/ui/inline-error";
import { ToastRegion } from "@/components/ui/toast-region";
import type { HistoryList } from "@/lib/api/contracts";
import { userMessageForStatus } from "@/lib/api/user-message";
import {
  CollectionPagination,
  failureMessage,
  formatTime,
  loginPath,
  readEnvelope,
} from "./favorite-list";

export function HistoryListView({
  data,
  page,
}: {
  data: HistoryList;
  page: number;
}) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState("");
  const [failureStatus, setFailureStatus] = useState<number | null>(null);
  const [failedAction, setFailedAction] = useState<
    { kind: "delete"; historyId: number } | { kind: "clear" } | null
  >(null);
  const busy = deletingId !== null || clearing;
  const clearFailed = failureStatus !== null && failedAction?.kind === "clear";

  async function runAction(
    path: string,
    successFallback: string,
    action: { kind: "delete"; historyId: number } | { kind: "clear" },
  ): Promise<boolean> {
    try {
      const response = await fetch(path, { method: "DELETE" });
      const result = await readEnvelope(response);
      if (response.status === 401) {
        router.replace(loginPath("history", page));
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

  async function deleteHistory(historyId: number) {
    if (busy) return;
    setDeletingId(historyId);
    setMessage("");
    setFailureStatus(null);
    await runAction(`/api/history/delete/${historyId}`, "删除历史记录成功", {
      kind: "delete",
      historyId,
    });
    setDeletingId(null);
  }

  async function clearHistory() {
    if (busy) return;
    setClearing(true);
    setMessage("");
    setFailureStatus(null);
    const succeeded = await runAction(
      "/api/history/clear",
      "清空历史记录成功",
      { kind: "clear" },
    );
    if (succeeded) setClearOpen(false);
    setClearing(false);
  }

  function retryFailedAction() {
    if (failedAction?.kind === "delete") {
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
        <p>共 {data.total} 条记录</p>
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
            清空历史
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
                failedAction?.kind === "delete" ? "刷新历史列表" : undefined
              }
              onAction={retryFailedAction}
            />
          ) : null}
        </>
      ) : null}

      {data.list.length > 0 ? (
        <div className="account-collection__list">
          {data.list.map((item) => (
            <div className="account-collection__item" key={item.historyId}>
              <NewsCard
                news={{
                  id: item.newsId,
                  title: item.title,
                  summary: item.summary,
                  coverImageUrl: item.coverImageUrl,
                  author: item.author,
                  sourceName: item.sourceName,
                  publishTime: item.publishTime,
                  viewCount: item.viewCount,
                }}
              />
              <div className="account-collection__action">
                <time dateTime={item.lastViewAt}>
                  最近浏览 {formatTime(item.lastViewAt)}
                </time>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => deleteHistory(item.historyId)}
                >
                  <Trash2 aria-hidden="true" size={16} />
                  {deletingId === item.historyId ? "删除中…" : "删除记录"}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          className="account-collection__empty"
          title="还没有浏览记录"
          description="阅读过的新闻会出现在这里，方便稍后继续浏览。"
        />
      )}

      <CollectionPagination
        basePath="/account/history"
        hasMore={data.hasMore}
        label="历史分页"
        page={page}
      />

      <ConfirmDialog
        open={clearOpen}
        title="确认清空历史"
        description="清空后无法恢复，确定删除全部浏览记录吗？"
        confirmLabel={clearFailed ? "重试清空历史" : "确认清空历史"}
        submittingLabel="清空中…"
        submitting={clearing}
        status={
          clearFailed ? userMessageForStatus(failureStatus).title : message
        }
        onCancel={() => setClearOpen(false)}
        onConfirm={clearHistory}
      />
    </div>
  );
}
