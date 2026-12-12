from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from config import db_config
from crud import news
from schemas.common import ApiResponse
from schemas.news import (
    CategoryResponse,
    NewsDetailResponse,
    NewsListResponse,
)
from utils.response import success_response

# 创建APIRouter示例
router = APIRouter(prefix="/api/news", tags=["news"])


# 获取新闻分类
@router.get(
    "/categories",
    response_model=ApiResponse[list[CategoryResponse]],
)
async def get_news_categories(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=100),
    db: AsyncSession = Depends(db_config.get_db),
):
    categories = await news.get_categories(db=db, skip=skip, limit=limit)
    return success_response(
        message="获取新闻分类成功",
        data=categories,
    )


# 获取新闻列表
@router.get("/list", response_model=ApiResponse[NewsListResponse])
async def get_news_list(
    category_id: int = Query(..., ge=1, alias="categoryId"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100, alias="pageSize"),
    db: AsyncSession = Depends(db_config.get_db),
):

    # crud操作获取这个分类 id下的新闻列表
    news_list, total_count, hasMore = await news.get_news_list(
        db=db, category_id=category_id, page=page, page_size=page_size
    )

    return success_response(
        message="获取新闻列表成功",
        data={
            "list": news_list,
            "total": total_count,
            "hasMore": hasMore,
        },
    )


# 新闻详情
@router.get("/detail", response_model=ApiResponse[NewsDetailResponse])
async def get_news_detail(
    news_id: int = Query(..., ge=1, alias="newsId"),
    db: AsyncSession = Depends(db_config.get_db),
):

    # crud 获取详情函数
    news_detail = await news.get_news_detail(db=db, news_id=news_id)
    # 如果新闻详情不存在，返回404
    if not news_detail:
        raise HTTPException(status_code=404, detail="新闻详情不存在")

    # 增加浏览量
    views_updated = await news.increment_news_views(db=db, news_id=news_id)
    if not views_updated:
        raise HTTPException(status_code=500, detail="增加浏览量失败")
    await db.refresh(news_detail)  # 刷新对象以获取最新的浏览量

    # 获取相关新闻列表
    related_news = await news.get_related_news(
        db=db, category_id=news_detail.category_id, news_id=news_id
    )

    return success_response(
        message="获取新闻详情成功",
        data={
            "detail": news_detail,
            "relatedNews": related_news,
        },
    )
