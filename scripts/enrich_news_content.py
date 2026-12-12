from __future__ import annotations

import argparse
import asyncio
import html
import json
import sys
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from models.news import Category, News
from scripts.news_copy_catalog import (
    CATEGORY_COPY,
    NEWS_TITLE_CATALOG,
    SEED_TITLE_CATALOG,
)

SHORT_TEXT_THRESHOLD = 800
MIN_TARGET_TEXT_LENGTH = 1200
MAX_TARGET_TEXT_LENGTH = 1800
NEWS_PER_CATEGORY = 20
SAMPLE_SOURCE_NAME = "头条新闻长文测试数据"
LEGACY_SEED_SOURCE_NAME = "头条新闻示例数据"
LEGACY_CONTENT_MARKER = '<section data-content-purpose="development-test">'


@dataclass(frozen=True, slots=True)
class CategoryEnrichmentPlan:
    category_id: int
    category_name: str
    existing_titles: frozenset[str]
    missing_sequences: tuple[int, ...]


@dataclass(frozen=True, slots=True)
class ExistingNewsTarget:
    news: News
    category_name: str


@dataclass(frozen=True, slots=True)
class CopyUpdateTarget:
    news: News
    category_name: str
    sequence: int
    target_title: str
    original_content: str
    replace_visible_metadata: bool


@dataclass(frozen=True, slots=True)
class EnrichmentPlan:
    categories: tuple[CategoryEnrichmentPlan, ...]
    short_news: tuple[ExistingNewsTarget, ...]
    copy_updates: tuple[CopyUpdateTarget, ...] = ()


@dataclass(frozen=True, slots=True)
class EnrichmentResult:
    plan: EnrichmentPlan
    added_count: int
    updated_count: int
    backup_path: Path | None


@dataclass(frozen=True, slots=True)
class CategoryVerification:
    category_id: int
    category_name: str
    generated_count: int


@dataclass(frozen=True, slots=True)
class VerificationResult:
    categories: tuple[CategoryVerification, ...]
    short_published_count: int
    duplicate_title_count: int
    legacy_copy_count: int = 0


class _VisibleTextParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        cleaned = " ".join(data.split())
        if cleaned:
            self.parts.append(cleaned)


def visible_text(content: str | None) -> str:
    parser = _VisibleTextParser()
    parser.feed(content or "")
    parser.close()
    return " ".join(parser.parts)


def assert_target_length(content: str) -> None:
    text_length = len(visible_text(content))
    if not MIN_TARGET_TEXT_LENGTH <= text_length <= MAX_TARGET_TEXT_LENGTH:
        raise ValueError(
            "正文长度不符合要求："
            f"应为 {MIN_TARGET_TEXT_LENGTH}–{MAX_TARGET_TEXT_LENGTH} 字，"
            f"实际为 {text_length} 字"
        )


def build_target_title(category_name: str, sequence: int) -> str:
    try:
        return NEWS_TITLE_CATALOG[category_name][sequence - 1]
    except (KeyError, IndexError) as exc:
        raise ValueError(
            f"分类 {category_name!r} 缺少第 {sequence} 条新闻标题"
        ) from exc


def build_summary(category_name: str, title: str) -> str:
    try:
        template = CATEGORY_COPY[category_name].summary_template
    except KeyError as exc:
        raise ValueError(f"分类 {category_name!r} 缺少新闻文案配置") from exc
    return template.format(title=title)


def build_legacy_target_title(category_name: str, sequence: int) -> str:
    return f"{category_name}长文测试报道 {sequence:02d}"


def _legacy_sequence(news: News, category_name: str) -> int | None:
    if news.source_name != SAMPLE_SOURCE_NAME:
        return None
    for sequence in range(1, NEWS_PER_CATEGORY + 1):
        if news.title == build_legacy_target_title(category_name, sequence):
            return sequence
    return None


def _legacy_seed_sequence(news: News, category_name: str) -> int | None:
    if news.source_name != LEGACY_SEED_SOURCE_NAME:
        return None
    for sequence in range(1, len(SEED_TITLE_CATALOG[category_name]) + 1):
        if news.title == f"{category_name}示例新闻 {sequence}":
            return sequence
    return None


async def build_enrichment_plan(db: AsyncSession) -> EnrichmentPlan:
    category_result = await db.execute(
        select(Category.id, Category.name)
        .where(Category.status == 1)
        .order_by(Category.sort_order.asc(), Category.id.asc())
    )
    category_rows = category_result.all()

    title_result = await db.execute(select(News.category_id, News.title))
    titles_by_category: dict[int, set[str]] = {}
    for category_id, title in title_result.all():
        titles_by_category.setdefault(int(category_id), set()).add(title)

    news_result = await db.execute(
        select(News, Category.name)
        .join(Category, News.category_id == Category.id)
        .where(News.status == 1)
        .order_by(News.id.asc())
    )
    news_rows = news_result.all()
    copy_updates = []
    legacy_sequences_by_category: dict[int, set[int]] = {}
    copy_update_ids = set()
    for news, category_name in news_rows:
        legacy_sequence = _legacy_sequence(news, category_name)
        legacy_seed_sequence = _legacy_seed_sequence(news, category_name)
        has_legacy_appendix = LEGACY_CONTENT_MARKER in (news.content or "")
        if (
            legacy_sequence is None
            and legacy_seed_sequence is None
            and not has_legacy_appendix
        ):
            continue

        sequence = legacy_sequence or legacy_seed_sequence or (
            (int(news.id) % NEWS_PER_CATEGORY) + 1
        )
        replace_visible_metadata = (
            legacy_sequence is not None or legacy_seed_sequence is not None
        )
        target_title = (
            SEED_TITLE_CATALOG[category_name][legacy_seed_sequence - 1]
            if legacy_seed_sequence is not None
            else build_target_title(category_name, sequence)
            if legacy_sequence is not None
            else news.title
        )
        original_content = (
            ""
            if legacy_seed_sequence is not None
            else (news.content or "").split(LEGACY_CONTENT_MARKER, 1)[0]
        )
        copy_updates.append(
            CopyUpdateTarget(
                news=news,
                category_name=category_name,
                sequence=sequence,
                target_title=target_title,
                original_content=original_content,
                replace_visible_metadata=replace_visible_metadata,
            )
        )
        copy_update_ids.add(int(news.id))
        if legacy_sequence is not None:
            legacy_sequences_by_category.setdefault(
                int(news.category_id), set()
            ).add(legacy_sequence)

    short_news = tuple(
        ExistingNewsTarget(news=news, category_name=category_name)
        for news, category_name in news_rows
        if int(news.id) not in copy_update_ids
        and len(visible_text(news.content)) < SHORT_TEXT_THRESHOLD
    )

    categories = []
    for category_id, category_name in category_rows:
        existing_titles = frozenset(
            titles_by_category.get(int(category_id), set())
        )
        missing_sequences = tuple(
            sequence
            for sequence in range(1, NEWS_PER_CATEGORY + 1)
            if build_target_title(category_name, sequence) not in existing_titles
            and sequence
            not in legacy_sequences_by_category.get(int(category_id), set())
        )
        categories.append(
            CategoryEnrichmentPlan(
                category_id=int(category_id),
                category_name=category_name,
                existing_titles=existing_titles,
                missing_sequences=missing_sequences,
            )
        )

    return EnrichmentPlan(
        categories=tuple(categories),
        short_news=short_news,
        copy_updates=tuple(copy_updates),
    )


def write_content_backup(
    targets: Sequence[ExistingNewsTarget | CopyUpdateTarget],
    backup_dir: Path,
    *,
    created_at: datetime,
) -> Path:
    backup_dir.mkdir(parents=True, exist_ok=True)
    timestamp = created_at.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    target_path = backup_dir / f"news-content-{timestamp}.json"
    temporary_path = backup_dir / f".{target_path.name}.tmp"
    payload = {
        "createdAt": created_at.astimezone(timezone.utc).isoformat(),
        "items": [
            {
                "id": int(target.news.id),
                "title": target.news.title,
                "summary": target.news.summary,
                "content": target.news.content,
                "author": target.news.author,
                "sourceName": target.news.source_name,
            }
            for target in targets
        ],
    }
    temporary_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    temporary_path.replace(target_path)
    return target_path


async def enrich_news_content(
    db: AsyncSession,
    *,
    apply: bool,
    backup_dir: Path,
) -> EnrichmentResult:
    try:
        plan = await build_enrichment_plan(db)
        if not apply:
            return EnrichmentResult(
                plan=plan,
                added_count=0,
                updated_count=0,
                backup_path=None,
            )

        created_at = datetime.now(timezone.utc)
        backup_targets_by_id = {
            int(target.news.id): target
            for target in (*plan.short_news, *plan.copy_updates)
        }
        backup_path = write_content_backup(
            tuple(backup_targets_by_id.values()),
            backup_dir,
            created_at=created_at,
        )

        updated_ids = set()
        for target in plan.copy_updates:
            if target.replace_visible_metadata:
                metadata = CATEGORY_COPY[target.category_name]
                target.news.title = target.target_title
                target.news.summary = build_summary(
                    target.category_name,
                    target.target_title,
                )
                target.news.author = metadata.author
                target.news.source_name = metadata.source_name
            target.news.content = build_long_content(
                category_name=target.category_name,
                title=target.target_title,
                sequence=target.sequence,
                original_content=target.original_content,
            )
            updated_ids.add(int(target.news.id))

        for index, target in enumerate(plan.short_news, start=1):
            target.news.content = build_long_content(
                category_name=target.category_name,
                title=target.news.title,
                sequence=(int(target.news.id or index) % NEWS_PER_CATEGORY) + 1,
                original_content=target.news.content or "",
            )
            updated_ids.add(int(target.news.id))

        published_at = created_at.replace(tzinfo=None)
        new_items = []
        for category_index, category in enumerate(plan.categories):
            for sequence in category.missing_sequences:
                title = build_target_title(category.category_name, sequence)
                metadata = CATEGORY_COPY[category.category_name]
                content = build_long_content(
                    category_name=category.category_name,
                    title=title,
                    sequence=sequence,
                )
                new_items.append(
                    News(
                        category_id=category.category_id,
                        title=title,
                        summary=build_summary(category.category_name, title),
                        content=content,
                        cover_image_url=None,
                        author=metadata.author,
                        source_name=metadata.source_name,
                        source_url=None,
                        publish_time=published_at
                        - timedelta(
                            minutes=(category_index * NEWS_PER_CATEGORY) + sequence
                        ),
                        status=1,
                        is_top=0,
                        view_count=0,
                        like_count=0,
                        favorite_count=0,
                    )
                )

        if new_items:
            db.add_all(new_items)
        await db.commit()
        return EnrichmentResult(
            plan=plan,
            added_count=len(new_items),
            updated_count=len(updated_ids),
            backup_path=backup_path,
        )
    except Exception:
        await db.rollback()
        raise


async def verify_news_content(db: AsyncSession) -> VerificationResult:
    category_result = await db.execute(
        select(Category.id, Category.name)
        .where(Category.status == 1)
        .order_by(Category.sort_order.asc(), Category.id.asc())
    )
    category_rows = category_result.all()

    published_result = await db.execute(
        select(News, Category.name)
        .join(Category, News.category_id == Category.id)
        .where(News.status == 1)
        .order_by(News.id.asc())
    )
    published_rows = published_result.all()
    title_counts = Counter(
        (int(news.category_id), news.title) for news, _category_name in published_rows
    )
    generated_counts = Counter(
        int(news.category_id)
        for news, category_name in published_rows
        if news.title in NEWS_TITLE_CATALOG.get(category_name, ())
    )
    categories = tuple(
        CategoryVerification(
            category_id=int(category_id),
            category_name=category_name,
            generated_count=generated_counts[int(category_id)],
        )
        for category_id, category_name in category_rows
    )
    short_published_count = sum(
        1
        for news, _category_name in published_rows
        if len(visible_text(news.content)) < SHORT_TEXT_THRESHOLD
    )
    duplicate_title_count = sum(
        1 for count in title_counts.values() if count > 1
    )
    legacy_copy_count = sum(
        1
        for news, category_name in published_rows
        if news.source_name == SAMPLE_SOURCE_NAME
        or news.source_name == LEGACY_SEED_SOURCE_NAME
        or LEGACY_CONTENT_MARKER in (news.content or "")
        or _legacy_sequence(news, category_name) is not None
        or _legacy_seed_sequence(news, category_name) is not None
    )

    return VerificationResult(
        categories=categories,
        short_published_count=short_published_count,
        duplicate_title_count=duplicate_title_count,
        legacy_copy_count=legacy_copy_count,
    )


def print_enrichment_summary(
    result: EnrichmentResult,
    *,
    applied: bool,
    verification: VerificationResult | None = None,
) -> None:
    action = "已新增" if applied else "将新增"
    for category in result.plan.categories:
        print(
            f"{category.category_name}（ID {category.category_id}）："
            f"{action} {len(category.missing_sequences)} 条。"
        )

    update_count = len(result.plan.short_news)
    update_action = "已扩写" if applied else "将扩写"
    add_count = (
        result.added_count
        if applied
        else sum(
            len(category.missing_sequences)
            for category in result.plan.categories
        )
    )
    copy_update_count = len(result.plan.copy_updates)
    print(
        f"合计{action} {add_count} 条，{update_action} {update_count} 条，"
        f"{'已' if applied else '将'}更新可见文案 {copy_update_count} 条。"
    )

    if result.backup_path is not None:
        print(f"原正文备份：{result.backup_path}")

    if verification is not None:
        for category in verification.categories:
            print(
                f"验证 {category.category_name}（ID {category.category_id}）："
                f"内容库新闻 {category.generated_count} 条。"
            )
        print(
            "验证汇总："
            f"已发布短新闻 {verification.short_published_count} 条，"
            f"重复标题 {verification.duplicate_title_count} 组，"
            f"遗留测试文案 {verification.legacy_copy_count} 条。"
        )

    if not applied and (add_count or update_count):
        print("当前为预览模式；确认后使用 --apply 提交。")


def _parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="预览或执行本地新闻长文测试数据扩充。"
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="备份原正文并提交新增和扩写；省略时只预览",
    )
    return parser.parse_args(argv)


async def _run_cli(*, apply: bool) -> int:
    from config import db_config

    try:
        async with db_config.AsyncSessionLocal() as session:
            result = await enrich_news_content(
                session,
                apply=apply,
                backup_dir=Path("var/news-content-backups"),
            )
            verification = None
            if apply:
                try:
                    verification = await verify_news_content(session)
                except (OSError, RuntimeError, SQLAlchemyError, ValueError) as exc:
                    print(
                        "新闻数据已提交，但只读验证失败"
                        f"（{type(exc).__name__}）。",
                        file=sys.stderr,
                    )
                    return 1
    finally:
        await db_config.async_engin.dispose()

    print_enrichment_summary(
        result,
        applied=apply,
        verification=verification,
    )
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    args = _parse_args(argv)
    try:
        return asyncio.run(_run_cli(apply=args.apply))
    except (OSError, RuntimeError, SQLAlchemyError, ValueError) as exc:
        print(
            f"新闻数据扩充失败（{type(exc).__name__}），未提交数据库修改。",
            file=sys.stderr,
        )
        return 1


_PARAGRAPH_TEMPLATES = (
    (
        "围绕{title}，相关领域近期呈现出一系列值得关注的新变化。这些变化既与"
        "{category}领域的发展节奏有关，也连接着公共服务、产业协作和日常生活。"
        "从当前进展看，多方正在结合实际情况完善安排，让资源配置更加合理，让具体"
        "举措更贴近真实需求。"
    ),
    (
        "从背景来看，{title}并非单一环节的变化，而是多项工作共同作用的结果。"
        "在前期积累基础上，相关主体进一步明确目标、优化流程，并通过更加细致的"
        "协调机制提升推进效率。随着各项安排逐步展开，新的发展空间也在持续形成。"
    ),
    (
        "推进过程中，各方更加重视需求梳理和信息反馈，把复杂事项拆分为目标、资源、"
        "时间和协作等具体环节。这样的工作方式有助于及时发现堵点，也能让阶段成果"
        "得到更清晰的呈现。对于{category}领域而言，持续沟通仍是形成合力的关键。"
    ),
    (
        "观察阶段性成效，不能只依赖单一指标，还需要综合考虑服务体验、运行效率和"
        "长期价值。短期进展提供了直观参考，中期调整反映出执行能力，长期规划则决定"
        "后续空间。多维度观察有助于更准确地理解{title}带来的影响。"
    ),
    (
        "从影响层面分析，{title}带来的变化可以分为直接和间接两个方面。直接影响"
        "主要体现在流程优化、成本控制与效率提升，间接影响则延伸到协作方式、服务"
        "体验和未来规划。随着实践不断深入，两者之间的联系也会更加紧密。"
    ),
    (
        "值得注意的是，不同群体在同一变化中的感受可能并不一致。有人更关注便利性，"
        "有人重视稳定性，也有人希望获得更充分的信息。把这些角度并列观察，"
        "有的参与者看重长期空间。把这些角度放在一起观察，有助于提升相关措施的包容性，"
        "也能让后续优化更有针对性。"
    ),
    (
        "面向后续阶段，持续观察、定期复盘和及时反馈将成为重要环节。每一次调整都需要"
        "结合实际条件和阶段结果，既保持方向稳定，也为新情况预留空间。对于{category}"
        "领域来说，建立常态化沟通机制能够进一步提升工作连续性。"
    ),
    (
        "如果把视角拉长，{title}所代表的并非一次性结果，而是一组可以持续修正的"
        "过程。相关主体会根据新信息调整计划，在保持核心目标的同时完善具体路径。"
        "这种动态优化有助于应对环境变化，也能让阶段经验更好地转化为长期能力。"
    ),
    (
        "从实践经验看，清晰的责任分工和透明的信息传递能够减少不必要的沟通成本。"
        "当参与各方对目标、节奏和评价标准形成共识后，资源更容易集中到关键环节，"
        "问题也能在早期得到识别和处理，从而提升整体推进质量。"
    ),
    (
        "综合来看，围绕{category}领域的{title}这一主题，"
        "相关进展体现了需求牵引、协同推进和持续优化的共同作用。未来还需要在实践中"
        "不断总结经验，关注不同群体的真实感受，并通过更精细的安排巩固已有成果，"
        "为后续发展积累更加稳定的基础。"
    ),
)


def build_long_content(
    *,
    category_name: str,
    title: str,
    sequence: int,
    original_content: str = "",
) -> str:
    safe_category = html.escape(category_name, quote=True)
    safe_title = html.escape(title, quote=True)
    parts = [original_content] if original_content else []
    parts.extend(
        [
            '<section data-generated-content="news-enrichment">',
            f"<h2>{safe_title}：背景与观察</h2>",
            (
                f"<p>{safe_category}领域围绕这一主题持续出现新的进展，"
                "相关变化正在影响行业运行与公众生活。</p>"
            ),
            "<ul>",
            "<li>背景：多方需求推动相关工作持续完善。</li>",
            "<li>进展：协同机制和服务方式进一步优化。</li>",
            "<li>展望：长期成效仍需通过实践不断巩固。</li>",
            "</ul>",
        ]
    )

    offset = (sequence - 1) % len(_PARAGRAPH_TEMPLATES)
    ordered_templates = (
        _PARAGRAPH_TEMPLATES[offset:] + _PARAGRAPH_TEMPLATES[:offset]
    )
    template_index = 0
    while len(visible_text("".join(parts))) < MIN_TARGET_TEXT_LENGTH:
        template = ordered_templates[template_index % len(ordered_templates)]
        paragraph = template.format(category=safe_category, title=safe_title)
        parts.append(f"<p>{paragraph}</p>")
        template_index += 1

    parts.append("</section>")
    content = "".join(parts)
    assert_target_length(content)
    return content


if __name__ == "__main__":
    raise SystemExit(main())
