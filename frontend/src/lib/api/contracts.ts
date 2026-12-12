import type { components } from "./schema";

export type ApiEnvelope<T> = { code: number; message: string; data: T | null };
export type Category = components["schemas"]["CategoryResponse"];
export type NewsListItem = components["schemas"]["NewsListItemResponse"];
export type NewsList = components["schemas"]["NewsListResponse"];
export type NewsDetail = components["schemas"]["NewsDetailResponse"];
export type UserInfo = components["schemas"]["UserInfoTResponse"];
export type UserAuthData = components["schemas"]["UserAuthData"];
export type Favorite = components["schemas"]["FavoriteResponse"];
export type FavoriteList = components["schemas"]["FavoriteListResponse"];
export type HistoryList = components["schemas"]["HistoryListResponse"];
export type ValidationIssue = {
  location: Array<string | number>;
  message: string;
  type: string;
};
export type ApiPath = `/api/${string}`;
export type NextFetchOptions = { revalidate?: number | false; tags?: string[] };
