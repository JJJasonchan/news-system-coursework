import argparse
import asyncio
import html
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from models.news import Category, News
from scripts.news_copy_catalog import CATEGORY_COPY, SEED_TITLE_CATALOG

TARGET_PUBLISHED_NEWS_PER_CATEGORY = 11

_FALLBACK_TOPICS = (
    "公共服务持续完善",
    "产业发展释放新活力",
    "创新实践取得新进展",
    "协同机制进一步优化",
    "绿色转型步伐加快",
    "民生保障能力稳步提升",
    "区域合作拓展新空间",
    "数字化应用更加深入",
    "人才培养体系不断健全",
    "发展质量实现稳步提升",
    "长期规划形成更多共识",
)


@dataclass(frozen=True, slots=True)
class SeedPlanItem:
    category_id: int
    category_name: str
    published_count: int
    add_count: int


def _category_counts_statement():
    return (
        select(
            Category.id,
            Category.name,
            func.count(News.id).label("published_count"),
        )
        .outerjoin(
            News,
            and_(
                News.category_id == Category.id,
                News.status == 1,
            ),
        )
        .where(Category.status == 1)
        .group_by(Category.id, Category.name, Category.sort_order)
        .order_by(Category.sort_order.asc(), Category.id.asc())
    )


def _build_sample_news(
    plan: Sequence[SeedPlanItem],
    *,
    published_at: datetime,
) -> list[News]:
    items = []
    for category in plan:
        safe_category_name = html.escape(category.category_name)
        for offset in range(1, category.add_count + 1):
            sequence = category.published_count + offset
            configured_titles = SEED_TITLE_CATALOG.get(category.category_name)
            title = (
                configured_titles[sequence - 1]
                if configured_titles and sequence <= len(configured_titles)
                else (
                    f"{category.category_name}领域动态："
                    f"{_FALLBACK_TOPICS[(sequence - 1) % len(_FALLBACK_TOPICS)]}"
                )
            )
            metadata = CATEGORY_COPY.get(category.category_name)
            source_name = metadata.source_name if metadata else "综合资讯"
            author = metadata.author if metadata else "资讯编辑部"
            summary = (
                metadata.summary_template.format(title=title)
                if metadata
                else f"围绕“{title}”，相关工作稳步推进并取得积极进展。"
            )
            safe_title = html.escape(title)
            items.append(
                News(
                    category_id=category.category_id,
                    title=title,
                    summary=summary,
                    content=(
                        f"<h2>{safe_title}</h2>"
                        f"<p>{safe_category_name}领域近期出现新的变化，"
                        "相关工作正在有序推进。</p>"
                        "<p>各方围绕实际需求完善协同机制，"
                        "并在实践中持续优化具体安排。</p>"
                    ),
                    cover_image_url=None,
                    author=author,
                    source_name=source_name,
                    source_url=None,
                    publish_time=published_at - timedelta(minutes=sequence),
                    status=1,
                    is_top=0,
                    view_count=0,
                    like_count=0,
                    favorite_count=0,
                )
            )
    return items


async def seed_sample_news(
    db: AsyncSession,
    *,
    apply: bool,
) -> list[SeedPlanItem]:
    try:
        result = await db.execute(_category_counts_statement())
        plan = [
            SeedPlanItem(
                category_id=int(category_id),
                category_name=category_name,
                published_count=int(published_count),
                add_count=max(
                    0,
                    TARGET_PUBLISHED_NEWS_PER_CATEGORY - int(published_count),
                ),
            )
            for category_id, category_name, published_count in result.all()
        ]

        if apply:
            items = _build_sample_news(
                plan,
                published_at=datetime.now(timezone.utc).replace(tzinfo=None),
            )
            if items:
                db.add_all(items)
            await db.commit()

        return plan
    except Exception:
        await db.rollback()
        raise


def _parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "预览各启用分类需要补充的示例新闻数量；传入 --apply 后才会写入数据库。"
        )
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="提交示例新闻；省略时仅预览，不写入数据库",
    )
    return parser.parse_args(argv)


async def _run_cli(*, apply: bool) -> None:
    from config import db_config

    try:
        async with db_config.AsyncSessionLocal() as session:
            plan = await seed_sample_news(session, apply=apply)
    finally:
        await db_config.async_engin.dispose()

    if not plan:
        print("没有启用的新闻分类，无需补充示例新闻。")
        return

    action = "已新增" if apply else "将新增"
    total = 0
    for item in plan:
        total += item.add_count
        print(
            f"{item.category_name}（ID {item.category_id}）："
            f"现有 {item.published_count} 条，{action} {item.add_count} 条。"
        )
    print(f"合计{action} {total} 条示例新闻。")
    if not apply and total:
        print("当前为预览模式；确认后使用 --apply 提交。")


def main(argv: Sequence[str] | None = None) -> int:
    args = _parse_args(argv)
    try:
        asyncio.run(_run_cli(apply=args.apply))
    except (OSError, RuntimeError, SQLAlchemyError):
        print("补充示例新闻失败，请检查数据库配置和服务状态。", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
