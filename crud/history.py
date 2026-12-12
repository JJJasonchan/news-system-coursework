from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from models.history import History
from models.news import News
from models.users import User


# 添加浏览记录
async def add_history(
    db: AsyncSession,
    news_id: int,
    user_id: int,
):
    # 检查新闻是否发布
    news = await db.execute(
        select(News).where(
            News.id == news_id,
            News.status == 1,
        )
    )
    news = news.scalars().one_or_none()
    if not news:
        raise HTTPException(status_code=404, detail="新闻不存在")

    # 添加浏览记录
    statement = insert(History).values(
        news_id=news_id,
        user_id=user_id,
    )

    # 如果记录已存在，则更新浏览时间和浏览次数
    # onduplicate_key_update: 插入失败时，更新记录
    statement = statement.on_duplicate_key_update(
        view_count=History.view_count + 1,
        last_view_at=func.now(),
    )
    await db.execute(statement)
    await db.commit()


# 获取浏览记录
async def get_history_list(
    db: AsyncSession,
    user_id: int,
    page: int = 1,
    page_size: int = 10,
):
    # 获取浏览记录:
    history_list = await db.execute(
        select(
            News,
            History.id,
            History.view_count,
            History.is_liked,
            History.first_view_at,
            History.last_view_at,
            History.liked_at,
        )
        .join(History, History.news_id == News.id)
        .where(History.user_id == user_id, News.status == 1)
        .order_by(History.last_view_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )

    history_list = history_list.all()

    total_count = await db.execute(
        select(func.count(History.id))
        .join(News, News.id == History.news_id)
        .where(History.user_id == user_id, News.status == 1)
    )
    total_count = total_count.scalar_one()
    return history_list, total_count


# 删除单条浏览记录
async def delete_history(
    history_id: int,
    user: User,
    db: AsyncSession,
):
    # 删除记录
    delete_result = await db.execute(
        delete(History).where(History.id == history_id, History.user_id == user.id)
    )
    if delete_result.rowcount == 0:
        raise HTTPException(status_code=404, detail="浏览记录不存在")
    await db.commit()


# 删除所有浏览记录
async def clear_all_history(
    user: User,
    db: AsyncSession,
) -> int:
    result = await db.execute(
        delete(History).where(
            History.user_id == user.id,
        )
    )

    await db.commit()
    return result.rowcount
