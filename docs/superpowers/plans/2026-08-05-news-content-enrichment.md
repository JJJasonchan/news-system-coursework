# 新闻长文测试数据扩充实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 提供可预览、可备份、可重复执行的本地数据脚本，为每个启用分类补齐一批 20 条长文测试新闻，并扩写全部已发布短新闻。

**Architecture:** 新增独立异步脚本，纯函数负责 HTML 可见文本提取、确定性长文生成和长度校验，数据库协调函数负责查询、计划、备份与单事务写入。现有补数脚本、模型和 API 保持不变；CLI 默认预览，只有 `--apply` 才修改数据库。

**Tech Stack:** Python 3.13、标准库 `html`/`html.parser`/`json`/`pathlib`、SQLAlchemy 2 异步 ORM、`unittest`。

## Global Constraints

- 仅操作 `.env` 指向的本地开发或测试数据库。
- 每个启用分类生成固定的一批 20 条新闻，重复执行只补缺失项。
- 已发布新闻可见正文少于 800 字时扩写至 1200–1800 字。
- 已有新闻只修改 `content`，并保留原正文；新增片段使用安全基础 HTML。
- 不新增依赖，不修改表结构、API、现有补数脚本或用户已有代码改动。
- 默认预览；备份成功且显式传入 `--apply` 后才写入，数据库异常时回滚。
- 任何输出不得包含数据库连接地址、用户名、密码、Token 或完整正文。

---

### Task 1: 可见文本与确定性长文生成器

**Files:**
- Create: `scripts/enrich_news_content.py`
- Create: `tests/test_enrich_news_content.py`

**Interfaces:**
- Produces: `visible_text(content: str | None) -> str`
- Produces: `build_long_content(*, category_name: str, title: str, sequence: int, original_content: str = "") -> str`
- Produces: `assert_target_length(content: str) -> None`

- [ ] **Step 1: 写可见文本和内容生成的失败测试**

```python
class ContentGenerationTests(unittest.TestCase):
    def test_visible_text_ignores_tags_and_decodes_entities(self):
        self.assertEqual(visible_text("<p>科技&nbsp;新闻</p>"), "科技 新闻")

    def test_new_content_has_safe_html_and_target_length(self):
        content = build_long_content(
            category_name="<科技>",
            title="芯片与产业链",
            sequence=1,
        )
        length = len(visible_text(content))
        self.assertGreaterEqual(length, MIN_TARGET_TEXT_LENGTH)
        self.assertLessEqual(length, MAX_TARGET_TEXT_LENGTH)
        self.assertIn("&lt;科技&gt;", content)
        self.assertNotIn("<script", content.lower())

    def test_existing_content_is_preserved_and_extended(self):
        original = "<p>原始正文。</p>"
        content = build_long_content(
            category_name="国内",
            title="测试标题",
            sequence=3,
            original_content=original,
        )
        self.assertTrue(content.startswith(original))
        self.assertGreaterEqual(len(visible_text(content)), MIN_TARGET_TEXT_LENGTH)
        self.assertLessEqual(len(visible_text(content)), MAX_TARGET_TEXT_LENGTH)
```

- [ ] **Step 2: 运行目标测试并确认失败**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content.ContentGenerationTests -v`

Expected: FAIL，原因是 `scripts.enrich_news_content` 尚不存在。

- [ ] **Step 3: 实现可见文本解析和长文生成**

在 `scripts/enrich_news_content.py` 定义：

```python
SHORT_TEXT_THRESHOLD = 800
MIN_TARGET_TEXT_LENGTH = 1200
MAX_TARGET_TEXT_LENGTH = 1800
NEWS_PER_CATEGORY = 20
SAMPLE_SOURCE_NAME = "头条新闻长文测试数据"

class _VisibleTextParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        cleaned = " ".join(data.split())
        if cleaned:
            self.parts.append(cleaned)

def visible_text(content: str | None) -> str:
    parser = _VisibleTextParser()
    parser.feed(content or "")
    parser.close()
    return " ".join(parser.parts)
```

建立固定的导语、观察、影响、实践和展望段落模板。`build_long_content` 对分类名和标题使用 `html.escape`，按 `sequence` 旋转段落顺序，将段落依次追加到安全的 `<h2>`、`<p>`、`<ul>` 结构，直到可见文本不少于 1200 字。每次追加后检查长度，任何结果超过 1800 字时抛出 `ValueError`。传入 `original_content` 时必须原样置于结果开头。

- [ ] **Step 4: 运行目标测试并确认通过**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content.ContentGenerationTests -v`

Expected: 3 tests PASS。

- [ ] **Step 5: 提交生成器和测试**

```bash
git add scripts/enrich_news_content.py tests/test_enrich_news_content.py
git commit -m "feat: add deterministic long news generator"
```

---

### Task 2: 查询、计划和幂等补齐

**Files:**
- Modify: `scripts/enrich_news_content.py`
- Modify: `tests/test_enrich_news_content.py`

**Interfaces:**
- Consumes: `visible_text`、`build_long_content`、`NEWS_PER_CATEGORY`、`SAMPLE_SOURCE_NAME`
- Produces: `CategoryEnrichmentPlan(category_id: int, category_name: str, existing_titles: frozenset[str], missing_sequences: tuple[int, ...])`
- Produces: `EnrichmentPlan(categories: tuple[CategoryEnrichmentPlan, ...], short_news: tuple[ExistingNewsTarget, ...])`
- Produces: `build_target_title(category_name: str, sequence: int) -> str`
- Produces: `async build_enrichment_plan(db: AsyncSession) -> EnrichmentPlan`

- [ ] **Step 1: 写分类补齐和短文筛选的失败测试**

测试使用记录 SQL 语句的异步假会话，分别返回启用分类、已有固定来源标题和已发布新闻行：

```python
async def test_plan_adds_only_missing_stable_titles(self):
    session = _RecordingSession([
        _RowsResult([(1, "国内")]),
        _RowsResult([(1, build_target_title("国内", 1))]),
        _RowsResult([]),
    ])
    plan = await build_enrichment_plan(session)
    self.assertEqual(plan.categories[0].missing_sequences, tuple(range(2, 21)))

async def test_plan_selects_only_published_short_news(self):
    short = News(id=10, category_id=1, title="短文", content="<p>短</p>", status=1)
    long = News(id=11, category_id=1, title="长文", content=f"<p>{'长' * 900}</p>", status=1)
    session = _RecordingSession([
        _RowsResult([(1, "国内")]),
        _RowsResult([]),
        _RowsResult([(short, "国内"), (long, "国内")]),
    ])
    plan = await build_enrichment_plan(session)
    self.assertEqual([item.news.id for item in plan.short_news], [10])
```

编译 SQL 并断言分类查询包含 `news_category.status = 1`，新闻查询包含 `news.status = 1`。

- [ ] **Step 2: 运行目标测试并确认失败**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content.EnrichmentPlanTests -v`

Expected: FAIL，原因是计划数据类和查询函数尚不存在。

- [ ] **Step 3: 实现计划数据类与三段只读查询**

实现稳定标题：

```python
def build_target_title(category_name: str, sequence: int) -> str:
    return f"{category_name}长文测试报道 {sequence:02d}"
```

`build_enrichment_plan` 执行：

1. 查询所有启用分类，按 `sort_order`、`id` 升序；
2. 查询 `source_name == SAMPLE_SOURCE_NAME` 的已有目标标题，按分类建立集合；
3. 查询全部 `News.status == 1` 新闻及其分类名，用 `visible_text` 在 Python 中筛选少于 800 字的项；
4. 每个分类只计划缺少的序号 1–20；
5. 返回不可变的计划对象，不修改 ORM 实例、不提交事务。

- [ ] **Step 4: 运行目标测试并确认通过**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content.EnrichmentPlanTests -v`

Expected: 计划与 SQL 断言全部 PASS。

- [ ] **Step 5: 提交查询与计划功能**

```bash
git add scripts/enrich_news_content.py tests/test_enrich_news_content.py
git commit -m "feat: plan idempotent news enrichment"
```

---

### Task 3: 备份与单事务写入

**Files:**
- Modify: `.gitignore`
- Modify: `scripts/enrich_news_content.py`
- Modify: `tests/test_enrich_news_content.py`

**Interfaces:**
- Consumes: `EnrichmentPlan`、`build_long_content`、`build_target_title`
- Produces: `write_content_backup(targets: Sequence[ExistingNewsTarget], backup_dir: Path, *, created_at: datetime) -> Path`
- Produces: `async enrich_news_content(db: AsyncSession, *, apply: bool, backup_dir: Path) -> EnrichmentResult`
- Produces: `EnrichmentResult(plan: EnrichmentPlan, added_count: int, updated_count: int, backup_path: Path | None)`

- [ ] **Step 1: 写预览、备份、提交和回滚的失败测试**

覆盖以下行为：

```python
async def test_preview_does_not_mutate_or_commit(self):
    result = await enrich_news_content(session, apply=False, backup_dir=temp_dir)
    self.assertEqual(result.added_count, 0)
    self.assertEqual(result.updated_count, 0)
    session.commit.assert_not_awaited()
    self.assertEqual(list(temp_dir.iterdir()), [])

async def test_apply_backs_up_then_adds_and_updates(self):
    result = await enrich_news_content(session, apply=True, backup_dir=temp_dir)
    self.assertEqual(result.added_count, 20)
    self.assertEqual(result.updated_count, 1)
    self.assertTrue(result.backup_path.is_file())
    self.assertTrue(updated_news.content.startswith(original_content))
    session.commit.assert_awaited_once_with()

async def test_apply_rolls_back_on_commit_failure(self):
    session.commit.side_effect = RuntimeError("commit failed")
    with self.assertRaisesRegex(RuntimeError, "commit failed"):
        await enrich_news_content(session, apply=True, backup_dir=temp_dir)
    session.rollback.assert_awaited_once_with()
```

备份 JSON 断言只包含 `createdAt` 和每条新闻的 `id`、`content`，不包含 `DATABASE_URL` 等字段。

- [ ] **Step 2: 运行目标测试并确认失败**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content.EnrichmentWriteTests -v`

Expected: FAIL，原因是备份和协调函数尚不存在。

- [ ] **Step 3: 实现备份和写入协调函数**

`.gitignore` 增加：

```gitignore
var/news-content-backups/
```

`write_content_backup` 创建备份目录，写入 UTF-8 JSON 文件 `news-content-YYYYmmddTHHMMSSffffff.json`。先写临时文件，再用 `Path.replace` 原子替换为目标文件；临时文件名必须位于同一备份目录。

`enrich_news_content`：

1. 调用 `build_enrichment_plan`；
2. 预览模式直接返回，禁止备份、ORM 修改和提交；
3. 应用模式先为所有待更新项创建备份；待更新项为空时仍创建包含空 `items` 的备份，证明写入前已执行备份阶段；
4. 为每个短新闻生成扩写正文并只赋值 `news.content`；
5. 为每个缺失序号构造 `News`，标题稳定，摘要不超过 500 字，正文通过长度验证，计数为 0；
6. `db.add_all(new_items)` 后统一 `await db.commit()`；
7. 任一异常执行 `await db.rollback()` 后重新抛出。

- [ ] **Step 4: 运行目标测试并确认通过**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content.EnrichmentWriteTests -v`

Expected: 预览、备份、提交和回滚测试全部 PASS。

- [ ] **Step 5: 提交备份和事务功能**

```bash
git add .gitignore scripts/enrich_news_content.py tests/test_enrich_news_content.py
git commit -m "feat: back up and apply news enrichment"
```

---

### Task 4: CLI、安全错误和数据库验证

**Files:**
- Modify: `scripts/enrich_news_content.py`
- Modify: `tests/test_enrich_news_content.py`

**Interfaces:**
- Consumes: `enrich_news_content`
- Produces: `_parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace`
- Produces: `async verify_news_content(db: AsyncSession) -> VerificationResult`
- Produces: `main(argv: Sequence[str] | None = None) -> int`

- [ ] **Step 1: 写 CLI 和验证的失败测试**

覆盖：

- 无参数时 `apply is False`；
- `--apply` 时 `apply is True`；
- 验证结果报告每个分类固定测试来源数量、已发布短文数量和重复标题数量；
- 数据库异常时 `main` 返回 1，标准错误只包含异常类型，不包含伪造的连接 URL 或密码；
- 预览输出每分类新增数、扩写数和总数；
- 应用输出新增数、扩写数、备份路径和只读验证摘要。

关键断言：

```python
args = _parse_args([])
self.assertFalse(args.apply)
self.assertTrue(_parse_args(["--apply"]).apply)

stderr = io.StringIO()
with redirect_stderr(stderr):
    exit_code = main([])
self.assertEqual(exit_code, 1)
self.assertIn("OperationalError", stderr.getvalue())
self.assertNotIn("secret-password", stderr.getvalue())
```

- [ ] **Step 2: 运行目标测试并确认失败**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content.CliAndVerificationTests -v`

Expected: FAIL，原因是 CLI 和验证函数尚未完成。

- [ ] **Step 3: 实现 CLI 和只读验证**

CLI 从 `config.db_config` 延迟导入会话和引擎，默认备份目录为 `var/news-content-backups`。输出仅包含分类名称、分类 ID、数量和备份相对路径。捕获数据库与运行时异常后输出：

```text
新闻数据扩充失败（OperationalError），未提交数据库修改。
```

`verify_news_content` 使用只读查询统计：

- 每个启用分类中 `SAMPLE_SOURCE_NAME` 的目标标题数量；
- 所有已发布新闻中可见文本少于 800 字的数量；
- 固定测试来源下按分类和标题分组后数量大于 1 的重复项数量。

应用提交后立即调用验证并输出摘要；验证失败返回非零退出码，但不得声称已回滚已经成功提交的数据。

- [ ] **Step 4: 运行完整新增测试文件**

Run: `./.venv/bin/python -m unittest tests.test_enrich_news_content -v`

Expected: 全部 PASS。

- [ ] **Step 5: 提交 CLI 和验证功能**

```bash
git add scripts/enrich_news_content.py tests/test_enrich_news_content.py
git commit -m "feat: add safe news enrichment CLI"
```

---

### Task 5: 项目验证与本地数据库执行

**Files:**
- Modify only if verification exposes defects: `scripts/enrich_news_content.py`, `tests/test_enrich_news_content.py`
- Runtime output, ignored: `var/news-content-backups/*.json`

**Interfaces:**
- Consumes: `python -m scripts.enrich_news_content` and `python -m scripts.enrich_news_content --apply`
- Produces: 本地数据库中的新增长文、扩写正文、备份文件和验证摘要

- [ ] **Step 1: 运行新增测试、完整测试和静态检查**

```bash
./.venv/bin/python -m unittest tests.test_enrich_news_content -v
./.venv/bin/python -m unittest discover -s tests -v
./.venv/bin/ruff check .
```

Expected: 全部命令退出码为 0。若 `.venv/bin/ruff` 不存在，只报告未安装，不使用系统环境伪装已验证。

- [ ] **Step 2: 运行数据库预览**

Run: `./.venv/bin/python -m scripts.enrich_news_content`

Expected: 输出启用分类、每类将新增数量、短文扩写数量和总数；不产生备份、不写数据库。如果失败，只输出安全错误并根据异常类型检查本地 MySQL 服务、数据库名和账户权限，不展示 `.env`。

- [ ] **Step 3: 对照预览确认写入上限**

断言：每个启用分类计划新增数量在 0–20 之间；首次执行且无同批数据时应为 20。扩写数量必须等于预览时全部已发布短文数量。任何数量异常时停止，不执行 `--apply`。

- [ ] **Step 4: 执行本地数据库写入**

Run: `./.venv/bin/python -m scripts.enrich_news_content --apply`

Expected: 备份成功后单事务提交，输出新增数、扩写数、备份路径和验证摘要。

- [ ] **Step 5: 再次预览验证幂等性**

Run: `./.venv/bin/python -m scripts.enrich_news_content`

Expected: 每个启用分类将新增 0 条，已发布短文数量为 0。

- [ ] **Step 6: 检查工作区和最终差异**

```bash
git status --short
git diff --check
git log -6 --oneline
```

Expected: 用户原有 `models/news.py`、`utils/security.py` 修改保持未提交；实现文件无空白错误；备份目录被忽略。

- [ ] **Step 7: 提交必要的验证修复**

如步骤 1–6 暴露并修复了实现缺陷，仅提交本任务相关文件：

```bash
git add .gitignore scripts/enrich_news_content.py tests/test_enrich_news_content.py
git commit -m "fix: validate news enrichment workflow"
```

未发生修复时不创建空提交。
