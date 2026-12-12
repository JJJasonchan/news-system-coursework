import unittest
from unittest.mock import AsyncMock

from sqlalchemy.dialects import mysql

from scripts.seed_sample_news import seed_sample_news


class _RowsResult:
    def __init__(self, rows):
        self._rows = rows

    def all(self):
        return self._rows


class _RecordingSession:
    def __init__(self, rows=None, *, error=None):
        self.rows = rows or []
        self.error = error
        self.statements = []
        self.added = []
        self.commit = AsyncMock()
        self.rollback = AsyncMock()

    async def execute(self, statement):
        self.statements.append(statement)
        if self.error is not None:
            raise self.error
        return _RowsResult(self.rows)

    def add_all(self, items):
        self.added.extend(items)


def _compiled_sql(statement) -> str:
    return str(
        statement.compile(
            dialect=mysql.dialect(),
            compile_kwargs={"literal_binds": True},
        )
    )


class SeedSampleNewsTests(unittest.IsolatedAsyncioTestCase):
    async def test_preview_reports_missing_items_without_writing(self):
        session = _RecordingSession(
            [
                (1, "国内", 3),
                (2, "科技", 11),
            ]
        )

        result = await seed_sample_news(session, apply=False)

        self.assertEqual([item.add_count for item in result], [8, 0])
        self.assertEqual(session.added, [])
        session.commit.assert_not_awaited()
        session.rollback.assert_not_awaited()
        sql = _compiled_sql(session.statements[0])
        self.assertIn("news_category.status = 1", sql)
        self.assertIn("news.status = 1", sql)

    async def test_apply_adds_only_the_missing_published_news(self):
        session = _RecordingSession(
            [
                (1, "<script>alert(1)</script>", 3),
                (2, "科技", 11),
            ]
        )

        result = await seed_sample_news(session, apply=True)

        self.assertEqual([item.add_count for item in result], [8, 0])
        self.assertEqual(len(session.added), 8)
        self.assertEqual({item.category_id for item in session.added}, {1})
        self.assertTrue(all(item.status == 1 for item in session.added))
        self.assertTrue(all(item.is_top == 0 for item in session.added))
        self.assertTrue(all(item.view_count == 0 for item in session.added))
        self.assertTrue(all(item.like_count == 0 for item in session.added))
        self.assertTrue(all(item.favorite_count == 0 for item in session.added))
        self.assertTrue(
            all(item.source_name != "头条新闻示例数据" for item in session.added)
        )
        self.assertTrue(all("示例" not in item.title for item in session.added))
        self.assertTrue(all("测试" not in item.title for item in session.added))
        self.assertTrue(all("示例" not in item.summary for item in session.added))
        self.assertTrue(all("测试" not in item.content for item in session.added))
        self.assertTrue(all("<script>" not in item.content for item in session.added))
        self.assertTrue(all("&lt;script&gt;" in item.content for item in session.added))
        session.commit.assert_awaited_once_with()
        session.rollback.assert_not_awaited()

    async def test_database_failure_rolls_back_and_propagates(self):
        error = RuntimeError("database unavailable")
        session = _RecordingSession(error=error)

        with self.assertRaisesRegex(RuntimeError, "database unavailable"):
            await seed_sample_news(session, apply=True)

        session.rollback.assert_awaited_once_with()
        session.commit.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
