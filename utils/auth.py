from typing import Annotated

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from config import db_config
from crud import users
from models.users import User

# HTTPBearer 负责解析 Authorization: Bearer <token> 请求头。
# auto_error=False 便于将认证错误交给全局异常处理器统一返回。
bearer_scheme = HTTPBearer(auto_error=False)


# 从 Authorization: Bearer <token> 请求头中取出原始 Token。
# Annotated 是 Python 3.9+ 的类型注解增强功能，用于在类型注解中添加额外的元数据。
# HTTPAuthorizationCredentials 是 FastAPI 提供的一个类，用于封装从请求头中解析出的认证信息，
# 包括 scheme（认证方案）和 credentials（认证凭证）。
# 即:scheme:Bearer, credentials:<token>


def get_bearer_token(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
) -> str:
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="未提供访问令牌或请求头格式错误",
        )

    return credentials.credentials


# 根据 Token 查询并返回当前用户。
async def get_current_user(
    token: Annotated[str, Depends(get_bearer_token)],
    db: AsyncSession = Depends(db_config.get_db),
) -> User:
    return await users.get_user_by_token(
        db=db,
        token=token,
    )
