"use client";

import { useEffect, useRef } from "react";

type HistoryRecorderProps = {
  newsId: number;
  authenticated: boolean;
};

export function HistoryRecorder({
  newsId,
  authenticated,
}: HistoryRecorderProps) {
  const sent = useRef(false);

  useEffect(() => {
    if (!authenticated || sent.current) return;
    sent.current = true;
    void fetch(`/api/history/add?newsId=${newsId}`, { method: "POST" })
      .then((response) => {
        if (!response.ok) {
          console.warn("history add failed", { status: response.status });
        }
      })
      .catch(() => {
        console.warn("history add failed", { status: 0 });
      });
  }, [authenticated, newsId]);

  return null;
}
