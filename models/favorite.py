from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from models.news import Base, News
from models.users import User


class Favorite(Base):
    """用户新闻收藏表。"""

    __tablename__ = "favorite"
    __table_args__ = (
        # 同一用户不能重复收藏同一条新闻。
        #联合唯一约束，确保同一用户不能重复收藏同一条新闻
        UniqueConstraint(
            "user_id",
            "news_id",
            name="uk_favorite_user_news",
        ),
        # 支持按新闻查询收藏记录或统计收藏数。
        Index("idx_favorite_news", "news_id"),
        # 支持按用户查询收藏列表，并按收藏时间排序。
        Index("idx_favorite_user_time", "user_id", "created_at"),
        {"comment": "收藏表"},
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        primary_key=True,
        autoincrement=True,
        comment="收藏ID",
    )

    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey(
            "user.id",
            name="fk_favorite_user",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        nullable=False,
        comment="用户ID",
    )

    news_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey(
            "news.id",
            name="fk_favorite_news",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        nullable=False,
        comment="新闻ID",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        comment="收藏时间",
    )

    # ORM 关系属性，不是 favorite 表中的额外字段。
    user: Mapped[User] = relationship()
    news: Mapped[News] = relationship()

    def __repr__(self) -> str:
        return (
            f"Favorite(id={self.id!r}, "
            f"user_id={self.user_id!r}, "
            f"news_id={self.news_id!r}, "
            f"created_at={self.created_at!r})"
        )

 
