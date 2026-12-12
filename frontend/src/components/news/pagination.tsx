import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";

export function Pagination({
  categoryId,
  page,
  pageSize,
  total,
  hasMore,
}: {
  categoryId: number;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasPrevious = page > 1;
  const hasNext = hasMore && page < totalPages;

  if (!hasPrevious && !hasNext) return null;

  return (
    <nav className="pagination" aria-label="新闻分页">
      {hasPrevious ? (
        <Link
          className="pagination__link focus-link"
          href={`/?categoryId=${categoryId}&page=${page - 1}`}
          rel="prev"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          上一页
        </Link>
      ) : (
        <span />
      )}
      <span className="pagination__status">
        第 {page} / {totalPages} 页 · 共 {total} 条
      </span>
      {hasNext ? (
        <Link
          className="pagination__link focus-link"
          href={`/?categoryId=${categoryId}&page=${page + 1}`}
          rel="next"
        >
          下一页
          <ArrowRight aria-hidden="true" size={17} />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
