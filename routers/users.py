from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from config import db_config
from crud import users
from models.users import User
from schemas.common import ApiResponse
from schemas.users import (
    UserAuthData,
    UserInfoTResponse,
    UserInfoUpdate,
    UserPasswordUpdate,
    UserRequest,
)
from utils.auth import get_bearer_token, get_current_user
from utils.response import success_response

router = APIRouter(prefix="/api/users", tags=["users"])


# 用户注册
@router.post("/register", response_model=ApiResponse[UserAuthData])
async def register_user(
    user_data: UserRequest, db: AsyncSession = Depends(db_config.get_db)
):
    # 检查用户名是否存在
    if await users.check_username_exists(db=db, username=user_data.username):
        raise HTTPException(status_code=400, detail="用户已存在")

    # 创建用户
    user = await users.create_user(db=db, user_data=user_data)

    # 生成Token
    token = await users.create_token(db=db, user_id=user.id)

    # 用创建完的user(orm模型)生成对应的UserInfoTResponse作为相应数据
    user_info = UserInfoTResponse.model_validate(user)
    # 把 user 数据加上 token 组合成响应的数据 data 部分
    response_data = UserAuthData(user_info=user_info, token=token)

    return success_response(message="注册成功", data=response_data)


# 用户登录
@router.post("/login", response_model=ApiResponse[UserAuthData])
async def login_user(
    user_data: UserRequest, db: AsyncSession = Depends(db_config.get_db)
):

    # 登录函数
    response_data = await users.login_user(user_data=user_data, db=db)
    return success_response(message="登录成功", data=response_data)


# 获取用户信息
# 用户登录后才能访问
# 用token验证用户身份,在依赖中获取当前用户信息
@router.get("/info", response_model=ApiResponse[UserInfoTResponse])
async def get_user_info(
    user: User = Depends(get_current_user),
):
    user_info = UserInfoTResponse.model_validate(user)

    return success_response(
        message="获取用户信息成功",
        data=user_info,
    )


# 修改当前用户信息。PATCH 表示只更新请求中提供的字段。
@router.patch("/info", response_model=ApiResponse[UserInfoTResponse])
async def update_user_info(
    user_data: UserInfoUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    updated_user = await users.update_user_info(
        user_data=user_data,
        user=user,
        db=db,
    )

    return success_response(
        message="修改用户信息成功",
        data=UserInfoTResponse.model_validate(updated_user),
    )


# 修改当前登录用户的密码。成功后现有 Token 会失效，需要重新登录。
@router.patch("/password", response_model=ApiResponse[None])
async def update_password(
    password_data: UserPasswordUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    await users.update_password(
        password_data=password_data,
        user=user,
        db=db,
    )
    return success_response(message="修改密码成功，请重新登录")


@router.post("/logout", response_model=ApiResponse[None])
async def logout_user(
    token: str = Depends(get_bearer_token),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(db_config.get_db),
):
    await users.remove_token(
        token=token,
        user=user,
        db=db,
    )
    return success_response(message="退出登录成功")
