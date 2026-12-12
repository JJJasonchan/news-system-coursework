# 新闻系统前端

完整安装、数据库初始化、后端启动和协作步骤见 [根目录说明](../README.md)。

在本目录执行：

```bash
cp .env.example .env.local
npm ci
npm run dev
```

访问 http://localhost:3000。请先启动 FastAPI 后端，并保证 `.env.local` 中的 `FASTAPI_BASE_URL` 指向正确地址、`APP_ORIGIN` 与浏览器访问地址一致。

检查命令：`npm run lint`、`npx next typegen`、`npm run typecheck`、`npm test`、`npm run build`。浏览器测试 `npm run test:e2e` 使用模拟后端。
