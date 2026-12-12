import type { NewsListItem } from "@/lib/api/contracts";
import { NewsCard } from "./news-card";

export function NewsList({ news }: { news: NewsListItem[] }) {
  if (news.length === 0) return null;

  return (
    <div className="news-list">
      {news.map((item) => (
        <NewsCard key={item.id} news={item} />
      ))}
    </div>
  );
}
