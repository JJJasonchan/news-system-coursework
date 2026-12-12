import Link from "next/link";
import type { NewsListItem } from "@/lib/api/contracts";
import { SafeNewsImage } from "./safe-news-image";

export type NewsCardData = Pick<
  NewsListItem,
  | "id"
  | "title"
  | "summary"
  | "coverImageUrl"
  | "author"
  | "sourceName"
  | "publishTime"
> &
  Partial<Pick<NewsListItem, "isTop" | "viewCount" | "favoriteCount">>;

export function formatPublishTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Shanghai",
  }).format(date);
}

export function NewsCard({ news }: { news: NewsCardData }) {
  return (
    <article className="news-card image-card">
      <Link
        className="news-card__link focus-link"
        href={`/news/${news.id}`}
        prefetch={false}
      >
        <SafeNewsImage
          alt=""
          className="news-card__cover"
          fallbackLabel=""
          height={360}
          src={news.coverImageUrl}
          width={460}
        />

        <span className="image-card__blur" aria-hidden="true" />
        <span className="image-card__shade" aria-hidden="true" />
        <div className="news-card__body">
          <div className="news-card__heading-row">
            {news.isTop === 1 ? <span className="news-badge">置顶</span> : null}
            <h2 className="news-card__title">{news.title}</h2>
          </div>
          <div className="news-meta">
            <span>{news.sourceName}</span>
            <time dateTime={news.publishTime}>{formatPublishTime(news.publishTime)}</time>
          </div>
        </div>
      </Link>
    </article>
  );
}
