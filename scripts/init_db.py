"""为全新空数据库建表并添加演示内容，不修改已有数据库。"""

import argparse
import asyncio
import sys

from sqlalchemy import inspect
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

import models.favorite  # noqa: F401
import models.history  # noqa: F401
from models.news import Base, Category
from scripts.news_copy_catalog import CATEGORY_COPY
from scripts.seed_sample_news import seed_sample_news


async def initialize_database(engine: AsyncEngine) -> None:
    async with engine.begin() as connection:
        tables = await connection.run_sync(lambda sync: inspect(sync).get_table_names())
        if tables:
            raise RuntimeError("数据库不是空库，请新建专用空数据库后重试。")
        await connection.run_sync(Base.metadata.create_all)

    async with AsyncSession(engine, expire_on_commit=False) as session:
        session.add_all(
            Category(name=name, sort_order=order, status=1)
            for order, name in enumerate(CATEGORY_COPY, start=1)
        )
        await session.flush()
        await seed_sample_news(session, apply=True)


async def _run_cli() -> None:
    from config.db_config import async_engin

    try:
        await initialize_database(async_engin)
    finally:
        await async_engin.dispose()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="确认向配置的空库建表并写入演示数据")
    args = parser.parse_args()
    if not args.apply:
        parser.print_help()
        return 0
    try:
        asyncio.run(_run_cli())
    except RuntimeError as error:
        print(str(error), file=sys.stderr)
        return 1
    except (OSError, SQLAlchemyError):
        print("初始化失败，请检查空数据库、连接配置及建表权限。", file=sys.stderr)
        return 1
    print("初始化完成。演示新闻为虚构内容；请在网页自行注册账号。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
