import os
import unittest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

from sqlalchemy.dialects import mysql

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


def _compiled_sql(statement) -> str:
    return str(
        statement.compile(
            dialect=mysql.dialect(),
            compile_kwargs={"literal_binds": True},
        )
    )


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
        publish_time=datetime(2026, 8, 3, 10, 0, 0, tzinfo=timezone.utc),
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
                session,
                category_id=3,
                page=1,
                page_size=10,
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
                session,
                category_id=3,
                page=1,
                page_size=10,
            )

        payload = setter.await_args.args[1]
        self.assertEqual(
            setter.await_args.args[0],
            "toutiao:cache:v1:news:list:category:3:page:1:size:10",
        )
        self.assertEqual(payload["items"], items)
        self.assertEqual(payload["total"], total)
        self.assertEqual(payload["hasMore"], has_more)
        self.assertEqual(setter.await_args.args[2], 285)


class RelatedNewsCacheTests(unittest.IsolatedAsyncioTestCase):
    async def test_default_limit_returns_ten_and_queries_eleven_candidates(self):
        rows = [
            _news(news_id, view_count=20 - news_id)
            for news_id in range(1, 12)
        ]
        session = _RecordingSession([_ScalarListResult(rows)])
        setter = AsyncMock(return_value=True)

        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(news_crud, "set_json", setter),
            patch.object(news_crud, "jitter_ttl", return_value=55),
        ):
            result = await news_crud.get_related_news(
                session,
                category_id=3,
                news_id=2,
            )

        self.assertEqual(len(result), 10)
        self.assertNotIn(2, {item["id"] for item in result})
        self.assertEqual(
            setter.await_args.args[0],
            "toutiao:cache:v1:news:related:category:3:size:11",
        )
        self.assertEqual(len(setter.await_args.args[1]), 11)
        sql = _compiled_sql(session.statements[0])
        self.assertIn("LIMIT 11", sql)

    async def test_related_cache_hit_excludes_current_news(self):
        cached = [
            NewsListItemResponse.model_validate(
                _news(news_id, view_count=20 - news_id)
            ).model_dump(mode="json", by_alias=True)
            for news_id in range(1, 7)
        ]
        session = _RecordingSession([])

        with patch.object(news_crud, "get_json", AsyncMock(return_value=cached)):
            result = await news_crud.get_related_news(
                session,
                category_id=3,
                news_id=2,
                limit=5,
            )

        self.assertEqual(len(result), 5)
        self.assertNotIn(2, {item["id"] for item in result})
        self.assertEqual(session.statements, [])

    async def test_related_cache_miss_queries_limit_plus_one_candidates(self):
        rows = [
            _news(news_id, view_count=20 - news_id)
            for news_id in range(1, 7)
        ]
        session = _RecordingSession([_ScalarListResult(rows)])
        setter = AsyncMock(return_value=True)

        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(news_crud, "set_json", setter),
            patch.object(news_crud, "jitter_ttl", return_value=55),
        ):
            result = await news_crud.get_related_news(
                session,
                category_id=3,
                news_id=2,
                limit=5,
            )

        self.assertEqual(len(result), 5)
        self.assertEqual(
            setter.await_args.args[0],
            "toutiao:cache:v1:news:related:category:3:size:6",
        )
        self.assertEqual(len(setter.await_args.args[1]), 6)
        self.assertEqual(setter.await_args.args[2], 55)
        sql = _compiled_sql(session.statements[0])
        self.assertIn("LIMIT 6", sql)
        self.assertNotIn("news.id != 2", sql)


class CacheFallbackTests(unittest.IsolatedAsyncioTestCase):
    async def test_invalid_news_list_cache_is_deleted_and_rebuilt(self):
        session = _RecordingSession(
            [_ScalarListResult([]), _ScalarOneResult(0)]
        )
        deleter = AsyncMock(return_value=True)
        setter = AsyncMock(return_value=True)

        with (
            patch.object(
                news_crud,
                "get_json",
                AsyncMock(return_value={"bad": True}),
            ),
            patch.object(news_crud, "delete_cache", deleter),
            patch.object(news_crud, "set_json", setter),
        ):
            items, total, has_more = await news_crud.get_news_list(
                session,
                category_id=3,
                page=1,
                page_size=10,
            )

        self.assertEqual((items, total, has_more), ([], 0, False))
        deleter.assert_awaited_once()
        setter.assert_awaited_once()

    async def test_cache_write_failure_does_not_change_mysql_result(self):
        session = _RecordingSession(
            [_ScalarListResult([]), _ScalarOneResult(0)]
        )

        with (
            patch.object(news_crud, "get_json", AsyncMock(return_value=None)),
            patch.object(
                news_crud,
                "set_json",
                AsyncMock(return_value=False),
            ),
        ):
            result = await news_crud.get_news_list(
                session,
                category_id=3,
                page=1,
                page_size=10,
            )

        self.assertEqual(result, ([], 0, False))


if __name__ == "__main__":
    unittest.main()
