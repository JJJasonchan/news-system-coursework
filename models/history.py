from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, INTEGER, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from models.news import Base, News
from models.users import User


class History(Base):
    """用户浏览历史及点赞状态表。"""

    __tablename__ = "history"
    __table_args__ = (
        # 同一用户对同一新闻只保留一条历史记录。
        UniqueConstraint(
            "user_id",
            "news_id",
            name="uk_history_user_news",
        ),
        # 点赞状态只能是 0 或 1。
        CheckConstraint(
            "is_liked IN (0, 1)",
            name="chk_history_is_liked",
        ),
        # 未点赞时不能保留点赞时间。
        CheckConstraint(
            "(is_liked = 1) OR (liked_at IS NULL)",
            name="chk_history_liked_at",
        ),
        # 支持查询某条新闻的点赞历史。
        Index("idx_history_news_liked", "news_id", "is_liked"),
        # 支持按用户查询并按最近浏览时间排序。
        Index("idx_history_user_time", "user_id", "last_view_at"),
        {"comment": "浏览历史及点赞状态表"},
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        primary_key=True,
        autoincrement=True,
        comment="历史记录ID",
    )

    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey(
            "user.id",
            name="fk_history_user",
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
            name="fk_history_news",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        nullable=False,
        comment="新闻ID",
    )

    view_count: Mapped[int] = mapped_column(
        INTEGER(unsigned=True),
        nullable=False,
        server_default=text("1"),
        comment="该用户浏览次数",
    )

    is_liked: Mapped[int] = mapped_column(
        TINYINT(unsigned=True),
        nullable=False,
        server_default=text("0"),
        comment="0未点赞，1已点赞",
    )

    first_view_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        comment="首次浏览时间",
    )

    last_view_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        comment="最近浏览时间",
    )

    liked_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        comment="点赞时间",
    )

    # ORM 关系属性，不是 history 表中的额外字段。
    user: Mapped[User] = relationship()
    news: Mapped[News] = relationship()

    def __repr__(self) -> str:
        return (
            f"History(id={self.id!r}, "
            f"user_id={self.user_id!r}, "
            f"news_id={self.news_id!r}, "
            f"view_count={self.view_count!r}, "
            f"is_liked={self.is_liked!r}, "
            f"last_view_at={self.last_view_at!r})"
        )
