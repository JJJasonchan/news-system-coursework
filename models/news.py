from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, LONGTEXT, TINYINT
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Category(Base):
    """新闻分类表。"""

    __tablename__ = "news_category"
    __table_args__ = (
        UniqueConstraint("name", name="uk_news_category_name"),
        Index("idx_news_category_sort", "status", "sort_order"),
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        primary_key=True,
        autoincrement=True,
        comment="分类ID",
    )
    name: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        comment="分类名称",
    )
    sort_order: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default=text("0"),
        comment="排序值",
    )
    status: Mapped[int] = mapped_column(
        TINYINT(unsigned=True),
        nullable=False,
        server_default=text("1"),
        comment="0停用，1启用",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        server_onupdate=text("CURRENT_TIMESTAMP"),
    )
    # 声明:news_items与 category是一对多的关系,
    news_items: Mapped[list[News]] = relationship(back_populates="category")

    def __repr__(self) -> str:
        return (
            f"Category(id={self.id!r}, name={self.name!r}, "
            f"sort_order={self.sort_order!r}, status={self.status!r})"
        )


class News(Base):
    """新闻表。"""

    __tablename__ = "news"
    # 复合索引，按分类、状态、发布时间排序
    __table_args__ = (
        # 复合索引，按分类、状态、发布时间排序
        Index(
            "idx_news_category_time",
            "category_id",
            "status",
            "publish_time",
        ),
        # 复合索引，按状态、是否置顶、发布时间排序
        Index("idx_news_top_time", "status", "is_top", "publish_time"),
        # 全文索引，支持对标题、摘要、正文进行全文检索
        Index(
            "ft_news_search",
            "title",
            "summary",
            "content",
            mysql_prefix="FULLTEXT",
        ),
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        primary_key=True,
        autoincrement=True,
        comment="新闻ID",
    )
    category_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey(
            "news_category.id",
            name="fk_news_category",
            onupdate="CASCADE",
            ondelete="RESTRICT",
        ),
        nullable=False,
        comment="分类ID",
    )
    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
        comment="标题",
    )
    summary: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
        comment="摘要",
    )
    content: Mapped[str] = mapped_column(
        LONGTEXT,
        nullable=False,
        comment="HTML正文",
    )
    cover_image_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
        comment="封面图",
    )
    author: Mapped[str] = mapped_column(
        String(80),
        nullable=False,
        comment="作者",
    )
    source_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        comment="来源名称",
    )
    source_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
        comment="原始来源",
    )
    publish_time: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        comment="发布时间",
    )
    status: Mapped[int] = mapped_column(
        TINYINT(unsigned=True),
        nullable=False,
        server_default=text("1"),
        comment="0草稿，1发布，2下线",
    )
    is_top: Mapped[int] = mapped_column(
        TINYINT(unsigned=True),
        nullable=False,
        server_default=text("0"),
        comment="0普通，1置顶",
    )
    view_count: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        nullable=False,
        server_default=text("0"),
        comment="浏览量缓存",
    )
    like_count: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        nullable=False,
        server_default=text("0"),
        comment="点赞量缓存",
    )
    favorite_count: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        nullable=False,
        server_default=text("0"),# 默认为0
        comment="收藏量缓存",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        server_onupdate=text("CURRENT_TIMESTAMP"),
    )

    category: Mapped[Category] = relationship(back_populates="news_items")

    def __repr__(self) -> str:
        return (
            f"News(id={self.id!r}, category_id={self.category_id!r}, "
            f"title={self.title!r}, status={self.status!r}, "
            f"publish_time={self.publish_time!r})"
        )
