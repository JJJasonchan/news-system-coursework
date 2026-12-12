# News Volume and Related Recommendations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the homepage at ten news items per category page, expand same-category detail recommendations to ten items, and provide a safe idempotent development seed command that fills enabled categories to eleven published items.

**Architecture:** Preserve the existing API schema and frontend data flow. Change only the CRUD default recommendation count, add an isolated `scripts` module that plans and optionally commits sample `News` rows through `AsyncSession`, and strengthen backend/frontend tests around multiple-item behavior.

**Tech Stack:** Python 3.13, FastAPI, Pydantic v2, SQLAlchemy 2 async ORM, MySQL/aiomysql, unittest, Next.js App Router, TypeScript, Vitest, Testing Library.

## Global Constraints

- All database access uses `AsyncSession` and async calls.
- Public API fields and the `{code, message, data}` envelope remain unchanged.
- Homepage `pageSize` remains 10 and detail links keep `prefetch={false}`.
- Related news must be published, from the same category, and exclude the current item.
- The seed command must not modify or delete existing rows and writes only with explicit `--apply`.
- No schema migration or new dependency is introduced.

---

### Task 1: Expand Related News to Ten Items

**Files:**
- Modify: `tests/test_news_cache.py`
- Modify: `crud/news.py`

**Interfaces:**
- Consumes: `get_related_news(db: AsyncSession, category_id: int, news_id: int, limit: int = ...)`.
- Produces: the same function with default `limit=10`; explicit custom limits remain supported.

- [ ] **Step 1: Write the failing default-limit test**

Add a test that builds candidates with IDs 1 through 11, calls `get_related_news` without `limit`, and asserts that the result contains ten items, excludes the current ID, uses cache key suffix `size:11`, and compiles a SQL `LIMIT 11` query.

- [ ] **Step 2: Run the focused test and verify failure**

Run:

```bash
source .venv/bin/activate
python -m unittest tests.test_news_cache.RelatedNewsCacheTests -v
```

Expected: the new assertion fails because the current default returns five items and queries six candidates.

- [ ] **Step 3: Change the minimal implementation**

Update the function signature in `crud/news.py`:

```python
async def get_related_news(
    db: AsyncSession, category_id: int, news_id: int, limit: int = 10
):
```

Keep `candidate_size = limit + 1`, filtering, ordering, cache validation, current-news exclusion, and final slicing unchanged.

- [ ] **Step 4: Run related-news backend tests**

Run the focused command from Step 2. Expected: all related-news cache tests pass, including custom `limit=5` coverage.

- [ ] **Step 5: Commit the backend recommendation change**

```bash
git add crud/news.py tests/test_news_cache.py
git commit -m "feat: expand related news recommendations"
```

### Task 2: Add Safe Development News Seeding

**Files:**
- Create: `scripts/__init__.py`
- Create: `scripts/seed_sample_news.py`
- Create: `tests/test_seed_sample_news.py`

**Interfaces:**
- Produces: `SeedPlanItem` with `category_id`, `category_name`, `published_count`, and `add_count`.
- Produces: `seed_sample_news(db: AsyncSession, *, apply: bool) -> list[SeedPlanItem]`.
- Produces: CLI command `python -m scripts.seed_sample_news [--apply]`.

- [ ] **Step 1: Write failing dry-run and apply tests**

Use a fake async session whose grouped category query returns rows such as `(1, "国内", 3)` and `(2, "科技", 11)`. Assert:

```python
preview = await seed_sample_news(session, apply=False)
self.assertEqual([item.add_count for item in preview], [8, 0])
self.assertEqual(session.added, [])
session.commit.assert_not_awaited()
```

For `apply=True`, assert eight `News` instances are added for category 1, all have `status == 1`, safe fixed HTML, zero counters, and `source_name == SAMPLE_SOURCE_NAME`; assert one commit and no modifications to category 2.

Add an exception test asserting a database failure calls `rollback()` and propagates the exception.

- [ ] **Step 2: Run the seed tests and verify failure**

Run:

```bash
source .venv/bin/activate
python -m unittest tests.test_seed_sample_news -v
```

Expected: import failure because `scripts.seed_sample_news` does not exist.

- [ ] **Step 3: Implement the grouped seed plan and explicit apply path**

Implement a single grouped query with an outer join whose join condition counts only `News.status == 1` for enabled categories. Set `TARGET_PUBLISHED_NEWS_PER_CATEGORY = 11` and compute `max(0, 11 - published_count)`.

For `apply=True`, create only the missing `News` instances. Escape category-derived text before inserting it into fixed `<p>...</p>` HTML, call `db.add_all(items)`, then `await db.commit()`. For preview, do not add or commit. Wrap the query and write path in `try/except`, call `await db.rollback()` on failure, and re-raise.

- [ ] **Step 4: Implement the CLI boundary**

Parse only `--apply`. Import `AsyncSessionLocal` and `async_engin` inside the async CLI function so unit tests do not require `DATABASE_URL`. Print counts and category names only, never the connection URL. Always dispose the engine after the session exits.

- [ ] **Step 5: Run the seed tests**

Run the focused command from Step 2. Expected: all seed tests pass without connecting to MySQL.

- [ ] **Step 6: Verify dry-run help without database access**

Run:

```bash
source .venv/bin/activate
python -m scripts.seed_sample_news --help
```

Expected: exit code 0 and help describing preview-by-default plus `--apply`.

- [ ] **Step 7: Commit the seeding utility**

```bash
git add scripts/__init__.py scripts/seed_sample_news.py tests/test_seed_sample_news.py
git commit -m "feat: add safe sample news seeder"
```

### Task 3: Document Multiple-Item Frontend Rendering in Tests

**Files:**
- Modify: `frontend/src/app/page.test.tsx`
- Modify: `frontend/src/components/news/related-news.test.tsx`

**Interfaces:**
- Consumes: existing `HomePage` response `{list, total, hasMore}` and `RelatedNews({news})`.
- Produces: no runtime interface changes; adds regression coverage for multiple cards and ten recommendation links.

- [ ] **Step 1: Add a homepage multiple-news test**

Mock one category and three list items, render `HomePage` with matching `categoryId=1`, then assert all three titles are visible and `getNewsList` receives `pageSize: 10`.

- [ ] **Step 2: Add a ten-item recommendation test**

Build ten `NewsListItem` fixtures, render `RelatedNews`, and assert all ten links exist with `/news/{id}` targets. Assert every recorded Next.js link call has `prefetch: false`.

- [ ] **Step 3: Run focused frontend tests**

Run:

```bash
cd frontend
npm test -- --run src/app/page.test.tsx src/components/news/related-news.test.tsx
```

Expected: both test files pass; no production frontend changes are needed because both components already map all returned items.

- [ ] **Step 4: Commit frontend regression coverage**

```bash
git add frontend/src/app/page.test.tsx frontend/src/components/news/related-news.test.tsx
git commit -m "test: cover multiple news rendering"
```

### Task 4: Full Verification and Contract Check

**Files:**
- Verify only: `frontend/openapi.json`

**Interfaces:**
- Consumes: completed backend, seed, and frontend work.
- Produces: verification evidence; no intended API contract diff.

- [ ] **Step 1: Run all backend tests**

```bash
source .venv/bin/activate
python -m unittest discover -s tests -v
```

Expected: all tests pass without a real MySQL or Redis dependency.

- [ ] **Step 2: Run backend static checks**

```bash
source .venv/bin/activate
ruff check .
```

Expected: no lint errors.

- [ ] **Step 3: Run all frontend unit tests and lint**

```bash
cd frontend
npm test -- --run
npm run lint
```

Expected: all Vitest tests and ESLint checks pass.

- [ ] **Step 4: Check the OpenAPI contract**

Run the existing OpenAPI contract tests and inspect `git diff -- frontend/openapi.json`. Expected: no schema or checked-in contract change because only an internal maximum list length changed.

- [ ] **Step 5: Review the final diff**

Confirm `git diff --check` succeeds and that unrelated user edits in `models/news.py` and `utils/security.py` are absent from this feature's commits.
