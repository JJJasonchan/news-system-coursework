import { redirect } from "next/navigation";
import { FavoriteListView } from "@/components/account/favorite-list";
import { PageRequestError } from "@/components/ui/page-request-error";
import type { FavoriteList } from "@/lib/api/contracts";
import { ApiError, pageRequestErrorStatus } from "@/lib/api/errors";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { requireSession } from "@/lib/auth/session";
import { sessionInvalidationPath } from "@/lib/auth/safe-return";
import { parsePositivePage } from "@/lib/validation/news-query";

const PAGE_SIZE = 10;

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const query = await searchParams;
  const page = parsePositivePage(query.page);
  const returnPath = `/account/favorites${page > 1 ? `?page=${page}` : ""}`;
  await requireSession(returnPath);

  let data: FavoriteList;
  try {
    data = await protectedFetch<FavoriteList>(
      `/api/favorite/list?page=${page}&pageSize=${PAGE_SIZE}`,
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
    <section className="account-panel" aria-labelledby="favorites-heading">
      <header className="account-panel__header">
        <p>内容收藏</p>
        <h1 id="favorites-heading">我的收藏</h1>
        <span>管理已收藏的新闻，或继续阅读感兴趣的内容。</span>
      </header>
      <FavoriteListView data={data} page={page} />
    </section>
  );
}
