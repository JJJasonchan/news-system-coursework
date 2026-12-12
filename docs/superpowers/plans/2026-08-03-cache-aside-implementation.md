# 新闻查询旁路缓存 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为分类列表、新闻分页列表和相关新闻增加可降级的 Redis Cache-Aside，并保持现有 API 契约和新闻详情浏览量副作用不变。

**Architecture:** `config/cache_config.py` 管理异步 Redis 客户端和生命周期，`utils/cache.py` 提供与业务无关的 JSON 缓存操作，`crud/news.py` 负责三个查询的键、TTL、Schema 校验和 MySQL 回退。缓存只保存 JSON 业务数据；Redis 失败不阻断请求。

**Tech Stack:** Python 3.13、FastAPI 0.139.2、Pydantic 2.12.4、SQLAlchemy 2.0.51、MySQL/aiomysql 0.3.2、redis-py asyncio 5.2.1、unittest。

## Global Constraints

- 只缓存启用分类、已发布新闻和已发布相关新闻。
- 分类排序保持 `sort_order ASC, id ASC`。
- 新闻列表排序保持 `is_top DESC, publish_time DESC, id DESC`。
- 相关新闻排序保持 `view_count DESC, publish_time DESC`。
- 新闻详情整体不得缓存，`GET /api/news/detail` 每次仍增加浏览量。
- Redis 读取或写入失败必须降级到 MySQL，不改变 HTTP 成功响应结构。
- 缓存使用 JSON，不使用 Pickle，不保存 ORM 会话状态。
- 分类基础 TTL 为 1800 秒，新闻列表为 300 秒，相关新闻为 60 秒，空结果为 30 秒。
- 正常 TTL 只允许向下抖动：分类 1620～1800 秒、新闻列表 270～300 秒、相关新闻 50～60 秒。
- 缓存键前缀固定为 `toutiao:cache:v1`。
- 自动化测试不得依赖真实 Redis 或真实 MySQL。
- 真实 Redis 密码不得写入源码、`.env.example`、测试或日志。
- 当前目录不是 Git 仓库，不能执行计划模板中的提交步骤；每个任务以独立测试通过作为检查点。
- `Cache/news_cache.py` 和 `crud/news_cache.py` 是当前未完成原型，本计划不删除用户文件；业务路由停止引用该原型。

---

## File Map

- Modify: `config/cache_config.py` — 环境变量、异步 Redis 客户端、健康检查和关闭。
- Create: `utils/cache.py` — JSON 缓存读写、删除、键构造和 TTL 抖动。
- Modify: `crud/news.py` — 三个新闻查询的 Cache-Aside。
- Modify: `routers/news.py` — 分类参数约束，统一调用 `crud.news`。
- Modify: `main.py` — 使用 FastAPI lifespan 管理 Redis。
- Modify: `schemas/news.py` — 增加内部新闻列表缓存载荷 Schema。
- Modify: `.env.example` — 增加非敏感 Redis 与 TTL 示例配置。
- Create: `requirements.txt` — 记录当前直接依赖和 Redis 客户端版本。
- Create: `tests/test_cache_utils.py` — 通用缓存工具测试。
- Create: `tests/test_news_cache.py` — 三类查询的缓存命中、未命中、降级和键隔离测试。
- Modify: `tests/test_priority_fixes.py` — 测试进程默认禁用真实 Redis，并扩充契约检查。

---

### Task 1: 可复现依赖与 Redis 基础配置

**Files:**
- Create: `requirements.txt`
- Modify: `.env.example`
- Modify: `config/cache_config.py`
- Test: `tests/test_cache_utils.py`

**Interfaces:**
- Produces: `cache_config.cache_enabled() -> bool`
- Produces: `cache_config.get_redis_client() -> redis.Redis`
- Produces: `cache_config.check_cache_connection() -> bool`
- Produces: `cache_config.close_cache() -> None`
- Produces constants: `CACHE_TTL_CATEGORIES`, `CACHE_TTL_NEWS_LIST`, `CACHE_TTL_RELATED_NEWS`, `CACHE_TTL_EMPTY`

- [ ] **Step 1: 创建基础配置失败测试**

在 `tests/test_cache_utils.py` 写入：

```python
import importlib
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
```

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
./.venv/bin/python -m unittest tests.test_cache_utils.CacheConfigurationTests -v
```

Expected: FAIL，提示缺少 `cache_enabled`、`get_redis_client` 或 TTL 常量。

- [ ] **Step 3: 重写 Redis 配置**

将 `config/cache_config.py` 收敛为环境配置和客户端生命周期，核心实现为：

```python
import logging
import os

import redis.asyncio as redis
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0")
REDIS_CONNECT_TIMEOUT = float(os.getenv("REDIS_CONNECT_TIMEOUT", "1"))
REDIS_SOCKET_TIMEOUT = float(os.getenv("REDIS_SOCKET_TIMEOUT", "1"))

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
    return os.getenv("CACHE_ENABLED", "true").lower() == "true"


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
```

后续业务统一使用 `utils/cache.py`。为避免当前原型 `Cache/news_cache.py` 立即失去导入目标，暂时保留旧入口；使用延迟导入避免 `config.cache_config` 与 `utils.cache` 循环导入：

```python
async def get_cache(key: str):
    from utils.cache import get_json

    return await get_json(key)


async def get_cache_list(key: str):
    from utils.cache import get_json

    return await get_json(key)


async def set_cache(key: str, value, expire: int = 3600):
    from utils.cache import set_json

    return await set_json(key, value, expire)
```

兼容入口不得继续保留独立的 JSON 和异常处理实现。

- [ ] **Step 4: 记录依赖和示例环境变量**

创建 `requirements.txt`：

```text
aiomysql==0.3.2
fastapi==0.139.2
httpx==0.28.1
pwdlib[argon2]==0.3.0
python-dotenv==1.2.2
redis==5.2.1
SQLAlchemy==2.0.51
uvicorn==0.51.0
```

在 `.env.example` 增加：

```env
CACHE_ENABLED=true
REDIS_URL=redis://127.0.0.1:6379/0
REDIS_CONNECT_TIMEOUT=1
REDIS_SOCKET_TIMEOUT=1
CACHE_TTL_CATEGORIES=1800
CACHE_TTL_NEWS_LIST=300
CACHE_TTL_RELATED_NEWS=60
CACHE_TTL_EMPTY=30
```

- [ ] **Step 5: 运行配置测试**

Run:

```bash
./.venv/bin/python -m unittest tests.test_cache_utils.CacheConfigurationTests -v
```

Expected: PASS，健康检查异常被吞掉并返回 `False`。

---

### Task 2: 通用 JSON 缓存工具

**Files:**
- Create: `utils/cache.py`
- Modify: `tests/test_cache_utils.py`

**Interfaces:**
- Consumes: `config.cache_config.cache_enabled()`、`get_redis_client()`
- Produces: `build_cache_key(*parts: object) -> str`
- Produces: `jitter_ttl(base_ttl: int, minimum_ttl: int) -> int`
- Produces: `get_json(key: str) -> Any | None`
- Produces: `set_json(key: str, value: Any, ttl: int) -> bool`
- Produces: `delete_cache(key: str) -> bool`

- [ ] **Step 1: 写入缓存工具失败测试**

在 `tests/test_cache_utils.py` 增加使用 `AsyncMock` Redis 客户端的测试：

```python
import json

from utils import cache


class CacheUtilityTests(unittest.IsolatedAsyncioTestCase):
    def test_build_cache_key_uses_versioned_prefix(self):
        self.assertEqual(
            cache.build_cache_key("news", "list", "category", 3, "page", 2),
            "toutiao:cache:v1:news:list:category:3:page:2",
        )

    def test_jitter_never_exceeds_base_or_minimum(self):
        with patch("utils.cache.random.randint", return_value=275):
            self.assertEqual(cache.jitter_ttl(300, 270), 275)

    async def test_get_json_returns_cached_empty_list(self):
        client = AsyncMock()
        client.get.return_value = "[]"
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(cache.cache_config, "get_redis_client", return_value=client),
        ):
            self.assertEqual(await cache.get_json("key"), [])

    async def test_get_json_failure_returns_none(self):
        client = AsyncMock()
        client.get.side_effect = OSError("down")
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(cache.cache_config, "get_redis_client", return_value=client),
        ):
            self.assertIsNone(await cache.get_json("key"))

    async def test_invalid_json_is_deleted_and_returns_none(self):
        client = AsyncMock()
        client.get.return_value = "{invalid"
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(cache.cache_config, "get_redis_client", return_value=client),
        ):
            self.assertIsNone(await cache.get_json("key"))
        client.delete.assert_awaited_once_with("key")

    async def test_set_json_uses_setex(self):
        client = AsyncMock()
        with (
            patch.object(cache.cache_config, "cache_enabled", return_value=True),
            patch.object(cache.cache_config, "get_redis_client", return_value=client),
        ):
            self.assertTrue(await cache.set_json("key", {"items": []}, 30))
        client.setex.assert_awaited_once()
        args = client.setex.await_args.args
        self.assertEqual(args[:2], ("key", 30))
        self.assertEqual(json.loads(args[2]), {"items": []})
```

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
./.venv/bin/python -m unittest tests.test_cache_utils.CacheUtilityTests -v
```

Expected: FAIL，提示 `utils.cache` 不存在。

- [ ] **Step 3: 实现通用缓存工具**

创建 `utils/cache.py`：

```python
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
```

- [ ] **Step 4: 运行缓存工具测试**

Run:

```bash
./.venv/bin/python -m unittest tests.test_cache_utils -v
```

Expected: PASS。

---

### Task 3: 分类列表 Cache-Aside

**Files:**
- Modify: `crud/news.py`
- Modify: `routers/news.py`
- Create: `tests/test_news_cache.py`
- Modify: `tests/test_priority_fixes.py`

**Interfaces:**
- Consumes: `get_json()`、`set_json()`、`delete_cache()`、`build_cache_key()`、`jitter_ttl()`
- Preserves: `get_categories(db, skip=0, limit=100) -> list[dict[str, Any]]`

- [ ] **Step 1: 让测试进程禁用真实 Redis**

在 `tests/test_priority_fixes.py` 的其他环境变量设置之前增加：

```python
os.environ.setdefault("CACHE_ENABLED", "false")
```

这保证已有 SQL 单元测试不连接本地 Redis；缓存专项测试通过 mock 显式覆盖缓存函数。

- [ ] **Step 2: 写入分类缓存失败测试**

创建 `tests/test_news_cache.py`，复用最小结果对象，并覆盖：

```python
import os
import unittest
from datetime import datetime
from unittest.mock import AsyncMock, patch

os.environ.setdefault("CACHE_ENABLED", "false")

from crud import news as news_crud
from models.news import Category, News
from schemas.news import NewsListItemResponse


class _ScalarListResult:
    def __init__(self, values):
        self._values = values

    def scalars(self):
        return self

    def all(self):
        return self._values


class _ScalarOneResult:
    def __init__(self, value):
        self._value = value

    def scalar_one(self):
        return self._value


class _RecordingSession:
    def __init__(self, results):
        self._results = iter(results)
        self.statements = []

    async def execute(self, statement):
        self.statements.append(statement)
        return next(self._results)


class CategoryCacheTests(unittest.IsolatedAsyncioTestCase):
    async def test_category_cache_hit_skips_mysql(self):
        session = _RecordingSession([])
        cached = [{"id": 1, "name": "推荐", "sortOrder": 0}]

        with patch.object(news_crud, "get_json", AsyncMock(return_value=cached)):
            result = await news_crud.get_categories(session, skip=0, limit=100)

        self.assertEqual(result, cached)
        self.assertEqual(session.statements, [])

    async def test_category_cache_miss_queries_mysql_and_writes_cache(self):
        category = Category(id=1, name="推荐", sort_order=0, status=1)
        session = _RecordingSession([_ScalarListResult([category])])
        setter = AsyncMock(return_value=True)

        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(news_crud, "set_json", setter),
            patch.object(news_crud, "jitter_ttl", return_value=1700),
        ):
            result = await news_crud.get_categories(session, skip=0, limit=100)

        self.assertEqual(result[0]["sortOrder"], 0)
        setter.assert_awaited_once_with(
            "toutiao:cache:v1:category:list:skip:0:limit:100",
            result,
            1700,
        )

    async def test_empty_categories_use_short_ttl(self):
        session = _RecordingSession([_ScalarListResult([])])
        setter = AsyncMock(return_value=True)
        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(news_crud, "set_json", setter),
        ):
            result = await news_crud.get_categories(session)
        self.assertEqual(result, [])
        self.assertEqual(setter.await_args.args[2], 30)
```

- [ ] **Step 3: 运行分类缓存测试确认失败**

Run:

```bash
./.venv/bin/python -m unittest tests.test_news_cache.CategoryCacheTests -v
```

Expected: FAIL，当前 `crud/news.py` 没有缓存接口和 JSON Schema 转换。

- [ ] **Step 4: 在 `crud/news.py` 实现分类缓存**

增加依赖：

```python
import logging

from pydantic import TypeAdapter, ValidationError

from config import cache_config
from schemas.news import CategoryResponse, NewsListItemResponse
from utils.cache import build_cache_key, delete_cache, get_json, jitter_ttl, set_json

logger = logging.getLogger(__name__)
category_list_adapter = TypeAdapter(list[CategoryResponse])
news_list_adapter = TypeAdapter(list[NewsListItemResponse])
```

将分类函数改为：

```python
async def get_categories(db: AsyncSession, skip: int = 0, limit: int = 100):
    key = build_cache_key("category", "list", "skip", skip, "limit", limit)
    cached = await get_json(key)
    if cached is not None:
        try:
            items = category_list_adapter.validate_python(cached)
            return [item.model_dump(mode="json", by_alias=True) for item in items]
        except ValidationError:
            logger.warning("分类列表缓存结构无效: %s", key)
            await delete_cache(key)

    result = await db.execute(
        select(Category)
        .where(Category.status == 1)
        .order_by(Category.sort_order.asc(), Category.id.asc())
        .offset(skip)
        .limit(limit)
    )
    categories = result.scalars().all()
    items = [
        CategoryResponse.model_validate(category).model_dump(
            mode="json", by_alias=True
        )
        for category in categories
    ]
    ttl = (
        cache_config.CACHE_TTL_EMPTY
        if not items
        else jitter_ttl(
            cache_config.CACHE_TTL_CATEGORIES,
            max(1, int(cache_config.CACHE_TTL_CATEGORIES * 0.9)),
        )
    )
    await set_json(key, items, ttl)
    return items
```

- [ ] **Step 5: 将分类路由统一接回 `crud.news` 并限制参数**

修改 `routers/news.py`：

```python
from crud import news


async def get_news_categories(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=100),
    db: AsyncSession = Depends(db_config.get_db),
):
    categories = await news.get_categories(db=db, skip=skip, limit=limit)
```

移除 `from crud import news, news_cache` 中的 `news_cache` 引用。保留原型文件，不删除。

- [ ] **Step 6: 运行分类缓存和现有查询测试**

Run:

```bash
./.venv/bin/python -m unittest tests.test_news_cache.CategoryCacheTests tests.test_priority_fixes.NewsQueryTests -v
```

Expected: PASS。

---

### Task 4: 新闻分页列表 Cache-Aside

**Files:**
- Modify: `schemas/news.py`
- Modify: `crud/news.py`
- Modify: `tests/test_news_cache.py`

**Interfaces:**
- Produces: `NewsListCachePayload`
- Preserves: `get_news_list(...) -> tuple[list[dict[str, Any]], int, bool]`
- Cache payload: `{"items": [...], "total": int, "hasMore": bool}`

- [ ] **Step 1: 写入新闻列表缓存失败测试**

在 `tests/test_news_cache.py` 增加新闻构造函数和测试：

```python
def _news(news_id: int, *, view_count: int = 0) -> News:
    return News(
        id=news_id,
        category_id=3,
        title=f"新闻{news_id}",
        summary="摘要",
        content="<p>正文</p>",
        cover_image_url=None,
        author="作者",
        source_name="来源",
        source_url=None,
        publish_time=datetime(2026, 8, 3, 10, 0, 0),
        status=1,
        is_top=0,
        view_count=view_count,
        like_count=0,
        favorite_count=0,
    )


class NewsListCacheTests(unittest.IsolatedAsyncioTestCase):
    async def test_news_list_cache_hit_skips_list_and_count_queries(self):
        session = _RecordingSession([])
        cached = {
            "items": [
                {
                    "id": 1,
                    "categoryId": 3,
                    "title": "新闻1",
                    "summary": "摘要",
                    "coverImageUrl": None,
                    "author": "作者",
                    "sourceName": "来源",
                    "publishTime": "2026-08-03T10:00:00",
                    "isTop": 0,
                    "viewCount": 5,
                    "likeCount": 0,
                    "favoriteCount": 0,
                }
            ],
            "total": 11,
            "hasMore": True,
        }
        with patch.object(news_crud, "get_json", AsyncMock(return_value=cached)):
            items, total, has_more = await news_crud.get_news_list(
                session, category_id=3, page=1, page_size=10
            )
        self.assertEqual((total, has_more), (11, True))
        self.assertEqual(items[0]["categoryId"], 3)
        self.assertEqual(session.statements, [])

    async def test_news_list_cache_miss_writes_complete_page(self):
        session = _RecordingSession(
            [_ScalarListResult([_news(1)]), _ScalarOneResult(1)]
        )
        setter = AsyncMock(return_value=True)
        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(news_crud, "set_json", setter),
            patch.object(news_crud, "jitter_ttl", return_value=285),
        ):
            items, total, has_more = await news_crud.get_news_list(
                session, category_id=3, page=1, page_size=10
            )
        payload = setter.await_args.args[1]
        self.assertEqual(setter.await_args.args[0],
            "toutiao:cache:v1:news:list:category:3:page:1:size:10")
        self.assertEqual(payload["items"], items)
        self.assertEqual(payload["total"], total)
        self.assertEqual(payload["hasMore"], has_more)
        self.assertEqual(setter.await_args.args[2], 285)
```

- [ ] **Step 2: 运行新闻列表缓存测试确认失败**

Run:

```bash
./.venv/bin/python -m unittest tests.test_news_cache.NewsListCacheTests -v
```

Expected: FAIL，当前列表始终查询 MySQL。

- [ ] **Step 3: 增加缓存载荷 Schema**

在 `schemas/news.py` 增加：

```python
class NewsListCachePayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    items: list[NewsListItemResponse]
    total: int
    has_more: bool = Field(alias="hasMore")
```

- [ ] **Step 4: 实现新闻列表缓存**

在 `crud/news.py` 中导入 `NewsListCachePayload`，并将 `get_news_list()` 改为：

```python
async def get_news_list(
    db: AsyncSession,
    category_id: int,
    page: int = 1,
    page_size: int = 10,
):
    key = build_cache_key(
        "news", "list", "category", category_id, "page", page, "size", page_size
    )
    cached = await get_json(key)
    if cached is not None:
        try:
            payload = NewsListCachePayload.model_validate(cached)
            items = [
                item.model_dump(mode="json", by_alias=True)
                for item in payload.items
            ]
            return items, payload.total, payload.has_more
        except ValidationError:
            logger.warning("新闻列表缓存结构无效: %s", key)
            await delete_cache(key)

    offset = (page - 1) * page_size
    result = await db.execute(
        select(News)
        .where(News.category_id == category_id, News.status == 1)
        .order_by(News.is_top.desc(), News.publish_time.desc(), News.id.desc())
        .offset(offset)
        .limit(page_size)
    )
    news_rows = result.scalars().all()
    total = await get_news_count(db=db, category_id=category_id)
    has_more = offset + page_size < total
    items = [
        NewsListItemResponse.model_validate(row).model_dump(
            mode="json", by_alias=True
        )
        for row in news_rows
    ]
    payload = {"items": items, "total": total, "hasMore": has_more}
    ttl = (
        cache_config.CACHE_TTL_EMPTY
        if not items
        else jitter_ttl(
            cache_config.CACHE_TTL_NEWS_LIST,
            max(1, int(cache_config.CACHE_TTL_NEWS_LIST * 0.9)),
        )
    )
    await set_json(key, payload, ttl)
    return items, total, has_more
```

- [ ] **Step 5: 运行新闻列表专项和 SQL 规则测试**

Run:

```bash
./.venv/bin/python -m unittest tests.test_news_cache.NewsListCacheTests tests.test_priority_fixes.NewsQueryTests -v
```

Expected: PASS，未命中仍执行两条 SQL，命中执行零条 SQL。

---

### Task 5: 相关新闻候选缓存

**Files:**
- Modify: `crud/news.py`
- Modify: `tests/test_news_cache.py`

**Interfaces:**
- Preserves: `get_related_news(db, category_id, news_id, limit=5) -> list[dict[str, Any]]`
- Cache key: `toutiao:cache:v1:news:related:category:{category_id}:size:{limit + 1}`

- [ ] **Step 1: 写入相关新闻缓存失败测试**

在 `tests/test_news_cache.py` 增加：

```python
class RelatedNewsCacheTests(unittest.IsolatedAsyncioTestCase):
    async def test_related_cache_hit_excludes_current_news(self):
        cached = [
            (
                NewsListItemResponse.model_validate(
                    _news(news_id, view_count=20-news_id)
                ).model_dump(mode="json", by_alias=True)
            )
            for news_id in range(1, 7)
        ]
        session = _RecordingSession([])
        with patch.object(news_crud, "get_json", AsyncMock(return_value=cached)):
            result = await news_crud.get_related_news(
                session, category_id=3, news_id=2, limit=5
            )
        self.assertEqual(len(result), 5)
        self.assertNotIn(2, {item["id"] for item in result})
        self.assertEqual(session.statements, [])

    async def test_related_cache_miss_queries_limit_plus_one_candidates(self):
        rows = [_news(news_id, view_count=20-news_id) for news_id in range(1, 7)]
        session = _RecordingSession([_ScalarListResult(rows)])
        setter = AsyncMock(return_value=True)
        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(news_crud, "set_json", setter),
            patch.object(news_crud, "jitter_ttl", return_value=55),
        ):
            result = await news_crud.get_related_news(
                session, category_id=3, news_id=2, limit=5
            )
        self.assertEqual(len(result), 5)
        self.assertEqual(
            setter.await_args.args[0],
            "toutiao:cache:v1:news:related:category:3:size:6",
        )
        self.assertEqual(len(setter.await_args.args[1]), 6)
        self.assertEqual(setter.await_args.args[2], 55)
```

同时通过 MySQL 方言编译查询，断言：

```python
from sqlalchemy.dialects import mysql


def _compiled_sql(statement) -> str:
    return str(
        statement.compile(
            dialect=mysql.dialect(),
            compile_kwargs={"literal_binds": True},
        )
    )


sql = _compiled_sql(session.statements[0])
self.assertIn("LIMIT 6", sql)
self.assertNotIn("news.id != 2", sql)
```

- [ ] **Step 2: 运行相关新闻缓存测试确认失败**

Run:

```bash
./.venv/bin/python -m unittest tests.test_news_cache.RelatedNewsCacheTests -v
```

Expected: FAIL，当前查询按 `news_id` 排除且没有缓存。

- [ ] **Step 3: 实现分类候选缓存**

将 `get_related_news()` 改为：

```python
async def get_related_news(
    db: AsyncSession,
    category_id: int,
    news_id: int,
    limit: int = 5,
):
    candidate_size = limit + 1
    key = build_cache_key(
        "news", "related", "category", category_id, "size", candidate_size
    )
    cached = await get_json(key)
    candidates = None
    if cached is not None:
        try:
            validated = news_list_adapter.validate_python(cached)
            candidates = [
                item.model_dump(mode="json", by_alias=True) for item in validated
            ]
        except ValidationError:
            logger.warning("相关新闻缓存结构无效: %s", key)
            await delete_cache(key)

    if candidates is None:
        result = await db.execute(
            select(News)
            .where(News.category_id == category_id, News.status == 1)
            .order_by(News.view_count.desc(), News.publish_time.desc())
            .limit(candidate_size)
        )
        rows = result.scalars().all()
        candidates = [
            NewsListItemResponse.model_validate(row).model_dump(
                mode="json", by_alias=True
            )
            for row in rows
        ]
        ttl = (
            cache_config.CACHE_TTL_EMPTY
            if not candidates
            else jitter_ttl(
                cache_config.CACHE_TTL_RELATED_NEWS,
                max(1, int(cache_config.CACHE_TTL_RELATED_NEWS * 5 / 6)),
            )
        )
        await set_json(key, candidates, ttl)

    return [item for item in candidates if item["id"] != news_id][:limit]
```

- [ ] **Step 4: 运行相关新闻和详情副作用测试**

Run:

```bash
./.venv/bin/python -m unittest tests.test_news_cache.RelatedNewsCacheTests tests.test_priority_fixes.ApiContractTests.test_news_detail_uses_stable_english_keys -v
```

Expected: PASS，详情路由仍调用 `increment_news_views()`。

---

### Task 6: FastAPI 生命周期与接口契约

**Files:**
- Modify: `main.py`
- Modify: `tests/test_cache_utils.py`
- Modify: `tests/test_priority_fixes.py`

**Interfaces:**
- Consumes: `cache_config.check_cache_connection()`、`cache_config.close_cache()`
- Produces: `lifespan(app: FastAPI)` async context manager

- [ ] **Step 1: 写入生命周期失败测试**

在 `tests/test_cache_utils.py` 增加：

```python
from main import lifespan


class CacheLifespanTests(unittest.IsolatedAsyncioTestCase):
    async def test_lifespan_checks_and_closes_cache(self):
        with (
            patch("main.cache_config.check_cache_connection", AsyncMock(return_value=False)) as check,
            patch("main.cache_config.close_cache", AsyncMock()) as close,
        ):
            async with lifespan(None):
                check.assert_awaited_once()
            close.assert_awaited_once()
```

在 `tests/test_priority_fixes.py` 的参数契约测试中增加分类接口约束断言：

```python
category_parameters = {
    parameter["name"]: parameter["schema"]
    for parameter in schema["paths"]["/api/news/categories"]["get"]["parameters"]
}
self.assertEqual(category_parameters["skip"]["minimum"], 0)
self.assertEqual(category_parameters["limit"]["minimum"], 1)
self.assertEqual(category_parameters["limit"]["maximum"], 100)
```

- [ ] **Step 2: 运行测试确认生命周期测试失败**

Run:

```bash
./.venv/bin/python -m unittest tests.test_cache_utils.CacheLifespanTests tests.test_priority_fixes.ApiContractTests -v
```

Expected: FAIL，`main.lifespan` 尚不存在。

- [ ] **Step 3: 在 `main.py` 增加 lifespan**

```python
from contextlib import asynccontextmanager

from config import cache_config


@asynccontextmanager
async def lifespan(app: FastAPI):
    await cache_config.check_cache_connection()
    try:
        yield
    finally:
        await cache_config.close_cache()


app = FastAPI(lifespan=lifespan)
```

保持路由注册、异常处理和 CORS 配置不变。

- [ ] **Step 4: 运行生命周期与契约测试**

Run:

```bash
./.venv/bin/python -m unittest tests.test_cache_utils.CacheLifespanTests tests.test_priority_fixes.ApiContractTests -v
```

Expected: PASS。

---

### Task 7: 故障降级、损坏缓存与完整回归

**Files:**
- Modify: `tests/test_news_cache.py`

**Interfaces:**
- Verifies all public interfaces from Tasks 1–6

- [ ] **Step 1: 增加结构损坏和 Redis 故障测试**

在 `tests/test_news_cache.py` 增加：

```python
class CacheFallbackTests(unittest.IsolatedAsyncioTestCase):
    async def test_invalid_news_list_cache_is_deleted_and_rebuilt(self):
        session = _RecordingSession([_ScalarListResult([]), _ScalarOneResult(0)])
        deleter = AsyncMock(return_value=True)
        setter = AsyncMock(return_value=True)
        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value={"bad": True})),
            patch.object(news_crud, "delete_cache", deleter),
            patch.object(news_crud, "set_json", setter),
        ):
            items, total, has_more = await news_crud.get_news_list(
                session, category_id=3, page=1, page_size=10
            )
        self.assertEqual((items, total, has_more), ([], 0, False))
        deleter.assert_awaited_once()
        setter.assert_awaited_once()

    async def test_cache_write_failure_does_not_change_mysql_result(self):
        session = _RecordingSession([_ScalarListResult([]), _ScalarOneResult(0)])
        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(news_crud, "set_json", AsyncMock(return_value=False)),
        ):
            result = await news_crud.get_news_list(
                session, category_id=3, page=1, page_size=10
            )
        self.assertEqual(result, ([], 0, False))
```

通用 `get_json()` 的 Redis 读取异常已由 Task 2 验证；这里验证 CRUD 对未命中返回值的 MySQL 回退。

- [ ] **Step 2: 运行全部单元测试**

Run:

```bash
./.venv/bin/python -m unittest discover -s tests -v
```

Expected: 全部 PASS，不访问真实 Redis/MySQL。

- [ ] **Step 3: 运行静态检查**

Run:

```bash
./.venv/bin/ruff check .
```

Expected: 本次新增或修改文件无 Ruff 错误；若现有原型文件存在历史错误，单独记录且不擅自删除用户文件。

- [ ] **Step 4: 检查 OpenAPI 契约**

Run:

```bash
CACHE_ENABLED=false ./.venv/bin/python - <<'PY'
from main import app

schema = app.openapi()
for path in ("/api/news/categories", "/api/news/list", "/api/news/detail"):
    assert path in schema["paths"]
    assert schema["paths"][path]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
print("OpenAPI contract OK")
PY
```

Expected: 输出 `OpenAPI contract OK`。

- [ ] **Step 5: 检查无真实缓存依赖的降级启动**

Run:

```bash
CACHE_ENABLED=false DATABASE_URL='mysql+aiomysql://test:test@127.0.0.1:3306/news_app?charset=utf8mb4' ./.venv/bin/python -c 'from main import app; print(app.title)'
```

Expected: 正常输出应用标题且不连接 Redis。

- [ ] **Step 6: 汇总未验证项**

报告中明确说明：自动化测试验证了 mock Redis 的命中、未命中与降级；未使用真实 Redis 验证网络连接、TTL 实际倒计时和跨进程共享行为。当前无 Git 仓库，因此没有 commit 记录。
