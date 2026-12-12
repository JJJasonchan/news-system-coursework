from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from config import db_config
from crud import favorite as favorite_crud
from models.users import User
from schemas.common import ApiResponse
from schemas.favorite import (
    FavoriteCheckResponse,
    FavoriteListItemResponse,
    FavoriteListResponse,
    FavoriteResponse,
)
from utils.auth import get_current_user
from utils.response import success_response

router = APIRouter(prefix="/api/favorite", tags=["favorite"])


# 检查收藏状态
@router.get("/check", response_model=ApiResponse[FavoriteCheckResponse])
async def check_favorite(
    news_id: int = Query(..., alias="newsId"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    # 检查用户是否收藏了该新闻
    favorite = await favorite_crud.check_favorite(
        news_id=news_id, user_id=user.id, db=db
    )
    return success_response(
        message="检查收藏状态成功", data=FavoriteCheckResponse(is_favorited=favorite)
    )


# 添加收藏
@router.post("/add", response_model=ApiResponse[FavoriteResponse])
async def add_favorite(
    news_id: int = Query(..., alias="newsId"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    # 检查用户是否收藏了该新闻
    news_favorite = await favorite_crud.add_favorite(
        news_id=news_id, user_id=user.id, db=db
    )
    data = FavoriteResponse.model_validate(news_favorite)
    return success_response(message="添加收藏成功", data=data)


# 取消收藏
@router.delete("/remove", response_model=ApiResponse[None])
async def remove_favorite(
    news_id: int = Query(..., alias="newsId"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    # 检查用户是否收藏了该新闻
    await favorite_crud.remove_favorite(news_id=news_id, user_id=user.id, db=db)
    return success_response(message="取消收藏成功", data=None)


# 获取收藏列表
@router.get("/list", response_model=ApiResponse[FavoriteListResponse])
async def get_favorite_list(
    page: int = Query(1, ge=1, alias="page"),
    page_size: int = Query(10, ge=1, le=100, alias="pageSize"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    favorite_list, total_count = await favorite_crud.get_favorite_list(
        db=db, user_id=user.id, page=page, page_size=page_size
    )
    items = [
        FavoriteListItemResponse(
            favorite_id=favorite_id,
            news_id=news.id,
            title=news.title,
            summary=news.summary,
            cover_image_url=news.cover_image_url,
            author=news.author,
            source_name=news.source_name,
            publish_time=news.publish_time,
            favorite_time=favorite_time,
        )
        for news, favorite_time, favorite_id in favorite_list
    ]
    data = FavoriteListResponse(
        items=items,
        total=total_count,
        has_more=(page - 1) * page_size + len(items) < total_count,
    )

    # 获取用户收藏列表
    return success_response(message="获取收藏列表成功", data=data)


# 清空收藏
@router.delete("/clear", response_model=ApiResponse[None])
async def clear_favorite(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    # 删除用户所有收藏记录
    await favorite_crud.clear_favorite(db=db, user_id=user.id)

    return success_response(message="清空收藏成功", data=None)
