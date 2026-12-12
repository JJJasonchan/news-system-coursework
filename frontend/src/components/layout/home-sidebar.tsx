"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CategoryNav } from "@/components/news/category-nav";
import { SafeNewsImage } from "@/components/news/safe-news-image";
import type { ApiEnvelope, Category, HistoryList, UserInfo } from "@/lib/api/contracts";

type LoadState<T> = { status: "loading" | "guest" | "error" | "ready"; data?: T };
type Resource = "profile" | "history";

export function HomeSidebar({ categories, currentCategoryId }: {
  categories: Category[];
  currentCategoryId: number;
}) {
  const [profile, setProfile] = useState<LoadState<UserInfo>>({ status: "loading" });
  const [history, setHistory] = useState<LoadState<HistoryList>>({ status: "loading" });
  const requests = useRef<Partial<Record<Resource, AbortController>>>({});
  const guest = useRef(false);
  const sidebar = useRef<HTMLElement>(null);
  const [sticky, setSticky] = useState(false);

  useEffect(() => {
    const element = sidebar.current;
    if (!element) return;
    const measure = () => {
      const height = element.getBoundingClientRect().height;
      setSticky(height > 0 && height <= window.innerHeight - 124);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    measure();
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [profile.status, history.status]);

  const load = useCallback(async (resource: Resource) => {
    requests.current[resource]?.abort();
    const controller = new AbortController();
    requests.current[resource] = controller;
    const setLoading = resource === "profile" ? setProfile : setHistory;
    setLoading({ status: "loading" });
    try {
      // The existing history BFF returns ten records; only three are displayed.
      const response = await fetch(resource === "profile" ? "/api/users/info" : "/api/history/list?page=1", {
        cache: "no-store", signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 401) {
        guest.current = true;
        Object.values(requests.current).forEach((request) => request.abort());
        setProfile({ status: "guest" });
        setHistory({ status: "guest" });
        return;
      }
      const result = await response.json() as ApiEnvelope<UserInfo | HistoryList>;
      if (controller.signal.aborted || guest.current) return;
      if (!response.ok || result.code >= 400 || !result.data) throw new Error("Unable to load sidebar");
      if (resource === "profile") setProfile({ status: "ready", data: result.data as UserInfo });
      else setHistory({ status: "ready", data: result.data as HistoryList });
    } catch {
      if (!controller.signal.aborted && !guest.current) setLoading({ status: "error" });
    }
  }, []);

  useEffect(() => {
    const controllers = requests.current;
    const refresh = () => {
      guest.current = false;
      void load("profile");
      void load("history");
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      Object.values(controllers).forEach((controller) => controller.abort());
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [load]);

  const loginHref = `/login?returnTo=${encodeURIComponent(`/?categoryId=${currentCategoryId}&page=1`)}`;
  return (
    <aside ref={sidebar} className="home-sidebar" data-sticky={sticky} aria-label="阅读与分类">
      <section className="sidebar-panel sidebar-profile" aria-labelledby="sidebar-profile-title">
        <h2 id="sidebar-profile-title">个人信息</h2>
        {profile.status === "loading" && <p role="status">正在加载个人信息…</p>}
        {profile.status === "guest" && <><p>登录后管理你的阅读收藏。</p><Link className="focus-link" href={loginHref}>登录账号</Link></>}
        {profile.status === "error" && <SidebarError label="个人信息加载失败" onRetry={() => void load("profile")} />}
        {profile.status === "ready" && profile.data && <>
          <div className="sidebar-profile__identity">
            <SafeNewsImage className="sidebar-avatar" src={profile.data.avatar} alt="个人头像" width={56} height={56} fallbackLabel="我" />
            <div><strong>{profile.data.nickname || profile.data.username}</strong><p>欢迎回来</p></div>
          </div>
          <div className="sidebar-links"><Link className="focus-link" href="/account/profile">个人资料</Link><Link className="focus-link" href="/account/favorites">我的收藏</Link></div>
        </>}
      </section>
      <section className="sidebar-panel" aria-labelledby="sidebar-categories-title">
        <h2 id="sidebar-categories-title">新闻分类</h2>
        <CategoryNav categories={categories} currentCategoryId={currentCategoryId} />
      </section>
      <section className="sidebar-panel sidebar-history" aria-labelledby="sidebar-history-title">
        <h2 id="sidebar-history-title">最近浏览</h2>
        {history.status === "loading" && <p role="status">正在加载浏览记录…</p>}
        {history.status === "guest" && <p>登录后可查看最近浏览的新闻。</p>}
        {history.status === "error" && <SidebarError label="浏览记录加载失败" onRetry={() => void load("history")} />}
        {history.status === "ready" && history.data && <>
          {history.data.list.length ? <ul className="sidebar-history__list">{history.data.list.slice(0, 3).map((item) => <li key={item.historyId}>
            <Link className="focus-link" prefetch={false} href={`/news/${item.newsId}`}>
              <span>{item.title}</span><time dateTime={item.lastViewAt}>{formatBrowseTime(item.lastViewAt)}</time>
            </Link>
          </li>)}</ul> : <p>还没有浏览记录，读一篇感兴趣的新闻吧。</p>}
          <Link className="focus-link" href="/account/history">查看全部历史</Link>
        </>}
      </section>
    </aside>
  );
}

function SidebarError({ label, onRetry }: { label: string; onRetry: () => void }) {
  return <div className="sidebar-error"><p role="status">{label}</p><button type="button" onClick={onRetry}>重试</button></div>;
}

function formatBrowseTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "浏览时间未知";
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}
