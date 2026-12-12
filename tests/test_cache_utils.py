import importlib
import json
import os
import unittest
from unittest.mock import AsyncMock, patch

from config import cache_config


class CacheConfigurationTests(unittest.IsolatedAsyncioTestCase):
    def test_cache_configuration_comes_from_environment(self):
        environment = {
            "CACHE_ENABLED": "false",
            "REDIS_URL": "redis://cache.example:6380/2",
            "REDIS_CONNECT_TIMEOUT": "0.5",
            "REDIS_SOCKET_TIMEOUT": "0.75",
            "CACHE_TTL_CATEGORIES": "1200",
            "CACHE_TTL_NEWS_LIST": "240",
            "CACHE_TTL_RELATED_NEWS": "45",
            "CACHE_TTL_EMPTY": "20",
        }

        try:
            with patch.dict(os.environ, environment, clear=False):
                reloaded = importlib.reload(cache_config)

            self.assertFalse(reloaded.cache_enabled())
            self.assertEqual(reloaded.CACHE_TTL_CATEGORIES, 1200)
            self.assertEqual(reloaded.CACHE_TTL_NEWS_LIST, 240)
            self.assertEqual(reloaded.CACHE_TTL_RELATED_NEWS, 45)
            self.assertEqual(reloaded.CACHE_TTL_EMPTY, 20)
        finally:
            importlib.reload(cache_config)

    async def test_failed_health_check_does_not_raise(self):
        client = AsyncMock()
        client.ping.side_effect = OSError("redis unavailable")

        with (
            patch.object(cache_config, "cache_enabled", return_value=True),
            patch.object(cache_config, "get_redis_client", return_value=client),
        ):
            self.assertFalse(await cache_config.check_cache_connection())


class CacheUtilityTests(unittest.IsolatedAsyncioTestCase):
    def test_build_cache_key_uses_versioned_prefix(self):
        from utils import cache

        self.assertEqual(
            cache.build_cache_key("news", "list", "category", 3, "page", 2),
            "toutiao:cache:v1:news:list:category:3:page:2",
        )

    def test_jitter_never_exceeds_base_or_minimum(self):
        from utils import cache

        with patch("utils.cache.random.randint", return_value=275):
            self.assertEqual(cache.jitter_ttl(300, 270), 275)

    async def test_get_json_returns_cached_empty_list(self):
        from utils import cache

        client = AsyncMock()
        client.get.return_value = "[]"
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(
                cache.cache_config,
                "get_redis_client",
                return_value=client,
            ),
        ):
            self.assertEqual(await cache.get_json("key"), [])

    async def test_get_json_failure_returns_none(self):
        from utils import cache

        client = AsyncMock()
        client.get.side_effect = OSError("down")
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(
                cache.cache_config,
                "get_redis_client",
                return_value=client,
            ),
        ):
            self.assertIsNone(await cache.get_json("key"))

    async def test_invalid_json_is_deleted_and_returns_none(self):
        from utils import cache

        client = AsyncMock()
        client.get.return_value = "{invalid"
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(
                cache.cache_config,
                "get_redis_client",
                return_value=client,
            ),
        ):
            self.assertIsNone(await cache.get_json("key"))
        client.delete.assert_awaited_once_with("key")

    async def test_set_json_uses_setex(self):
        from utils import cache

        client = AsyncMock()
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(
                cache.cache_config,
                "get_redis_client",
                return_value=client,
            ),
        ):
            self.assertTrue(await cache.set_json("key", {"items": []}, 30))
        client.setex.assert_awaited_once()
        args = client.setex.await_args.args
        self.assertEqual(args[:2], ("key", 30))
        self.assertEqual(json.loads(args[2]), {"items": []})


class CacheLifespanTests(unittest.IsolatedAsyncioTestCase):
    async def test_lifespan_checks_and_closes_cache(self):
        from main import lifespan

        with (
            patch(
                "main.cache_config.check_cache_connection",
                AsyncMock(return_value=False),
            ) as check,
            patch("main.cache_config.close_cache", AsyncMock()) as close,
        ):
            async with lifespan(None):
                check.assert_awaited_once()
            close.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
