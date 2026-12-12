# 新闻阅读系统（数据库课程大作业）

FastAPI 后端 + Next.js 前端，支持分类新闻、新闻详情、注册登录、个人资料、收藏和浏览历史。Redis 用于新闻缓存，可关闭。演示新闻是虚构内容。

## 环境

- Python 3.13
- Node.js 22.22.2 或更高的 22.x 版本与 npm
- MySQL 8.0 或更新版本
- Redis 可选，初次运行可设置 `CACHE_ENABLED=false`

## 拉取与运行

```bash
git clone https://github.com/JJJasonchan/news-system-coursework.git
cd news-system-coursework
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

Windows 可使用 `py -3.13 -m venv .venv` 创建环境，在 PowerShell 执行 `.venv\Scripts\Activate.ps1` 激活，并用 `Copy-Item .env.example .env` 复制配置。

在自己的 MySQL 中创建专用空数据库（可在数据库客户端执行）：

```sql
CREATE DATABASE news_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

编辑根目录 `.env`，填写你自己的连接信息，例如：

```dotenv
DATABASE_URL=mysql+aiomysql://你的用户名:你的密码@127.0.0.1:3306/news_app?charset=utf8mb4
SQL_ECHO=false
FRONTEND_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
CACHE_ENABLED=false
```

数据库用户需要该库的建表和读写权限。用户名或密码包含 `@`、`:`、`/`、`#` 等特殊字符时，请先对对应部分进行 URL 百分号编码。不要把本机 `.env` 提交到 Git。

在项目根目录初始化并启动后端：

```bash
python -m scripts.init_db --apply
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

初始化仅接受空数据库，建立全部表并生成分类和演示新闻，不复制原作者的用户、密码、令牌或浏览记录。已有表时会拒绝执行；此入口不用于升级旧数据库结构。MySQL 建表不能整体回滚，若首次初始化中途失败，请另建空库再重试。

另开一个终端启动前端：

```bash
cd news-system-coursework/frontend
cp .env.example .env.local
npm ci
npm run dev
```

前端配置中的 `FASTAPI_BASE_URL` 指向后端地址，默认 `http://127.0.0.1:8000`；`APP_ORIGIN` 应与浏览器实际访问的前端地址一致。Windows 可使用 `Copy-Item .env.example .env.local`。

访问 [前端页面](http://localhost:3000)，自行注册后即可操作收藏、历史和个人资料。[后端接口文档](http://127.0.0.1:8000/docs) 可直接测试接口。

## 协作开发

```bash
git pull --ff-only
git switch -c feature/你的功能名称
# 修改并检查后
git add 具体文件
git commit -m "说明本次改动"
git push -u origin feature/你的功能名称
```

公开仓库允许任何人拉取；直接推送需要仓库写权限。没有写权限时，请先 Fork，在自己的仓库推送，再向本仓库提交合并请求。不要上传 `.env`、数据库备份、用户数据、`.venv` 或 `node_modules`。

## 检查

后端（在根目录并激活虚拟环境）：

```bash
python -m unittest discover -s tests -v
```

前端：

```bash
cd frontend
npm run lint
npx next typegen
npm run typecheck
npm test
npm run build
```

仓库自带 GitHub Actions 自动执行后端测试、前端类型检查、测试和构建。前后端单元测试使用替身，不代表真实数据库联调；浏览器测试在 `frontend/e2e`，采用模拟后端。

## 结构与范围

- `routers/`、`schemas/`、`crud/`、`models/`：后端接口、数据契约、业务与表结构。
- `scripts/init_db.py`：全新空库初始化；`scripts/seed_sample_news.py`：为已有分类补充示例新闻。
- `frontend/`：新闻网页与登录后的个人中心。
- `docs/新闻系统功能概览.md`：功能及数据库关系说明。

当前没有搜索、评论、点赞操作、新闻发布后台或管理员功能。仓库发布用于拉取源码和本地运行，不提供已部署的公网网站。后端和前端的 `.env.example` 是配置模板，真实配置由使用者分别创建。
