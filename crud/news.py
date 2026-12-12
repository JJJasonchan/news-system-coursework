import logging

from pydantic import TypeAdapter, ValidationError
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from config import cache_config
from models.news import Category, News
from schemas.news import (
    CategoryResponse,
    NewsListCachePayload,
    NewsListItemResponse,
)
from utils.cache import build_cache_key, delete_cache, get_json, jitter_ttl, set_json

logger = logging.getLogger(__name__)

category_list_adapter = TypeAdapter(list[CategoryResponse])
news_list_adapter = TypeAdapter(list[NewsListItemResponse])


# 获取新闻分类
async def get_categories(db: AsyncSession, skip: int = 0, limit: int = 100):
    key = build_cache_key("category", "list", "skip", skip, "limit", limit)
    cached = await get_json(key)
    if cached is not None:
        try:
            items = category_list_adapter.validate_python(cached)
            return [
                item.model_dump(mode="json", by_alias=True)
                for item in items
            ]
        except ValidationError:
            logger.warning("分类列表缓存结构无效: %s", key)
            await delete_cache(key)

    result = await db.execute(
        select(Category)
        .where(Category.status == 1)
        .order_by(Category.sort_order.asc(), Category.id.asc())
        .offset(skip)
        .limit(limit)
    )
    categories = result.scalars().all()
    items = [
        CategoryResponse.model_validate(category).model_dump(
            mode="json",
            by_alias=True,
        )
        for category in categories
    ]
    ttl = (
        cache_config.CACHE_TTL_EMPTY
        if not items
        else jitter_ttl(
            cache_config.CACHE_TTL_CATEGORIES,
            max(1, int(cache_config.CACHE_TTL_CATEGORIES * 0.9)),
        )
    )
    await set_json(key, items, ttl)
    return items


# 获取新闻列表
async def get_news_list(
    db: AsyncSession, category_id: int, page: int = 1, page_size: int = 10
):
    key = build_cache_key(
        "news",
        "list",
        "category",
        category_id,
        "page",
        page,
        "size",
        page_size,
    )
    cached = await get_json(key)
    if cached is not None:
        try:
            payload = NewsListCachePayload.model_validate(cached)
            items = [
                item.model_dump(mode="json", by_alias=True)
                for item in payload.items
            ]
            return items, payload.total, payload.has_more
        except ValidationError:
            logger.warning("新闻列表缓存结构无效: %s", key)
            await delete_cache(key)

    offset = (page - 1) * page_size
    result = await db.execute(
        select(News)
        .where(
            News.category_id == category_id,
            News.status == 1,
        )
        .order_by(
            News.is_top.desc(),
            News.publish_time.desc(),
            News.id.desc(),
        )
        .offset(offset)
        .limit(page_size)
    )
    news_rows = result.scalars().all()
    total = await get_news_count(db=db, category_id=category_id)
    has_more = offset + page_size < total
    items = [
        NewsListItemResponse.model_validate(row).model_dump(
            mode="json",
            by_alias=True,
        )
        for row in news_rows
    ]
    payload = {
        "items": items,
        "total": total,
        "hasMore": has_more,
    }
    ttl = (
        cache_config.CACHE_TTL_EMPTY
        if not items
        else jitter_ttl(
            cache_config.CACHE_TTL_NEWS_LIST,
            max(1, int(cache_config.CACHE_TTL_NEWS_LIST * 0.9)),
        )
    )
    await set_json(key, payload, ttl)
    return items, total, has_more


# 获取新闻总数
async def get_news_count(db: AsyncSession, category_id: int):
    total_result = await db.execute(
        select(func.count(News.id)).where(
            News.category_id == category_id,
            News.status == 1,
        )
    )
    total_count = total_result.scalar_one()  # scalar_one() 方法用于获取查询结果的单个标量值，如果查询结果为空或有多个结果，它将引发异常。
    return total_count


# 获取新闻详情
async def get_news_detail(db: AsyncSession, news_id: int):
    result = await db.execute(
        select(News).where(
            News.id == news_id,
            News.status == 1,
        )
    )
    news_detail = result.scalar_one_or_none()  # scalar_one_or_none() 方法用于获取查询结果的单个标量值，如果查询结果为空，它将返回 None；如果有多个结果，它将引发异常。
    return news_detail


# 增加浏览量
# async def increment_news_views(db: AsyncSession, news_id: int):
#     news = await db.execute(
#         select(News).where(News.id == news_id)
#     )
#     news_instance = news.scalar_one_or_none()
#     if news_instance:
#         news_instance.views += 1
#         await db.commit()
#         return True
#     return False


async def increment_news_views(
    db: AsyncSession,
    news_id: int,
):
    result = await db.execute(
        update(News).where(News.id == news_id).values(view_count=News.view_count + 1)
    )
    # 获取受影响的行数
    if result.rowcount == 0:
        await db.rollback()  # 如果没有受影响的行，回滚事务
        return False
    await db.commit()
    # 命中了就返回True
    return True


# 获取相关新闻列表
async def get_related_news(
    db: AsyncSession, category_id: int, news_id: int, limit: int = 10
):
    candidate_size = limit + 1
    key = build_cache_key(
        "news",
        "related",
        "category",
        category_id,
        "size",
        candidate_size,
    )
    cached = await get_json(key)
    candidates = None
    if cached is not None:
        try:
            validated = news_list_adapter.validate_python(cached)
            candidates = [
                item.model_dump(mode="json", by_alias=True)
                for item in validated
            ]
        except ValidationError:
            logger.warning("相关新闻缓存结构无效: %s", key)
            await delete_cache(key)

    if candidates is None:
        result = await db.execute(
            select(News)
            .where(
                News.category_id == category_id,
                News.status == 1,
            )
            .order_by(
                News.view_count.desc(),
                News.publish_time.desc(),
            )
            .limit(candidate_size)
        )
        rows = result.scalars().all()
        candidates = [
            NewsListItemResponse.model_validate(row).model_dump(
                mode="json",
                by_alias=True,
            )
            for row in rows
        ]
        ttl = (
            cache_config.CACHE_TTL_EMPTY
            if not candidates
            else jitter_ttl(
                cache_config.CACHE_TTL_RELATED_NEWS,
                max(1, int(cache_config.CACHE_TTL_RELATED_NEWS * 5 / 6)),
            )
        )
        await set_json(key, candidates, ttl)

    return [item for item in candidates if item["id"] != news_id][:limit]
