from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    name: str
    sort_order: int = Field(alias="sortOrder")


class NewsListItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    category_id: int = Field(alias="categoryId")
    title: str
    summary: str
    cover_image_url: str | None = Field(alias="coverImageUrl")
    author: str
    source_name: str = Field(alias="sourceName")
    publish_time: datetime = Field(alias="publishTime")
    is_top: int = Field(alias="isTop")
    view_count: int = Field(alias="viewCount")
    like_count: int = Field(alias="likeCount")
    favorite_count: int = Field(alias="favoriteCount")


class NewsDetailItemResponse(NewsListItemResponse):
    content: str
    source_url: str | None = Field(alias="sourceUrl")


class NewsListResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    items: list[NewsListItemResponse] = Field(alias="list")
    total: int
    has_more: bool = Field(alias="hasMore")


class NewsListCachePayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    items: list[NewsListItemResponse]
    total: int
    has_more: bool = Field(alias="hasMore")


class NewsDetailResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    detail: NewsDetailItemResponse
    related_news: list[NewsListItemResponse] = Field(alias="relatedNews")
