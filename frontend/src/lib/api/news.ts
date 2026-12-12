import type { Category, NewsDetail, NewsList } from "./contracts";
import { fetchApi } from "./fetch-api";

export const getCategories = () =>
  fetchApi<Category[]>("/api/news/categories", {
    next: { revalidate: 300 },
  });

export const getNewsList = ({
  categoryId,
  page,
  pageSize,
}: {
  categoryId: number;
  page: number;
  pageSize: number;
}) =>
  fetchApi<NewsList>(
    `/api/news/list?categoryId=${categoryId}&page=${page}&pageSize=${pageSize}`,
    { next: { revalidate: 30 } },
  );

export const getNewsDetail = (newsId: number) =>
  fetchApi<NewsDetail>(`/api/news/detail?newsId=${newsId}`, {
    cache: "no-store",
  });
