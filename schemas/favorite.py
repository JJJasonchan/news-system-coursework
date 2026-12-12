from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class FavoriteCheckResponse(BaseModel):
    is_favorited: bool = Field(
        serialization_alias="isFavorite",
    )


class FavoriteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    news_id: int = Field(serialization_alias="newsId")
    user_id: int = Field(serialization_alias="userId")
    created_at: datetime = Field(serialization_alias="createdAt")


# 收藏列表的相应类
class FavoriteListItemResponse(BaseModel):
    favorite_id: int = Field(
        serialization_alias="favoriteId",
    )
    news_id: int = Field(
        serialization_alias="newsId",
    )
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
    favorite_time: datetime = Field(
        serialization_alias="favoriteTime",
    )


# 收藏列表的响应类+更多项
class FavoriteListResponse(BaseModel):
    items: list[FavoriteListItemResponse] = Field(
        serialization_alias="list",
    )
    total: int
    has_more: bool = Field(
        serialization_alias="hasMore",
    )
