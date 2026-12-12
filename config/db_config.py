import os

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.ext.asyncio.session import AsyncSession

load_dotenv()

ASYNC_DATABASE_URL = os.getenv("DATABASE_URL")
if not ASYNC_DATABASE_URL:
    raise RuntimeError("缺少 DATABASE_URL 环境变量")

SQL_ECHO = os.getenv("SQL_ECHO", "false").lower() == "true"

# 创建异步引擎
async_engin = create_async_engine(
    ASYNC_DATABASE_URL,
    echo=SQL_ECHO,
    pool_size=10,
    max_overflow=20,
)

# 创建异步会话工厂

AsyncSessionLocal = async_sessionmaker(
    bind=async_engin,
    class_=AsyncSession,
    expire_on_commit=False,  # 会话提交后不失效
)


# 创建依赖项,获取异步会话
async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
