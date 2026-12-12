import json
import logging
import random
from typing import Any

import redis.asyncio as redis

from config import cache_config

logger = logging.getLogger(__name__)

CACHE_PREFIX = "toutiao:cache:v1"


def build_cache_key(*parts: object) -> str:
    return ":".join((CACHE_PREFIX, *(str(part) for part in parts)))


def jitter_ttl(base_ttl: int, minimum_ttl: int) -> int:
    if minimum_ttl > base_ttl or minimum_ttl <= 0:
        raise ValueError("minimum_ttl 必须大于 0 且不能超过 base_ttl")
    return random.randint(minimum_ttl, base_ttl)


async def delete_cache(key: str) -> bool:
    if not cache_config.cache_enabled():
        return False

    try:
        await cache_config.get_redis_client().delete(key)
        return True
    except (redis.RedisError, OSError):
        logger.warning("删除 Redis 缓存失败: %s", key, exc_info=True)
        return False


async def get_json(key: str) -> Any | None:
    if not cache_config.cache_enabled():
        return None

    try:
        raw = await cache_config.get_redis_client().get(key)
        if raw is None:
            return None
        return json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("Redis 缓存 JSON 损坏: %s", key)
        await delete_cache(key)
        return None
    except (redis.RedisError, OSError):
        logger.warning("读取 Redis 缓存失败: %s", key, exc_info=True)
        return None


async def set_json(key: str, value: Any, ttl: int) -> bool:
    if not cache_config.cache_enabled():
        return False

    try:
        payload = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        await cache_config.get_redis_client().setex(key, ttl, payload)
        return True
    except (TypeError, ValueError, redis.RedisError, OSError):
        logger.warning("写入 Redis 缓存失败: %s", key, exc_info=True)
        return False
