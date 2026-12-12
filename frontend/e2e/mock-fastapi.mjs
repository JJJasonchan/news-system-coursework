import { createServer } from "node:http";

const HOST = "127.0.0.1";
const PORT = 4100;
const TOKEN = "e2e-token";

const categories = [
  { id: 1, name: "国内", sortOrder: 1 },
  { id: 2, name: "科技", sortOrder: 2 },
];

const news = {
  1: [
    {
      id: 10,
      categoryId: 1,
      title: "城市公共交通持续改善",
      summary: "公共交通服务覆盖扩大",
      coverImageUrl: null,
      author: "编辑部",
      sourceName: "Fake News",
      publishTime: "2026-08-03T08:00:00",
      isTop: 1,
      viewCount: 10,
      likeCount: 0,
      favoriteCount: 1,
    },
  ],
  2: [
    {
      id: 11,
      categoryId: 2,
      title: "芯片行业进入新周期",
      summary: "产业链继续优化",
      coverImageUrl: null,
      author: "科技组",
      sourceName: "Fake News",
      publishTime: "2026-08-03T09:00:00",
      isTop: 1,
      viewCount: 20,
      likeCount: 0,
      favoriteCount: 2,
    },
  ],
};

// Deterministic visual fixtures: enough records for grid and pagination coverage.
const fixtureTitles = ["公共空间的另一种可能", "连接城市，也连接生活", "在阅读中，重新认识城市", "探索城市更新中的公共服务与生活方式：一条用于检验多行标题边界的新闻", "科技与日常的交汇", "社区里的新变化", "让出行更加便利", "走进城市图书馆", "观察街区的细节", "绿色空间向公众开放", "第二页的城市新闻"];
news[1][0].coverImageUrl = `http://${HOST}:${PORT}/fixture-image.svg`;
fixtureTitles.forEach((title, index) => news[1].push({ ...news[1][0], id: 100 + index, title, isTop: 0, coverImageUrl: index === 2 ? null : `http://${HOST}:${PORT}/fixture-image.svg?variant=${index % 3}`, publishTime: "2026-08-02T09:00:00" }));

let favorites = new Set([11]);
let history = [
  { historyId: 21, newsId: 10, title: "城市公共交通持续改善" },
  { historyId: 22, newsId: 11, title: "芯片行业进入新周期" },
];
let profile = {
  id: 1,
  username: "reader_01",
  nickname: "读者",
  avatar: null,
  email: null,
  gender: 0,
  bio: null,
  phone: null,
};
let tokenValid = true;
let nextFavoriteId = 32;
let nextHistoryId = 23;

const allNews = Object.values(news).flat();

function envelope(response, status, message, data = null) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify({ code: status, message, data }));
}

function selectedNews(newsId) {
  return allNews.find((item) => item.id === newsId);
}

function isProtected(pathname) {
  return (
    pathname.startsWith("/api/users/info") ||
    pathname.startsWith("/api/users/password") ||
    pathname.startsWith("/api/users/logout") ||
    pathname.startsWith("/api/favorite/") ||
    pathname.startsWith("/api/history/")
  );
}

function authorized(request) {
  return tokenValid && request.headers.authorization === `Bearer ${TOKEN}`;
}

function positiveInteger(value, fallback = 1) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function listPage(items, url) {
  const page = positiveInteger(url.searchParams.get("page"));
  const pageSize = positiveInteger(url.searchParams.get("pageSize"), 10);
  const start = (page - 1) * pageSize;
  return {
    list: items.slice(start, start + pageSize),
    total: items.length,
    hasMore: start + pageSize < items.length,
  };
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

function favoriteItem(newsId) {
  const item = selectedNews(newsId);
  if (!item) return null;
  return {
    favoriteId: newsId + 20,
    newsId: item.id,
    title: item.title,
    summary: item.summary,
    coverImageUrl: item.coverImageUrl,
    author: item.author,
    sourceName: item.sourceName,
    publishTime: item.publishTime,
    favoriteTime: "2026-08-03T10:00:00",
  };
}

function historyItem(row) {
  const item = selectedNews(row.newsId);
  if (!item) return null;
  return {
    historyId: row.historyId,
    newsId: item.id,
    title: item.title,
    summary: item.summary,
    coverImageUrl: item.coverImageUrl,
    author: item.author,
    sourceName: item.sourceName,
    publishTime: item.publishTime,
    viewCount: item.viewCount,
    isLiked: 0,
    firstViewAt: "2026-08-03T10:00:00",
    lastViewAt: "2026-08-03T11:00:00",
    likedAt: null,
  };
}

const server = createServer(async (request, response) => {
  const method = request.method ?? "GET";
  const url = new URL(request.url ?? "/", `http://${HOST}:${PORT}`);
  const { pathname } = url;

  if (method === "POST" && pathname === "/__reset") {
    favorites = new Set([11]);
    history = [{ historyId: 21, newsId: 10, title: "城市公共交通持续改善" }, { historyId: 22, newsId: 11, title: "芯片行业进入新周期" }];
    profile = { id: 1, username: "reader_01", nickname: "读者", avatar: null, email: null, gender: 0, bio: null, phone: null };
    tokenValid = true;
    nextFavoriteId = 32;
    nextHistoryId = 23;
    envelope(response, 200, "测试状态已重置");
    return;
  }

  if (pathname === "/fixture-image.svg") {
    const sky = ["#c7dce6", "#fff5ce", "#cddacb"][Number(url.searchParams.get("variant") ?? 0) % 3];
    response.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "public, max-age=3600" });
    response.end(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="${sky}"/><circle cx="930" cy="150" r="100" fill="#fff9eb"/><path d="M0 480L1200 410V900H0Z" fill="#90a79d"/><path d="M0 660L1200 480V900H0Z" fill="#bacbd0"/><path d="M200 260L670 180L800 300L320 380Z" fill="#e9e6de"/><path d="M200 260L320 380V640L200 530Z" fill="#a9aaa5"/><path d="M320 380L800 300V550L320 640Z" fill="#718792"/><path d="M350 390V620M430 380V600M510 365V585M590 350V570M670 335V555M750 325V540" stroke="#c9d0cf" stroke-width="10"/><path d="M0 790L1000 560L1200 690L450 900H0Z" fill="#e8e4da"/><g fill="#506c5d"><circle cx="80" cy="460" r="95"/><circle cx="1020" cy="430" r="90"/><circle cx="1150" cy="420" r="115"/></g></svg>`);
    return;
  }

  if (isProtected(pathname) && !authorized(request)) {
    envelope(response, 401, "登录已失效");
    return;
  }

  if (method === "GET" && pathname === "/api/news/categories") {
    envelope(response, 200, "获取新闻分类成功", categories);
    return;
  }

  if (method === "GET" && pathname === "/api/news/list") {
    const categoryId = positiveInteger(url.searchParams.get("categoryId"), 0);
    envelope(response, 200, "获取新闻列表成功", listPage(news[categoryId] ?? [], url));
    return;
  }

  if (method === "GET" && pathname === "/api/news/detail") {
    const newsId = positiveInteger(url.searchParams.get("newsId"), 0);
    const item = selectedNews(newsId);
    if (!item) {
      envelope(response, 404, "新闻不存在");
      return;
    }
    envelope(response, 200, "获取新闻详情成功", {
      detail: {
        ...item,
        content: `<p>${item.summary}</p><p>这是用于端到端验证的确定性新闻正文。</p>`,
        sourceUrl: "https://example.com/news",
      },
      relatedNews: allNews.filter((candidate) => candidate.id !== newsId).slice(0, 3),
    });
    return;
  }

  if (method === "POST" && pathname === "/api/users/login") {
    const body = await readJson(request);
    if (body?.username !== "reader_01" || body?.password !== "password123") {
      envelope(response, 401, "用户名或密码错误");
      return;
    }
    tokenValid = true;
    envelope(response, 200, "登录成功", { token: TOKEN, userInfo: profile });
    return;
  }

  if (method === "POST" && pathname === "/api/users/register") {
    const body = await readJson(request);
    if (!body || typeof body.username !== "string" || typeof body.password !== "string") {
      envelope(response, 422, "请求参数校验失败", []);
      return;
    }
    profile = { ...profile, username: body.username };
    tokenValid = true;
    envelope(response, 200, "注册成功", { token: TOKEN, userInfo: profile });
    return;
  }

  if (method === "GET" && pathname === "/api/users/info") {
    envelope(response, 200, "获取用户信息成功", profile);
    return;
  }

  if (method === "PATCH" && pathname === "/api/users/info") {
    const body = await readJson(request);
    if (!body || typeof body !== "object") {
      envelope(response, 422, "请求参数校验失败", []);
      return;
    }
    const allowed = ["nickname", "avatar", "email", "gender", "bio", "phone"];
    profile = allowed.reduce(
      (next, field) => (Object.hasOwn(body, field) ? { ...next, [field]: body[field] } : next),
      profile,
    );
    envelope(response, 200, "修改用户信息成功", profile);
    return;
  }

  if (method === "PATCH" && pathname === "/api/users/password") {
    const body = await readJson(request);
    if (
      body?.oldPassword !== "password123" ||
      body?.newPassword !== body?.confirmPassword
    ) {
      envelope(response, 422, "密码数据不符合要求", []);
      return;
    }
    tokenValid = false;
    envelope(response, 200, "修改密码成功");
    return;
  }

  if (method === "POST" && pathname === "/api/users/logout") {
    tokenValid = false;
    envelope(response, 200, "退出登录成功");
    return;
  }

  if (method === "GET" && pathname === "/api/favorite/check") {
    const newsId = positiveInteger(url.searchParams.get("newsId"), 0);
    envelope(response, 200, "查询收藏状态成功", {
      isFavorite: favorites.has(newsId),
    });
    return;
  }

  if (method === "POST" && pathname === "/api/favorite/add") {
    const newsId = positiveInteger(url.searchParams.get("newsId"), 0);
    if (favorites.has(newsId)) {
      envelope(response, 409, "新闻已收藏");
      return;
    }
    if (!selectedNews(newsId)) {
      envelope(response, 404, "新闻不存在");
      return;
    }
    favorites.add(newsId);
    envelope(response, 200, "添加收藏成功", {
      id: nextFavoriteId++,
      newsId,
      userId: profile.id,
      createdAt: "2026-08-03T10:00:00",
    });
    return;
  }

  if (method === "DELETE" && pathname === "/api/favorite/remove") {
    favorites.delete(positiveInteger(url.searchParams.get("newsId"), 0));
    envelope(response, 200, "取消收藏成功");
    return;
  }

  if (method === "GET" && pathname === "/api/favorite/list") {
    const items = [...favorites].map(favoriteItem).filter(Boolean);
    envelope(response, 200, "获取收藏列表成功", listPage(items, url));
    return;
  }

  if (method === "DELETE" && pathname === "/api/favorite/clear") {
    favorites.clear();
    envelope(response, 200, "清空收藏成功");
    return;
  }

  if (method === "POST" && pathname === "/api/history/add") {
    const newsId = positiveInteger(url.searchParams.get("newsId"), 0);
    if (!selectedNews(newsId)) {
      envelope(response, 404, "新闻不存在");
      return;
    }
    const existing = history.find((row) => row.newsId === newsId);
    if (!existing) {
      history.unshift({ historyId: nextHistoryId++, newsId, title: selectedNews(newsId).title });
    }
    envelope(response, 200, "添加成功");
    return;
  }

  if (method === "GET" && pathname === "/api/history/list") {
    const items = history.map(historyItem).filter(Boolean);
    envelope(response, 200, "获取浏览历史成功", listPage(items, url));
    return;
  }

  const historyDelete = pathname.match(/^\/api\/history\/delete\/(\d+)$/);
  if (method === "DELETE" && historyDelete) {
    const historyId = Number(historyDelete[1]);
    history = history.filter((row) => row.historyId !== historyId);
    envelope(response, 200, "删除历史记录成功");
    return;
  }

  if (method === "DELETE" && pathname === "/api/history/clear") {
    history = [];
    envelope(response, 200, "清空历史记录成功");
    return;
  }

  envelope(response, 404, "接口不存在");
});

server.listen(PORT, HOST, () => {
  process.stdout.write(`Mock FastAPI listening at http://${HOST}:${PORT}\n`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
