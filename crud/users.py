import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from models.users import User, UserToken
from schemas.users import (
    UserAuthData,
    UserInfoTResponse,
    UserInfoUpdate,
    UserPasswordUpdate,
    UserRequest,
)
from utils.security import hash_password, verify_password

# 检查用户名是否存在


async def check_username_exists(db: AsyncSession, username: str) -> bool:
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    return user is not None


# 创建用户
async def create_user(db: AsyncSession, user_data: UserRequest):
    # 密码加密
    hashed_password = hash_password(user_data.password)
    user = User(username=user_data.username, password_hash=hashed_password)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


# 生成Token
async def create_token(db: AsyncSession, user_id: int) -> str:
    # 生成随机令牌
    token_hex = secrets.token_hex(32)

    # 计算令牌的过期时间，这里设置为2小时后过期
    # timezone.utc 表示使用 UTC 时区，确保时间的统一性和可预测性。
    # timedelta(hours=2) 表示一个时间间隔，表示2小时。
    expires_at = (datetime.now(timezone.utc) + timedelta(hours=2)).replace(tzinfo=None)

    # 查询用户是否已经有一个令牌
    result = await db.execute(select(UserToken).where(UserToken.user_id == user_id))
    user_token = result.scalar_one_or_none()
    if user_token:
        # 如果用户已经有一个令牌，更新令牌和过期时间
        user_token.token = token_hex
        user_token.expires_at = expires_at
        user_token.is_revoked = 0
    else:
        # 如果用户没有令牌，创建一个新的令牌记录
        user_token = UserToken(user_id=user_id, token=token_hex, expires_at=expires_at)
        db.add(user_token)
    await db.commit()

    return token_hex


# 登录函数
async def login_user(user_data: UserRequest, db: AsyncSession):
    user = await db.execute(select(User).where(User.username == user_data.username))
    user = user.scalar_one_or_none()

    # 验证密码
    if user is None or not verify_password(
        user_data.password, user.password_hash
    ):  # 要先验证用户再验证密码，否则如果用户不存在，user.password_hash会报错
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    if not user.status:  # 如果用户被禁用，status为0
        raise HTTPException(status_code=401, detail="用户被禁用")

    # 返回登录信息
    user_info = UserInfoTResponse.model_validate(user)
    token = await create_token(db, user.id)
    response_data = UserAuthData(user_info=user_info, token=token)
    return response_data


# 根据 Token 查询用户，同时校验过期时间、撤销状态和用户状态。
async def get_user_by_token(
    db: AsyncSession,
    token: str,
) -> User:
    # MySQL DATETIME 不保存时区，因此使用不带时区标记的 UTC 时间比较。
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    # 一次关联查询同时完成 Token 和用户校验，减少数据库交互次数。
    result = await db.execute(
        select(User)
        .join(
            UserToken,
            UserToken.user_id == User.id,
        )
        .where(
            UserToken.token == token,
            UserToken.is_revoked == 0,
            UserToken.expires_at > now,
            User.status == 1,
        )
    )
    user = result.scalar_one_or_none()

    if user is None:
        # 统一提示可以避免暴露 Token 不存在、过期或被撤销的具体原因。
        raise HTTPException(
            status_code=401,
            detail="访问令牌无效或已过期",
        )

    return user


# 更新用户信息
async def update_user_info(
    user_data: UserInfoUpdate,
    user: User,
    db: AsyncSession,
) -> User:
    # 提取实际传来的字段(前端可能只传送部分字段)
    update_data = user_data.model_dump(exclude_unset=True)

    # 更新用户信息
    for field, value in update_data.items():
        # setattr() 函数用于动态地设置对象的属性值。它接受三个参数：
        # 1. 对象：这里是 user，表示要修改的用户对象。
        # 2. 属性名：这里是 field，表示要修改的属性名称。
        # 3. 属性值：这里是 value，表示要设置的新值。
        setattr(user, field, value)

    await db.commit()
    await db.refresh(user)

    return user


# 撤销 token
async def remove_token(
    token: str,
    user: User,
    db: AsyncSession,
) -> None:
    # 撤销用户 token
    await db.execute(
        update(UserToken)
        .where(
            UserToken.user_id == user.id,
            UserToken.token == token,
        )
        .values(is_revoked=1)
    )
    await db.commit()


# 修改密码
async def update_password(
    password_data: UserPasswordUpdate,
    user: User,
    db: AsyncSession,
) -> None:
    # 验证旧密码
    is_valid = verify_password(password_data.old_password, user.password_hash)
    if not is_valid:
        raise HTTPException(status_code=400, detail="旧密码错误")

    # 确认密码已由请求模型校验，这里只生成一次新密码哈希。
    user.password_hash = hash_password(password_data.new_password)

    # 修改密码属于敏感操作，撤销该用户现有的所有 Token，要求重新登录。
    await db.execute(
        update(UserToken).where(UserToken.user_id == user.id).values(is_revoked=1)
    )
    # 密码更新和 Token 撤销在同一个事务中提交，避免只完成其中一项。
    await db.commit()
