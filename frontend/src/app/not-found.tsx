import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <EmptyState
      className="news-empty"
      eyebrow="404"
      headingLevel={1}
      title="没有找到这条新闻"
      description="内容可能已下线，或链接地址有误。"
    >
      <Link className="not-found-link focus-link" href="/">
        返回新闻首页
      </Link>
    </EmptyState>
  );
}
