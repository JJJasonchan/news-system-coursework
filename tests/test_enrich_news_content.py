import importlib
import io
import json
import runpy
import tempfile
import unittest
from contextlib import chdir, redirect_stderr, redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from sqlalchemy.dialects import mysql
from sqlalchemy.exc import SQLAlchemyError

from config import db_config
from models.news import News

try:
    enrichment = importlib.import_module("scripts.enrich_news_content")
except ModuleNotFoundError:
    enrichment = None


class _RowsResult:
    def __init__(self, rows):
        self._rows = rows

    def all(self):
        return self._rows


class _RecordingSession:
    def __init__(self, results):
        self._results = list(results)
        self.statements = []
        self.added = []
        self.commit = AsyncMock()
        self.rollback = AsyncMock()

    async def execute(self, statement):
        self.statements.append(statement)
        return self._results.pop(0)

    def add_all(self, items):
        self.added.extend(items)


class _AsyncSessionContext:
    def __init__(self, session):
        self.session = session

    async def __aenter__(self):
        return self.session

    async def __aexit__(self, exc_type, exc_value, traceback):
        return False


def _compiled_sql(statement) -> str:
    return str(
        statement.compile(
            dialect=mysql.dialect(),
            compile_kwargs={"literal_binds": True},
        )
    )


class ContentGenerationTests(unittest.TestCase):
    def require_module(self):
        self.assertIsNotNone(
            enrichment,
            "scripts.enrich_news_content must exist",
        )
        return enrichment

    def test_visible_text_ignores_tags_and_decodes_entities(self):
        module = self.require_module()

        result = module.visible_text("<p>科技&nbsp;<strong>新闻</strong></p>")

        self.assertEqual(result, "科技 新闻")

    def test_new_content_has_safe_html_and_target_length(self):
        module = self.require_module()

        content = module.build_long_content(
            category_name="<科技>",
            title="芯片与产业链",
            sequence=1,
        )
        text_length = len(module.visible_text(content))

        self.assertGreaterEqual(text_length, 1200)
        self.assertLessEqual(text_length, 1800)
        self.assertIn("&lt;科技&gt;", content)
        self.assertNotIn("<script", content.lower())
        visible_copy = module.visible_text(content)
        self.assertNotIn("测试", visible_copy)
        self.assertNotIn("模拟", visible_copy)
        self.assertNotIn("本地开发", visible_copy)
        self.assertNotIn("不对应真实", visible_copy)

    def test_existing_content_is_preserved_and_extended(self):
        module = self.require_module()
        original = "<p>原始正文。</p>"

        content = module.build_long_content(
            category_name="国内",
            title="测试标题",
            sequence=3,
            original_content=original,
        )
        text_length = len(module.visible_text(content))

        self.assertTrue(content.startswith(original))
        self.assertGreaterEqual(text_length, 1200)
        self.assertLessEqual(text_length, 1800)

    def test_length_validation_rejects_short_content(self):
        module = self.require_module()

        with self.assertRaisesRegex(ValueError, "正文长度不符合要求"):
            module.assert_target_length("<p>过短</p>")


class EnrichmentPlanTests(unittest.IsolatedAsyncioTestCase):
    def require_attribute(self, name):
        value = getattr(enrichment, name, None)
        self.assertIsNotNone(value, f"scripts.enrich_news_content.{name} must exist")
        return value

    def test_target_title_is_stable_and_sequence_is_padded(self):
        build_target_title = self.require_attribute("build_target_title")

        title = build_target_title("国内", 3)

        self.assertEqual(title, "区域协调发展释放新空间")
        self.assertNotIn("测试", title)
        self.assertNotIn("03", title)

    async def test_plan_adds_only_missing_stable_titles(self):
        build_enrichment_plan = self.require_attribute("build_enrichment_plan")
        session = _RecordingSession(
            [
                _RowsResult([(1, "国内")]),
                _RowsResult([(1, "重大工程建设取得新进展")]),
                _RowsResult([]),
            ]
        )

        plan = await build_enrichment_plan(session)

        self.assertEqual(
            plan.categories[0].missing_sequences,
            tuple(range(2, 21)),
        )
        self.assertEqual(plan.short_news, ())

    async def test_plan_selects_published_news_by_visible_text_length(self):
        build_enrichment_plan = self.require_attribute("build_enrichment_plan")
        short_news = News(
            id=10,
            category_id=1,
            title="短文",
            content="<p>短</p>",
            status=1,
        )
        long_news = News(
            id=11,
            category_id=1,
            title="长文",
            content=f"<p>{'长' * 900}</p>",
            status=1,
        )
        session = _RecordingSession(
            [
                _RowsResult([(1, "国内")]),
                _RowsResult([]),
                _RowsResult([(short_news, "国内"), (long_news, "国内")]),
            ]
        )

        plan = await build_enrichment_plan(session)

        self.assertEqual([item.news.id for item in plan.short_news], [10])
        self.assertEqual(plan.short_news[0].category_name, "国内")

    async def test_plan_queries_only_enabled_categories_and_published_news(self):
        build_enrichment_plan = self.require_attribute("build_enrichment_plan")
        session = _RecordingSession(
            [
                _RowsResult([]),
                _RowsResult([]),
                _RowsResult([]),
            ]
        )

        await build_enrichment_plan(session)

        category_sql = _compiled_sql(session.statements[0])
        existing_title_sql = _compiled_sql(session.statements[1])
        published_news_sql = _compiled_sql(session.statements[2])
        self.assertIn("news_category.status = 1", category_sql)
        self.assertIn("news.title", existing_title_sql)
        self.assertIn("news.status = 1", published_news_sql)

    async def test_plan_renames_legacy_generated_news_without_adding_duplicate(self):
        build_enrichment_plan = self.require_attribute("build_enrichment_plan")
        legacy_news = News(
            id=229,
            category_id=8,
            title="财经长文测试报道 01",
            summary="财经分类的长文页面测试报道，内容为本地开发生成。",
            content=(
                '<section data-content-purpose="development-test">'
                f"<p>{'旧内容' * 300}</p></section>"
            ),
            author="测试内容编辑部",
            source_name="头条新闻长文测试数据",
            status=1,
        )
        session = _RecordingSession(
            [
                _RowsResult([(8, "财经")]),
                _RowsResult([(8, "财经长文测试报道 01")]),
                _RowsResult([(legacy_news, "财经")]),
            ]
        )

        plan = await build_enrichment_plan(session)

        self.assertTrue(
            hasattr(plan, "copy_updates"),
            "EnrichmentPlan must expose copy_updates",
        )
        self.assertEqual(plan.categories[0].missing_sequences, tuple(range(2, 21)))
        self.assertEqual(len(plan.copy_updates), 1)
        self.assertEqual(
            plan.copy_updates[0].target_title,
            "多项稳增长举措协同发力，市场预期持续改善",
        )
        self.assertTrue(plan.copy_updates[0].replace_visible_metadata)

    async def test_plan_replaces_legacy_appendix_but_keeps_existing_metadata(self):
        build_enrichment_plan = self.require_attribute("build_enrichment_plan")
        original_prefix = "<p>原有新闻正文。</p>"
        existing_news = News(
            id=10,
            category_id=1,
            title="原有正常标题",
            summary="原有摘要",
            content=(
                original_prefix
                + '<section data-content-purpose="development-test">'
                + f"<p>{'追加内容' * 300}</p></section>"
            ),
            author="原作者",
            source_name="原来源",
            status=1,
        )
        session = _RecordingSession(
            [
                _RowsResult([(1, "头条")]),
                _RowsResult([]),
                _RowsResult([(existing_news, "头条")]),
            ]
        )

        plan = await build_enrichment_plan(session)

        self.assertTrue(
            hasattr(plan, "copy_updates"),
            "EnrichmentPlan must expose copy_updates",
        )
        self.assertEqual(len(plan.copy_updates), 1)
        update = plan.copy_updates[0]
        self.assertEqual(update.target_title, "原有正常标题")
        self.assertEqual(update.original_content, original_prefix)
        self.assertFalse(update.replace_visible_metadata)

    async def test_plan_renames_old_seed_news_with_normal_copy(self):
        build_enrichment_plan = self.require_attribute("build_enrichment_plan")
        seed_news = News(
            id=16,
            category_id=1,
            title="头条示例新闻 2",
            summary="头条分类的示例新闻内容。",
            content=(
                "<p>头条分类示例新闻 2。</p>"
                "<p>该内容仅用于本地开发和页面展示验证。</p>"
            ),
            author="示例编辑部",
            source_name="头条新闻示例数据",
            status=1,
        )
        session = _RecordingSession(
            [
                _RowsResult([(1, "头条")]),
                _RowsResult([(1, "头条示例新闻 2")]),
                _RowsResult([(seed_news, "头条")]),
            ]
        )

        plan = await build_enrichment_plan(session)

        self.assertEqual(len(plan.copy_updates), 1)
        update = plan.copy_updates[0]
        self.assertEqual(update.target_title, "公共服务创新提升城市生活品质")
        self.assertEqual(update.original_content, "")
        self.assertTrue(update.replace_visible_metadata)


class EnrichmentWriteTests(unittest.IsolatedAsyncioTestCase):
    def require_attribute(self, name):
        value = getattr(enrichment, name, None)
        self.assertIsNotNone(value, f"scripts.enrich_news_content.{name} must exist")
        return value

    def build_session(self):
        original_news = News(
            id=10,
            category_id=1,
            title="已有短新闻",
            summary="原摘要",
            content="<p>原始正文。</p>",
            author="原作者",
            source_name="原来源",
            status=1,
        )
        session = _RecordingSession(
            [
                _RowsResult([(1, "国内")]),
                _RowsResult([]),
                _RowsResult([(original_news, "国内")]),
            ]
        )
        return session, original_news

    async def test_preview_does_not_mutate_back_up_or_commit(self):
        enrich_news_content = self.require_attribute("enrich_news_content")
        session, original_news = self.build_session()
        original_content = original_news.content

        with tempfile.TemporaryDirectory() as directory:
            backup_dir = Path(directory)
            result = await enrich_news_content(
                session,
                apply=False,
                backup_dir=backup_dir,
            )

            self.assertEqual(result.added_count, 0)
            self.assertEqual(result.updated_count, 0)
            self.assertIsNone(result.backup_path)
            self.assertEqual(list(backup_dir.iterdir()), [])

        self.assertEqual(original_news.content, original_content)
        self.assertEqual(session.added, [])
        session.commit.assert_not_awaited()
        session.rollback.assert_not_awaited()

    async def test_apply_backs_up_then_adds_and_updates(self):
        enrich_news_content = self.require_attribute("enrich_news_content")
        session, original_news = self.build_session()
        original_content = original_news.content

        with tempfile.TemporaryDirectory() as directory:
            result = await enrich_news_content(
                session,
                apply=True,
                backup_dir=Path(directory),
            )

            self.assertEqual(result.added_count, 20)
            self.assertEqual(result.updated_count, 1)
            self.assertIsNotNone(result.backup_path)
            self.assertTrue(result.backup_path.is_file())
            payload = json.loads(result.backup_path.read_text(encoding="utf-8"))

        self.assertEqual(set(payload), {"createdAt", "items"})
        self.assertEqual(
            payload["items"],
            [
                {
                    "id": 10,
                    "title": "已有短新闻",
                    "summary": "原摘要",
                    "content": original_content,
                    "author": "原作者",
                    "sourceName": "原来源",
                }
            ],
        )
        self.assertNotIn("DATABASE_URL", json.dumps(payload))
        self.assertTrue(original_news.content.startswith(original_content))
        self.assertEqual(original_news.summary, "原摘要")
        self.assertEqual(original_news.author, "原作者")
        self.assertEqual(len(session.added), 20)
        self.assertEqual(len({item.title for item in session.added}), 20)
        self.assertTrue(all(item.status == 1 for item in session.added))
        self.assertTrue(all(item.is_top == 0 for item in session.added))
        self.assertTrue(all(item.source_name == "国内资讯" for item in session.added))
        self.assertTrue(all(item.author == "国内新闻部" for item in session.added))
        self.assertTrue(all("测试" not in item.summary for item in session.added))
        self.assertTrue(
            all(1200 <= len(enrichment.visible_text(item.content)) <= 1800 for item in session.added)
        )
        session.commit.assert_awaited_once_with()
        session.rollback.assert_not_awaited()

    async def test_apply_renames_legacy_batch_in_place(self):
        enrich_news_content = self.require_attribute("enrich_news_content")
        legacy_news = []
        legacy_titles = []
        for sequence in range(1, 21):
            title = f"财经长文测试报道 {sequence:02d}"
            legacy_titles.append((8, title))
            legacy_news.append(
                News(
                    id=228 + sequence,
                    category_id=8,
                    title=title,
                    summary="财经分类的长文页面测试报道，内容为本地开发生成。",
                    content=(
                        '<section data-content-purpose="development-test">'
                        f"<p>{'旧内容' * 300}</p></section>"
                    ),
                    author="测试内容编辑部",
                    source_name="头条新闻长文测试数据",
                    status=1,
                )
            )
        session = _RecordingSession(
            [
                _RowsResult([(8, "财经")]),
                _RowsResult(legacy_titles),
                _RowsResult([(news, "财经") for news in legacy_news]),
            ]
        )

        with tempfile.TemporaryDirectory() as directory:
            result = await enrich_news_content(
                session,
                apply=True,
                backup_dir=Path(directory),
            )
            payload = json.loads(result.backup_path.read_text(encoding="utf-8"))

        self.assertEqual(result.added_count, 0)
        self.assertEqual(result.updated_count, 20)
        self.assertEqual(session.added, [])
        self.assertEqual(len(payload["items"]), 20)
        self.assertTrue(all("测试" not in news.title for news in legacy_news))
        self.assertTrue(all("测试" not in news.summary for news in legacy_news))
        self.assertTrue(all(news.author == "财经新闻部" for news in legacy_news))
        self.assertTrue(all(news.source_name == "财经观察" for news in legacy_news))
        self.assertTrue(
            all("测试" not in enrichment.visible_text(news.content) for news in legacy_news)
        )
        session.commit.assert_awaited_once_with()

    async def test_apply_rolls_back_on_commit_failure(self):
        enrich_news_content = self.require_attribute("enrich_news_content")
        session, _ = self.build_session()
        session.commit.side_effect = RuntimeError("commit failed")

        with (
            tempfile.TemporaryDirectory() as directory,
            self.assertRaisesRegex(RuntimeError, "commit failed"),
        ):
            await enrich_news_content(
                session,
                apply=True,
                backup_dir=Path(directory),
            )

        session.rollback.assert_awaited_once_with()

    async def test_backup_failure_prevents_mutation_and_write(self):
        enrich_news_content = self.require_attribute("enrich_news_content")
        self.require_attribute("write_content_backup")
        session, original_news = self.build_session()
        original_content = original_news.content

        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(
                enrichment,
                "write_content_backup",
                side_effect=OSError("backup unavailable"),
            ),
            self.assertRaisesRegex(OSError, "backup unavailable"),
        ):
            await enrich_news_content(
                session,
                apply=True,
                backup_dir=Path(directory),
            )

        self.assertEqual(original_news.content, original_content)
        self.assertEqual(session.added, [])
        session.commit.assert_not_awaited()
        session.rollback.assert_awaited_once_with()


class CliAndVerificationTests(unittest.IsolatedAsyncioTestCase):
    def require_attribute(self, name):
        value = getattr(enrichment, name, None)
        self.assertIsNotNone(value, f"scripts.enrich_news_content.{name} must exist")
        return value

    def test_parse_args_defaults_to_preview_and_accepts_apply(self):
        parse_args = self.require_attribute("_parse_args")

        self.assertFalse(parse_args([]).apply)
        self.assertTrue(parse_args(["--apply"]).apply)

    async def test_verification_reports_category_short_and_duplicate_counts(self):
        verify_news_content = self.require_attribute("verify_news_content")
        normal_news = News(
            id=10,
            category_id=1,
            title="多地加快城市更新，公共空间焕发新活力",
            summary="正常摘要",
            content=f"<p>{'长' * 900}</p>",
            author="要闻编辑部",
            source_name="今日观察",
            status=1,
        )
        legacy_news = News(
            id=11,
            category_id=2,
            title="科技长文测试报道 01",
            summary="测试摘要",
            content=(
                '<section data-content-purpose="development-test">'
                "<p>短</p></section>"
            ),
            author="测试内容编辑部",
            source_name="头条新闻长文测试数据",
            status=1,
        )
        session = _RecordingSession(
            [
                _RowsResult([(1, "头条"), (2, "科技")]),
                _RowsResult(
                    [
                        (normal_news, "头条"),
                        (legacy_news, "科技"),
                        (normal_news, "头条"),
                    ]
                ),
            ]
        )

        try:
            result = await verify_news_content(session)
        except ValueError as exc:
            self.fail(f"验证查询仍依赖旧式测试来源统计：{exc}")

        self.assertEqual(
            [item.generated_count for item in result.categories],
            [2, 0],
        )
        self.assertEqual(result.short_published_count, 1)
        self.assertEqual(result.duplicate_title_count, 1)
        self.assertTrue(
            hasattr(result, "legacy_copy_count"),
            "VerificationResult must expose legacy_copy_count",
        )
        self.assertEqual(result.legacy_copy_count, 1)
        category_sql = _compiled_sql(session.statements[0])
        short_sql = _compiled_sql(session.statements[1])
        self.assertIn("news_category.status = 1", category_sql)
        self.assertIn("news.status = 1", short_sql)

    def test_summary_output_contains_counts_backup_and_verification(self):
        print_enrichment_summary = self.require_attribute(
            "print_enrichment_summary"
        )
        category_plan_type = self.require_attribute("CategoryEnrichmentPlan")
        plan_type = self.require_attribute("EnrichmentPlan")
        result_type = self.require_attribute("EnrichmentResult")
        category_verification_type = self.require_attribute(
            "CategoryVerification"
        )
        verification_type = self.require_attribute("VerificationResult")
        plan = plan_type(
            categories=(
                category_plan_type(
                    category_id=1,
                    category_name="国内",
                    existing_titles=frozenset(),
                    missing_sequences=(1, 2),
                ),
            ),
            short_news=(object(),),
            copy_updates=(object(), object()),
        )
        result = result_type(
            plan=plan,
            added_count=2,
            updated_count=1,
            backup_path=Path("var/news-content-backups/backup.json"),
        )
        verification = verification_type(
            categories=(
                category_verification_type(
                    category_id=1,
                    category_name="国内",
                    generated_count=20,
                ),
            ),
            short_published_count=0,
            duplicate_title_count=0,
        )
        stdout = io.StringIO()

        with redirect_stdout(stdout):
            print_enrichment_summary(
                result,
                applied=True,
                verification=verification,
            )

        output = stdout.getvalue()
        self.assertIn("国内（ID 1）：已新增 2 条", output)
        self.assertIn("已扩写 1 条", output)
        self.assertIn("已更新可见文案 2 条", output)
        self.assertIn("var/news-content-backups/backup.json", output)
        self.assertIn("已发布短新闻 0 条", output)
        self.assertIn("重复标题 0 组", output)

    def test_main_redacts_database_error_details(self):
        main = self.require_attribute("main")
        operational_error = type("OperationalError", (SQLAlchemyError,), {})

        def raise_database_error(coroutine):
            coroutine.close()
            raise operational_error(
                "mysql+aiomysql://root:secret-password@127.0.0.1/news_app"
            )

        stderr = io.StringIO()
        with (
            patch.object(enrichment.asyncio, "run", side_effect=raise_database_error),
            redirect_stderr(stderr),
        ):
            exit_code = main([])

        output = stderr.getvalue()
        self.assertEqual(exit_code, 1)
        self.assertIn("OperationalError", output)
        self.assertNotIn("secret-password", output)
        self.assertNotIn("mysql+aiomysql", output)

    def test_script_entrypoint_runs_after_all_generators_are_defined(self):
        script_path = Path(enrichment.__file__).resolve()
        session = _RecordingSession(
            [
                _RowsResult([(1, "国内")]),
                _RowsResult([]),
                _RowsResult([]),
                _RowsResult([(1, "国内")]),
                _RowsResult([]),
            ]
        )
        stdout = io.StringIO()

        with (
            tempfile.TemporaryDirectory() as directory,
            chdir(directory),
            patch.object(
                db_config,
                "AsyncSessionLocal",
                return_value=_AsyncSessionContext(session),
            ),
            patch.object(
                db_config,
                "async_engin",
                SimpleNamespace(dispose=AsyncMock()),
            ),
            patch.object(
                enrichment.sys,
                "argv",
                ["scripts.enrich_news_content", "--apply"],
            ),
            redirect_stdout(stdout),
            self.assertRaises(SystemExit) as raised,
        ):
            try:
                runpy.run_path(str(script_path), run_name="__main__")
            except NameError as exc:
                self.fail(f"脚本入口早于生成器定义执行：{exc}")

        self.assertEqual(raised.exception.code, 0)
        self.assertEqual(len(session.added), 20)
        session.commit.assert_awaited_once_with()


if __name__ == "__main__":
    unittest.main()
