"use client";

import { useRouter } from "next/navigation";
import { InlineError } from "@/components/ui/inline-error";
import { userMessageForStatus } from "@/lib/api/user-message";

export function PageRequestError({ status }: { status: 500 | 503 }) {
  const router = useRouter();
  const message = userMessageForStatus(status);

  return (
    <section className="route-error" aria-labelledby="page-request-error-heading">
      <p className="home-eyebrow">请求异常</p>
      <h1 id="page-request-error-heading">{message.title}</h1>
      <p>页面内容暂时无法显示，可以重试本次请求。</p>
      <InlineError status={status} onAction={() => router.refresh()} />
    </section>
  );
}
