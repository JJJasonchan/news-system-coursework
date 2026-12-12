import { redirect } from "next/navigation";
import { HomeSidebar } from "@/components/layout/home-sidebar";
import { FeedEntrance } from "@/components/motion/feed-entrance";
import { CategoryNav } from "@/components/news/category-nav";
import { FeaturedNewsCard } from "@/components/news/featured-news-card";
import { NewsList } from "@/components/news/news-list";
import { Pagination } from "@/components/news/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { PageRequestError } from "@/components/ui/page-request-error";
import { pageRequestErrorStatus } from "@/lib/api/errors";
import { getCategories, getNewsList } from "@/lib/api/news";
import { parsePositivePage, selectCategory } from "@/lib/validation/news-query";

const PAGE_SIZE = 10;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ categoryId?: string; page?: string }>;
}) {
  let categories;
  try {
    categories = await getCategories();
  } catch (error) {
    const status = pageRequestErrorStatus(error);
    if (status) return <PageRequestError status={status} />;
    throw error;
  }
  const query = await searchParams;
  const category = selectCategory(categories, query.categoryId);

  if (!category) {
    return (
      <EmptyState
        className="news-empty"
        eyebrow="实时资讯"
        headingLevel={1}
        title="暂无可用新闻分类"
        description="分类恢复后，新闻内容会显示在这里。"
      />
    );
  }

  if (query.categoryId !== String(category.id)) {
    redirect(`/?categoryId=${category.id}&page=1`);
  }

  const page = parsePositivePage(query.page);
  let news;
  try {
    news = await getNewsList({
      categoryId: category.id,
      page,
      pageSize: PAGE_SIZE,
    });
  } catch (error) {
    const status = pageRequestErrorStatus(error);
    if (status) return <PageRequestError status={status} />;
    throw error;
  }
  const featured = page === 1 ? news.list[0] : undefined;
  const remaining = featured ? news.list.slice(1) : news.list;

  return (
    <div className="home-layout">
      <HomeSidebar categories={categories} currentCategoryId={category.id} />
      <div className="home-page">
      <header className="home-intro">
        <div>
          <p className="home-eyebrow">实时资讯</p>
          <h1>{category.name}</h1>
        </div>
        <p>看见当下，发现更多。</p>
      </header>

      <div className="home-mobile-categories"><CategoryNav categories={categories} currentCategoryId={category.id} /></div>

      {news.list.length > 0 ? (
        <FeedEntrance feedKey={`${category.id}:${page}`}><section className="news-feed" aria-label={`${category.name}新闻`}>
          {featured ? <FeaturedNewsCard news={featured} /> : null}
          {remaining.length ? <h2 className="feed-heading">最新资讯</h2> : null}
          <NewsList news={remaining} />
          <Pagination
            categoryId={category.id}
            hasMore={news.hasMore}
            page={page}
            pageSize={PAGE_SIZE}
            total={news.total}
          />
        </section></FeedEntrance>
      ) : (
        <>
          <EmptyState
            className="news-empty"
            compact
            title="本页暂无新闻"
            description="可以切换分类，或返回上一页继续浏览。"
          />
          <Pagination
            categoryId={category.id}
            hasMore={news.hasMore}
            page={page}
            pageSize={PAGE_SIZE}
            total={news.total}
          />
        </>
      )}
      </div>
    </div>
  );
}
