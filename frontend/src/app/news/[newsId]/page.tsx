import { Bookmark, ExternalLink, Eye } from "lucide-react";
import { notFound } from "next/navigation";
import { SessionInvalidator } from "@/components/auth/session-invalidator";
import { ArticleContent } from "@/components/news/article-content";
import { FavoriteButton } from "@/components/news/favorite-button";
import { formatPublishTime } from "@/components/news/news-card";
import { HistoryRecorder } from "@/components/news/history-recorder";
import { RelatedNews } from "@/components/news/related-news";
import { SafeNewsImage } from "@/components/news/safe-news-image";
import { PageRequestError } from "@/components/ui/page-request-error";
import { ApiError } from "@/lib/api/errors";
import { pageRequestErrorStatus } from "@/lib/api/errors";
import { getNewsDetail } from "@/lib/api/news";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { getSessionToken } from "@/lib/auth/session";
import { safeHttpUrl } from "@/lib/content/safe-url";
import { sanitizeNewsHtml } from "@/lib/content/sanitize-news-html";

function parseNewsId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;

  const newsId = Number(value);
  return Number.isSafeInteger(newsId) ? newsId : null;
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ newsId: string }>;
}) {
  const newsId = parseNewsId((await params).newsId);
  if (newsId === null) notFound();

  let response;
  try {
    response = await getNewsDetail(newsId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    const status = pageRequestErrorStatus(error);
    if (status) return <PageRequestError status={status} />;
    throw error;
  }

  const { detail, relatedNews } = response;
  const sourceUrl = safeHttpUrl(detail.sourceUrl);
  const content = sanitizeNewsHtml(detail.content);
  let authenticated = Boolean(await getSessionToken());
  let initialFavorite = false;
  let invalidateSession = false;
  if (authenticated) {
    try {
      initialFavorite = (
        await protectedFetch<{ isFavorite: boolean }>(
          `/api/favorite/check?newsId=${newsId}`,
          { method: "GET" },
        )
      ).isFavorite;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
      authenticated = false;
      invalidateSession = true;
    }
  }

  return (
    <div className="news-detail-page">
      {invalidateSession ? (
        <SessionInvalidator returnTo={`/news/${newsId}`} />
      ) : null}
      <article className="news-article">
        <header className="news-article__header">
          <p className="home-eyebrow">新闻详情</p>
          <h1>{detail.title}</h1>
          <p className="news-article__summary">{detail.summary}</p>
          <div className="news-meta news-meta--article">
            <span>{detail.sourceName}</span>
            <span>{detail.author}</span>
            <time dateTime={detail.publishTime}>
              {formatPublishTime(detail.publishTime)}
            </time>
            <span className="news-meta__metric">
              <Eye aria-hidden="true" size={15} />
              {detail.viewCount}
            </span>
            <span className="news-meta__metric">
              <Bookmark aria-hidden="true" size={14} />
              {detail.favoriteCount}
            </span>
          </div>
          <div className="news-article__actions">
            <FavoriteButton
              authenticated={authenticated}
              initialFavorite={initialFavorite}
              newsId={newsId}
            />
          </div>
        </header>

        <SafeNewsImage
          alt={detail.title}
          className="news-article__cover"
          fetchPriority="high"
          height={900}
          loading="eager"
          src={detail.coverImageUrl}
          width={1600}
        />

        <ArticleContent html={content} />

        {sourceUrl ? (
          <footer className="news-article__source">
            <a
              className="focus-link"
              href={sourceUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              查看原文
              <ExternalLink aria-hidden="true" size={15} />
            </a>
          </footer>
        ) : null}
      </article>

      <RelatedNews news={relatedNews} />
      <HistoryRecorder authenticated={authenticated} newsId={newsId} />
    </div>
  );
}
