from fastapi.encoders import jsonable_encoder
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from Cache.news_cache import get_cache_categories, set_cache_categories
from models.news import Category, News


# 获取新闻分类
async def get_categories(db: AsyncSession, skip: int = 0, limit: int = 100):
    # 先尝试从缓存中获取数据
    cache_categories = await get_cache_categories()
    if cache_categories:
        return cache_categories


    result = await db.execute(
        select(Category)
        .where(Category.status == 1)
        .order_by(Category.sort_order.asc(), Category.id.asc())
        .offset(skip)
        .limit(limit)
    )
    categories = result.scalars().all()

    # 写入缓存
    if categories:
        # 先把数据转换成json
        categories=jsonable_encoder( categories)
        await set_cache_categories( categories)
    return categories


# 获取新闻列表
async def get_news_list(
    db: AsyncSession, category_id: int, page: int = 1, page_size: int = 10
):
    # 计算偏移量
    offset = (page - 1) * page_size

    # 查询新闻列表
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
    news_list = result.scalars().all()

    # 查询总数
    total_count = await get_news_count(db=db, category_id=category_id)

    # 是否还有更多新闻
    hasMore = (
        (offset + page_size) < total_count
    )  # offset + page_size < total_count 表示当前页的最后一条新闻的索引是否小于总新闻数，如果小于，则说明还有更多新闻可以加载。

    return news_list, total_count, hasMore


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
    db: AsyncSession, category_id: int, news_id: int, limit: int = 5
):
    result = await db.execute(
        select(News)
        .order_by(News.view_count.desc(), News.publish_time.desc())
        .where(
            News.category_id == category_id,
            News.id != news_id,
            News.status == 1,
        )
        .limit(limit)
    )
    related_news = result.scalars().all()
    return related_news
