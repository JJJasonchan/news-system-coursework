import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { NewsListItem } from "@/lib/api/contracts";
import { formatPublishTime } from "./news-card";
import { SafeNewsImage } from "./safe-news-image";

export function FeaturedNewsCard({ news }: { news: NewsListItem }) {
  return (
    <article className="featured-news-card image-card">
      <Link className="featured-news-card__link focus-link" href={`/news/${news.id}`} prefetch={false}>
        <SafeNewsImage alt="" className="featured-news-card__media" fallbackLabel="" fetchPriority="high" height={900} loading="eager" src={news.coverImageUrl} width={1440} />
        <span className="image-card__blur" aria-hidden="true" />
        <span className="image-card__shade" aria-hidden="true" />
        <div className="featured-news-card__body">
          <div className="featured-news-card__eyebrow"><span className="news-badge">本栏推荐</span>{news.isTop === 1 ? <span>置顶</span> : null}</div>
          <h2 className="featured-news-card__title">{news.title}</h2>
          <p className="featured-news-card__summary">{news.summary}</p>
          <div className="featured-news-card__footer">
            <div className="news-meta"><span>{news.sourceName}</span><time dateTime={news.publishTime}>{formatPublishTime(news.publishTime)}</time></div>
            <span className="featured-news-card__arrow">阅读全文 <ArrowRight aria-hidden="true" size={18} /></span>
          </div>
        </div>
      </Link>
    </article>
  );
}
