import Link from "next/link";
import type { NewsListItem } from "@/lib/api/contracts";
import { formatPublishTime } from "./news-card";
import { SafeNewsImage } from "./safe-news-image";

export function RelatedNews({ news }: { news: NewsListItem[] }) {
  if (news.length === 0) return null;

  return (
    <aside className="related-news" aria-labelledby="related-news-heading">
      <div className="related-news__intro">
        <p>继续阅读</p>
        <h2 id="related-news-heading">相关新闻</h2>
      </div>
      <div className="related-news__list">
        {news.map((item) => (
          <article className="related-news__item" key={item.id}>
            <Link
              className="related-news__link focus-link"
              href={`/news/${item.id}`}
              prefetch={false}
            >
              <SafeNewsImage
                alt=""
                className="related-news__image"
                height={180}
                src={item.coverImageUrl}
                width={300}
              />
              <div className="related-news__body">
                <h3>{item.title}</h3>
                <div className="news-meta">
                  <span>{item.sourceName}</span>
                  <time dateTime={item.publishTime}>
                    {formatPublishTime(item.publishTime)}
                  </time>
                </div>
              </div>
            </Link>
          </article>
        ))}
      </div>
    </aside>
  );
}
