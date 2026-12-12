from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from models.favorite import Favorite
from models.news import News


# 查询用户是否收藏了指定新闻
async def check_favorite(
    db: AsyncSession,
    news_id: int,
    user_id: int,
) -> bool:
    result = await db.execute(
        select(Favorite).where(
            Favorite.news_id == news_id,
            Favorite.user_id == user_id,
        )
    )

    return result.scalar_one_or_none() is not None

# 添加收藏
async def add_favorite(
    db:AsyncSession,
    news_id: int,
    user_id: int,
):
    # 检查是否已经收藏
    if await check_favorite(db=db, news_id=news_id, user_id=user_id):
        raise HTTPException(status_code=409, detail="已经收藏过该新闻")
    
    # 检查新闻是否存在
    news=await db.execute(select(News).where(News.id == news_id,News.status==1))
    news=news.scalar_one_or_none()
    if not news:
        raise HTTPException(status_code=404, detail="新闻不存在")
    
    # 创建新的收藏记录
    new_favorite = Favorite(news_id=news_id, user_id=user_id)
    await db.execute(
    update(News)
    .where(News.id == news_id)
    .values(
        favorite_count=News.favorite_count + 1,
    )
)
    db.add(new_favorite)
    await db.commit()
    await db.refresh(new_favorite)

    return new_favorite


# 取消收藏
async def remove_favorite(
    db: AsyncSession,
    news_id: int,
    user_id: int,
):
    # 删除收藏记录
    delete_result = await db.execute(
        delete(Favorite).where(
            Favorite.news_id == news_id,
            Favorite.user_id == user_id,
        )
    )
    if delete_result.rowcount == 0:
        raise HTTPException(status_code=404, detail="收藏记录不存在")
    await db.execute(
    update(News)
    .where(News.id == news_id,News.favorite_count > 0)  # 检查收藏数量是否大于0
    .values(
        favorite_count=News.favorite_count - 1,
    )
)
    await db.commit()

# 获取收藏列表

async def get_favorite_list(
    db: AsyncSession,
    user_id: int,
    page: int = 1,
    page_size: int = 10,
):
    # 总数和列表使用相同条件，避免下线新闻造成分页统计不一致。
    total_result = await db.execute(
        select(func.count(Favorite.id))
        .join(News, Favorite.news_id == News.id)
        .where(
            Favorite.user_id == user_id,
            News.status == 1,
        )
    )
    total_count = total_result.scalar_one()

    offset = (page - 1) * page_size

    # 联表查询当前用户收藏的已发布新闻，并按收藏时间倒序分页。
    result = await db.execute(
        select(
            News,
            Favorite.created_at.label("favorite_time"),
            Favorite.id.label("favorite_id"),
        )
        .join(Favorite, Favorite.news_id == News.id)
        .where(
            Favorite.user_id == user_id,
            News.status == 1,
        )
        .order_by(Favorite.created_at.desc())
        .offset(offset)
        .limit(page_size)
    )

    # 返回收藏列表和总数
    return result.all(), total_count


# 清空收藏
async def clear_favorite(
    db: AsyncSession,
    user_id: int,
) -> None:
    # 查询当前用户收藏的所有新闻 ID，并锁定这些收藏记录。
    result = await db.execute(
        select(Favorite.news_id)
        .where(Favorite.user_id == user_id)
        .with_for_update()  # 查询数据的同时锁定查询到的数据库记录
    )
    news_ids = list(result.scalars().all())

    # 收藏列表已经为空时直接返回，使清空操作具有幂等性。
    if not news_ids:
        return

    # 删除当前用户的全部收藏。
    await db.execute(
        delete(Favorite).where(
            Favorite.user_id == user_id,
        )
    )

    # 每条新闻只会被该用户收藏一次，因此每条对应新闻的收藏量减一。
    await db.execute(
        update(News)
        .where(
            News.id.in_(news_ids),
            News.favorite_count > 0,
        )
        .values(
            favorite_count=News.favorite_count - 1,
        )
    )

    # 删除收藏和更新收藏量统一提交。
    await db.commit()