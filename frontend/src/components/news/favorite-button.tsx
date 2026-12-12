"use client";

import { Bookmark } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { InlineError } from "@/components/ui/inline-error";
import { ToastRegion } from "@/components/ui/toast-region";
import { safeReturnTo } from "@/lib/auth/safe-return";

type FavoriteButtonProps = {
  newsId: number;
  initialFavorite: boolean;
  authenticated: boolean;
};

export function FavoriteButton({
  newsId,
  initialFavorite,
  authenticated,
}: FavoriteButtonProps) {
  const router = useRouter();
  const [favorite, setFavorite] = useState(initialFavorite);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [message, setMessage] = useState("");
  const [failureStatus, setFailureStatus] = useState<number | null>(null);
  const [recovery, setRecovery] = useState<"mutation" | "check" | null>(null);

  function routeToLogin() {
    const returnTo = encodeURIComponent(safeReturnTo(`/news/${newsId}`));
    router.push(`/login?returnTo=${returnTo}`);
  }

  async function reconcileFavorite() {
    try {
      const response = await fetch(`/api/favorite/check?newsId=${newsId}`, {
        method: "GET",
      });
      if (response.status === 401) {
        routeToLogin();
        return;
      }
      if (response.status === 500 || response.status === 503) {
        setFailureStatus(response.status);
        setRecovery("check");
        return;
      }
      if (!response.ok) return;

      const result: unknown = await response.json();
      if (isFavoriteCheckEnvelope(result)) {
        setFavorite(result.data.isFavorite);
        setFailureStatus(null);
        setRecovery(null);
      }
    } catch {
      setFailureStatus(503);
      setRecovery("check");
    }
  }

  async function retryFavoriteCheck() {
    if (submitting) return;
    setSubmitting(true);
    setMessage("");
    setFailureStatus(null);
    try {
      await reconcileFavorite();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClick() {
    if (!authenticated) {
      routeToLogin();
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    setMessage("");
    setFailureStatus(null);
    setRecovery(null);
    const removing = favorite;
    try {
      const response = await fetch(
        `/api/favorite/${removing ? "remove" : "add"}?newsId=${newsId}`,
        { method: removing ? "DELETE" : "POST" },
      );

      if (response.status === 401) {
        routeToLogin();
      } else if (response.status === 409) {
        await reconcileFavorite();
      } else if (response.ok) {
        setFeedback(true);
        setFavorite((current) => !current);
      } else if (response.status === 500 || response.status === 503) {
        setFailureStatus(response.status);
        setRecovery(removing ? "check" : "mutation");
      } else {
        setMessage("操作失败，请稍后重试");
      }
    } catch {
      setFailureStatus(503);
      setRecovery(removing ? "check" : "mutation");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="favorite-action">
      <button
        className="favorite-button"
        type="button"
        aria-pressed={favorite}
        data-feedback={feedback}
        onAnimationEnd={() => setFeedback(false)}
        disabled={submitting}
        onClick={handleClick}
      >
        <Bookmark aria-hidden="true" fill={favorite ? "currentColor" : "none"} size={17} />
        {submitting
          ? favorite
            ? "取消收藏中…"
            : "收藏中…"
          : favorite
            ? "已收藏"
            : "收藏"}
      </button>
      <ToastRegion message={message} />
      {failureStatus ? (
        <InlineError
          status={failureStatus}
          disabled={submitting}
          actionLabel={
            recovery === "check" ? "重新核对收藏状态" : undefined
          }
          onAction={recovery === "check" ? retryFavoriteCheck : handleClick}
        />
      ) : null}
    </div>
  );
}

function isFavoriteCheckEnvelope(
  value: unknown,
): value is { data: { isFavorite: boolean } } {
  if (typeof value !== "object" || value === null) return false;
  const data = (value as Record<string, unknown>).data;
  if (typeof data !== "object" || data === null) return false;
  return typeof (data as Record<string, unknown>).isFavorite === "boolean";
}
