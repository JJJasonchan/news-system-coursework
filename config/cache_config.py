import logging
import os
from typing import Any

import redis.asyncio as redis
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0")
REDIS_CONNECT_TIMEOUT = float(os.getenv("REDIS_CONNECT_TIMEOUT", "1"))
REDIS_SOCKET_TIMEOUT = float(os.getenv("REDIS_SOCKET_TIMEOUT", "1"))
CACHE_ENABLED = os.getenv("CACHE_ENABLED", "true").lower() == "true"

CACHE_TTL_CATEGORIES = int(os.getenv("CACHE_TTL_CATEGORIES", "1800"))
CACHE_TTL_NEWS_LIST = int(os.getenv("CACHE_TTL_NEWS_LIST", "300"))
CACHE_TTL_RELATED_NEWS = int(os.getenv("CACHE_TTL_RELATED_NEWS", "60"))
CACHE_TTL_EMPTY = int(os.getenv("CACHE_TTL_EMPTY", "30"))

redis_client = redis.from_url(
    REDIS_URL,
    decode_responses=True,
    socket_connect_timeout=REDIS_CONNECT_TIMEOUT,
    socket_timeout=REDIS_SOCKET_TIMEOUT,
)


def cache_enabled() -> bool:
    return CACHE_ENABLED


def get_redis_client() -> redis.Redis:
    return redis_client


async def check_cache_connection() -> bool:
    if not cache_enabled():
        return False

    try:
        await get_redis_client().ping()
        return True
    except (redis.RedisError, OSError):
        logger.warning("Redis 健康检查失败，应用将回退到 MySQL", exc_info=True)
        return False


async def close_cache() -> None:
    try:
        await get_redis_client().aclose()
    except (redis.RedisError, OSError):
        logger.warning("关闭 Redis 客户端失败", exc_info=True)


# 兼容现有缓存原型；新业务统一使用 utils.cache。
async def get_cache(key: str):
    from utils.cache import get_json

    return await get_json(key)


async def get_cache_list(key: str):
    from utils.cache import get_json

    return await get_json(key)


async def set_cache(key: str, value: Any, expire: int = 3600):
    from utils.cache import set_json

    return await set_json(key, value, expire)
