"use client";

import { useState } from "react";
import { safeHttpUrl } from "@/lib/content/safe-url";

type SafeNewsImageProps = {
  src: string | null | undefined;
  alt: string;
  width: number;
  height: number;
  className?: string;
  fallbackLabel?: string;
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
};

export function SafeNewsImage({
  src,
  alt,
  width,
  height,
  className = "",
  fallbackLabel = "",
  loading = "lazy",
  fetchPriority = "auto",
}: SafeNewsImageProps) {
  const safeSrc = safeHttpUrl(src);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const canRenderImage = safeSrc !== null && failedSource !== safeSrc;

  return (
    <span
      className={`safe-news-image ${className}`.trim()}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {canRenderImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- Remote hosts are backend data; protocol validation and runtime fallback are required.
        <img
          alt={alt}
          decoding="async"
          fetchPriority={fetchPriority}
          height={height}
          loading={loading}
          onError={() => setFailedSource(safeSrc)}
          src={safeSrc}
          width={width}
        />
      ) : (
        <span className="safe-news-image__fallback" aria-hidden="true">
          <span>{fallbackLabel}</span>
        </span>
      )}
    </span>
  );
}
