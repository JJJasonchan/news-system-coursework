import { redirect } from "next/navigation";
import { HistoryListView } from "@/components/account/history-list";
import { PageRequestError } from "@/components/ui/page-request-error";
import type { HistoryList } from "@/lib/api/contracts";
import { ApiError, pageRequestErrorStatus } from "@/lib/api/errors";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { requireSession } from "@/lib/auth/session";
import { sessionInvalidationPath } from "@/lib/auth/safe-return";
import { parsePositivePage } from "@/lib/validation/news-query";

const PAGE_SIZE = 10;

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const query = await searchParams;
  const page = parsePositivePage(query.page);
  const returnPath = `/account/history${page > 1 ? `?page=${page}` : ""}`;
  await requireSession(returnPath);

  let data: HistoryList;
  try {
    data = await protectedFetch<HistoryList>(
      `/api/history/list?page=${page}&pageSize=${PAGE_SIZE}`,
      { method: "GET" },
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect(sessionInvalidationPath(returnPath));
    }
    const status = pageRequestErrorStatus(error);
    if (status) return <PageRequestError status={status} />;
    throw error;
  }

  return (
    <section className="account-panel" aria-labelledby="history-heading">
      <header className="account-panel__header">
        <p>阅读轨迹</p>
        <h1 id="history-heading">浏览历史</h1>
        <span>查看最近阅读过的新闻，并管理保留的浏览记录。</span>
      </header>
      <HistoryListView data={data} page={page} />
    </section>
  );
}
