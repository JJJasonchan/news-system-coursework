import importlib
import os
import subprocess
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from httpx import ASGITransport, AsyncClient
from sqlalchemy.dialects import mysql

os.environ.setdefault("CACHE_ENABLED", "false")
os.environ.setdefault(
    "DATABASE_URL",
    "mysql+aiomysql://test:test@127.0.0.1:3306/news_app?charset=utf8mb4",
)

from config import db_config
from crud import news as news_crud
from main import app
from models.news import News
from routers import news as news_router
from utils.auth import get_current_user

APP_GET_DB_DEPENDENCY = db_config.get_db


class _ScalarListResult:
    def __init__(self, values):
        self._values = values

    def scalars(self):
        return self

    def all(self):
        return self._values

    def scalar_one_or_none(self):
        if not self._values:
            return None
        return self._values[0]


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


class NewsQueryTests(unittest.IsolatedAsyncioTestCase):
    async def test_categories_only_include_enabled_items_in_sort_order(self):
        session = _RecordingSession([_ScalarListResult([])])

        await news_crud.get_categories(session)

        sql = _compiled_sql(session.statements[0])
        self.assertIn("WHERE news_category.status = 1", sql)
        self.assertIn(
            "ORDER BY news_category.sort_order ASC, news_category.id ASC",
            sql,
        )

    async def test_news_list_only_includes_published_items_in_stable_order(self):
        session = _RecordingSession([_ScalarListResult([]), _ScalarOneResult(0)])

        await news_crud.get_news_list(
            session,
            category_id=3,
            page=1,
            page_size=10,
        )

        list_sql = _compiled_sql(session.statements[0])
        count_sql = _compiled_sql(session.statements[1])
        self.assertIn("news.status = 1", list_sql)
        self.assertIn(
            "ORDER BY news.is_top DESC, news.publish_time DESC, news.id DESC",
            list_sql,
        )
        self.assertIn("news.status = 1", count_sql)

    async def test_news_detail_only_returns_published_items(self):
        session = _RecordingSession([_ScalarListResult([])])

        await news_crud.get_news_detail(session, news_id=8)

        sql = _compiled_sql(session.statements[0])
        self.assertIn("news.status = 1", sql)

    async def test_related_news_only_include_published_items(self):
        session = _RecordingSession([_ScalarListResult([])])

        await news_crud.get_related_news(
            session,
            category_id=3,
            news_id=8,
        )

        sql = _compiled_sql(session.statements[0])
        self.assertIn("news.status = 1", sql)


class ApiContractTests(unittest.IsolatedAsyncioTestCase):
    async def test_news_detail_uses_stable_english_keys(self):
        item = News(
            id=1,
            category_id=2,
            title="标题",
            summary="摘要",
            content="<p>正文</p>",
            cover_image_url=None,
            author="作者",
            source_name="来源",
            source_url=None,
            publish_time=datetime(2026, 8, 3, 10, 0, 0, tzinfo=timezone.utc),
            status=1,
            is_top=0,
            view_count=4,
            like_count=0,
            favorite_count=0,
            created_at=datetime(2026, 8, 3, 9, 0, 0, tzinfo=timezone.utc),
            updated_at=datetime(2026, 8, 3, 9, 0, 0, tzinfo=timezone.utc),
        )
        session = SimpleNamespace(refresh=AsyncMock())

        with (
            patch.object(
                news_router.news,
                "get_news_detail",
                AsyncMock(return_value=item),
            ),
            patch.object(
                news_router.news,
                "increment_news_views",
                AsyncMock(return_value=True),
            ),
            patch.object(
                news_router.news,
                "get_related_news",
                AsyncMock(return_value=[]),
            ),
        ):
            response = await news_router.get_news_detail(
                news_id=1,
                db=session,
            )

        self.assertEqual(
            set(response["data"]),
            {"detail", "relatedNews"},
        )

    def test_all_api_success_responses_have_openapi_schemas(self):
        schema = app.openapi()

        for path, path_item in schema["paths"].items():
            if not path.startswith("/api/"):
                continue
            for method, operation in path_item.items():
                with self.subTest(path=path, method=method):
                    response_schema = operation["responses"]["200"]["content"][
                        "application/json"
                    ]["schema"]
                    self.assertNotEqual(response_schema, {})

    def test_news_query_parameters_use_camel_case(self):
        schema = app.openapi()

        category_parameters = {
            parameter["name"]: parameter["schema"]
            for parameter in schema["paths"]["/api/news/categories"]["get"][
                "parameters"
            ]
        }
        list_parameters = {
            parameter["name"]
            for parameter in schema["paths"]["/api/news/list"]["get"]["parameters"]
        }
        detail_parameters = {
            parameter["name"]
            for parameter in schema["paths"]["/api/news/detail"]["get"]["parameters"]
        }

        self.assertEqual(category_parameters["skip"]["minimum"], 0)
        self.assertEqual(category_parameters["limit"]["minimum"], 1)
        self.assertEqual(category_parameters["limit"]["maximum"], 100)
        self.assertEqual(list_parameters, {"categoryId", "page", "pageSize"})
        self.assertEqual(detail_parameters, {"newsId"})

    def test_logout_endpoint_is_available(self):
        self.assertIn("/api/users/logout", app.openapi()["paths"])


class HistoryRouteTests(unittest.IsolatedAsyncioTestCase):
    async def test_delete_history_calls_crud_and_returns_success(self):
        class _DeleteResult:
            rowcount = 1

        class _FakeSession:
            def __init__(self):
                self.committed = False

            async def execute(self, statement):
                return _DeleteResult()

            async def commit(self):
                self.committed = True

        session = _FakeSession()

        async def override_db():
            yield session

        async def override_user():
            return SimpleNamespace(id=7)

        app.dependency_overrides[APP_GET_DB_DEPENDENCY] = override_db
        app.dependency_overrides[get_current_user] = override_user
        try:
            async with AsyncClient(
                transport=ASGITransport(app=app, raise_app_exceptions=False),
                base_url="http://testserver",
            ) as client:
                response = await client.delete("/api/history/delete/11")
        finally:
            app.dependency_overrides.clear()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["message"], "删除历史记录成功")
        self.assertTrue(session.committed)


class LogoutRouteTests(unittest.IsolatedAsyncioTestCase):
    async def test_logout_revokes_the_presented_token(self):
        class _UpdateResult:
            rowcount = 1

        class _FakeSession:
            def __init__(self):
                self.statements = []
                self.committed = False

            async def execute(self, statement):
                self.statements.append(statement)
                return _UpdateResult()

            async def commit(self):
                self.committed = True

        session = _FakeSession()

        async def override_db():
            yield session

        async def override_user():
            return SimpleNamespace(id=7)

        app.dependency_overrides[APP_GET_DB_DEPENDENCY] = override_db
        app.dependency_overrides[get_current_user] = override_user
        try:
            async with AsyncClient(
                transport=ASGITransport(app=app, raise_app_exceptions=False),
                base_url="http://testserver",
            ) as client:
                response = await client.post(
                    "/api/users/logout",
                    headers={"Authorization": "Bearer presented-token"},
                )
        finally:
            app.dependency_overrides.clear()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(session.statements), 1)
        sql = _compiled_sql(session.statements[0])
        self.assertIn("SET is_revoked=1", sql)
        self.assertIn("user_token.user_id = 7", sql)
        self.assertIn("user_token.token = 'presented-token'", sql)
        self.assertTrue(session.committed)


class ConfigurationTests(unittest.TestCase):
    def test_cors_does_not_allow_every_origin_with_credentials(self):
        cors_middleware = app.user_middleware[0]

        self.assertNotIn("*", cors_middleware.kwargs["allow_origins"])

    def test_wildcard_cors_origin_is_rejected_at_startup(self):
        environment = os.environ.copy()
        environment["DATABASE_URL"] = os.environ["DATABASE_URL"]
        environment["FRONTEND_ORIGINS"] = "*"

        result = subprocess.run(
            [sys.executable, "-c", "from main import app"],
            cwd=Path(__file__).resolve().parents[1],
            env=environment,
            capture_output=True,
            text=True,
            check=False,
        )

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("FRONTEND_ORIGINS", result.stderr)

    def test_database_url_comes_from_environment(self):
        configured_url = (
            "mysql+aiomysql://env_user:env_password@127.0.0.1:3306/"
            "configured_db?charset=utf8mb4"
        )

        try:
            with patch.dict(os.environ, {"DATABASE_URL": configured_url}):
                reloaded = importlib.reload(db_config)

            self.assertEqual(
                reloaded.async_engin.url.render_as_string(hide_password=False),
                configured_url,
            )
        finally:
            importlib.reload(db_config)


if __name__ == "__main__":
    unittest.main()
