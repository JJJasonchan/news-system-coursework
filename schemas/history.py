from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


# 历史记录的响应类(单条历史相应)
class HistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    news_id: int = Field(serialization_alias="newsId")
    user_id: int = Field(serialization_alias="userId")
    view_count: int = Field(serialization_alias="viewCount")
    is_liked: int = Field(serialization_alias="isLiked")
    first_view_at: datetime = Field(
        serialization_alias="firstViewAt",
    )
    last_view_at: datetime = Field(
        serialization_alias="lastViewAt",
    )
    liked_at: datetime | None = Field(
        serialization_alias="likedAt",
    )


# 历史记录列表的响应类(历史记录列表的单条 item)
class HistoryListItemResponse(BaseModel):
    history_id: int = Field(serialization_alias="historyId")
    news_id: int = Field(serialization_alias="newsId")
    title: str
    summary: str
    cover_image_url: str | None = Field(
        serialization_alias="coverImageUrl",
    )
    author: str
    source_name: str = Field(
        serialization_alias="sourceName",
    )
    publish_time: datetime = Field(
        serialization_alias="publishTime",
    )
    view_count: int = Field(
        serialization_alias="viewCount",
    )
    is_liked: int = Field(
        serialization_alias="isLiked",
    )
    first_view_at: datetime = Field(
        serialization_alias="firstViewAt",
    )
    last_view_at: datetime = Field(
        serialization_alias="lastViewAt",
    )
    liked_at: datetime | None = Field(
        serialization_alias="likedAt",
    )


# 历史记录列表的响应类(历史记录分页响应)
class HistoryListResponse(BaseModel):
    items: list[HistoryListItemResponse] = Field(
        serialization_alias="list",
    )
    total: int
    has_more: bool = Field(
        serialization_alias="hasMore",
    )
