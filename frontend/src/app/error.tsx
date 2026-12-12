"use client";

import { InlineError } from "@/components/ui/inline-error";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="route-error" aria-labelledby="route-error-heading">
      <p className="home-eyebrow">请求异常</p>
      <h1 id="route-error-heading">服务出现异常</h1>
      <p>页面内容暂时无法显示，可以重试本次请求。</p>
      <InlineError status={500} onAction={reset} />
    </section>
  );
}
