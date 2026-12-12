from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from models.news import Base


class User(Base):
    """用户表。"""

    __tablename__ = "user"

    __table_args__ = (
        UniqueConstraint("email", name="uk_user_email"),
        UniqueConstraint("username", name="uk_user_username"),
        Index("idx_user_status", "status"),
        UniqueConstraint("phone", name="uk_user_phone"),
        {"comment": "用户表"},
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        primary_key=True,
        autoincrement=True,
        comment="用户ID",
    )

    username: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        comment="用户名",
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="密码哈希",
    )

    nickname: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
        comment="昵称",
    )

    avatar_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
        comment="头像URL",
    )

    email: Mapped[str | None] = mapped_column(
        String(120),
        nullable=True,
        comment="邮箱",
    )

    status: Mapped[int] = mapped_column(
        TINYINT(unsigned=True),
        nullable=False,
        server_default=text("1"),
        comment="用户状态：0禁用，1正常",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        comment="创建时间",
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        server_onupdate=text("CURRENT_TIMESTAMP"),
        comment="更新时间",
    )

    gender: Mapped[int | None] = mapped_column(
        TINYINT(unsigned=True),
        nullable=True,
        comment="性别",
    )

    bio: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        comment="个人简介",
    )

    phone: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
        comment="手机号",
    )

    tokens: Mapped[list[UserToken]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )

    # 返回对象的字符串表示，便于调试和日志记录
    def __repr__(self) -> str:
        return (
            f"User(id={self.id!r}, "
            f"username={self.username!r}, "
            f"nickname={self.nickname!r}, "
            f"status={self.status!r})"
        )


class UserToken(Base):
    """用户令牌表。"""

    __tablename__ = "user_token"
    # 设置唯一索引,用户ID在表中唯一,确保每个用户只能有一个有效的令牌
    __table_args__ =(
        UniqueConstraint(
        "user_id",  
        name="uk_user_token_user_id",   # 唯一索引
        ),
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True), # 主键,bigint类型,无符号
        primary_key=True,
        autoincrement=True,
        comment="令牌ID",
    )

    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        # 外键关联到用户表的id字段,设置级联更新和删除
        ForeignKey( 
            "user.id",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
        comment="用户ID",
    )

    token: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        unique=True,
        comment="用户令牌",
    )

    expires_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        comment="令牌过期时间",
    )

    is_revoked: Mapped[int] = mapped_column(
        TINYINT(unsigned=True),
        nullable=False,
        server_default=text("0"),
        comment="是否撤销：0有效，1已撤销",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
        comment="创建时间",
    )

    user: Mapped[User] = relationship(
        back_populates="tokens",
    )

    def __repr__(self) -> str:
        return (
            f"UserToken(id={self.id!r}, "
            f"user_id={self.user_id!r}, "
            f"expires_at={self.expires_at!r}, "
            f"is_revoked={self.is_revoked!r})"
        )

