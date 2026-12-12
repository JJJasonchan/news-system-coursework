from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from config import db_config
from crud import history as history_crud
from models.users import User
from schemas.common import ApiResponse
from schemas.history import HistoryListItemResponse, HistoryListResponse
from utils.auth import get_current_user
from utils.response import success_response

router = APIRouter(prefix="/api/history", tags=["history"])


# 添加浏览记录
@router.post("/add", response_model=ApiResponse[None])
async def add_history(
    news_id: int = Query(..., alias="newsId"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    await history_crud.add_history(
        db=db,
        news_id=news_id,
        user_id=user.id,
    )
    return success_response(message="添加成功")


# 获取浏览记录
@router.get("/list", response_model=ApiResponse[HistoryListResponse])
async def get_history_list(
    user: User = Depends(get_current_user),
    page: int = Query(1, ge=1, alias="page"),
    page_size: int = Query(10, ge=1, le=100, alias="pageSize"),
    db: AsyncSession = Depends(db_config.get_db),
):
    # 从 CRUD 获取联表查询结果和符合条件的记录总数。
    history_list, total_count = await history_crud.get_history_list(
        db=db,
        user_id=user.id,
        page=page,
        page_size=page_size,
    )

    # 每行包含 News 对象及对应的历史记录字段，逐项转换为响应模型。
    items = [
        HistoryListItemResponse(
            history_id=history_id,
            news_id=news.id,
            title=news.title,
            summary=news.summary,
            cover_image_url=news.cover_image_url,
            author=news.author,
            source_name=news.source_name,
            publish_time=news.publish_time,
            view_count=view_count,
            is_liked=is_liked,
            first_view_at=first_view_at,
            last_view_at=last_view_at,
            liked_at=liked_at,
        )
        for (
            news,
            history_id,
            view_count,
            is_liked,
            first_view_at,
            last_view_at,
            liked_at,
        ) in history_list
    ]

    offset = (page - 1) * page_size
    data = HistoryListResponse(
        items=items,
        total=total_count,
        has_more=offset + len(items) < total_count,
    )

    return success_response(
        message="获取浏览记录成功",
        data=data,
    )


# 删除单条历史记录
@router.delete(
    "/delete/{history_id}",
    response_model=ApiResponse[None],
)
async def delete_history(
    history_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    await history_crud.delete_history(
        history_id=history_id,
        user=user,
        db=db,
    )
    return success_response(message="删除历史记录成功", data=None)


# 清空所有历史记录
@router.delete("/clear", response_model=ApiResponse[None])
async def clear_history(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    await history_crud.clear_all_history(
        user=user,
        db=db,
    )
    return success_response(message="清空历史记录成功", data=None)
