import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppError from "@/app/error";
import AppLoading from "@/app/loading";
import NotFound from "@/app/not-found";
import { EmptyState } from "./empty-state";
import { InlineError } from "./inline-error";
import { LoadingSkeleton } from "./loading-skeleton";
import { ToastRegion } from "./toast-region";

it("keeps skeleton shapes hidden while announcing loading politely", () => {
  const { container } = render(<LoadingSkeleton cardCount={2} />);

  expect(screen.getByRole("status")).toHaveTextContent("正在加载");
  expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  expect(container.querySelector('[aria-hidden="true"]')).toHaveClass(
    "loading-skeleton__visual",
  );
  expect(container.querySelectorAll(".loading-card")).toHaveLength(2);
  expect(container.querySelector(".loading-feature")).toBeInTheDocument();
});

it("renders empty content as a labelled semantic section", () => {
  render(
    <EmptyState title="还没有收藏新闻" description="收藏会显示在这里。" />,
  );

  const region = screen.getByRole("region", { name: "还没有收藏新闻" });
  expect(region).toContainElement(
    screen.getByRole("heading", { name: "还没有收藏新闻" }),
  );
});

it("maps an inline service failure to a concrete retry", async () => {
  const retry = vi.fn();
  render(
    <InlineError status={503} onAction={retry} />,
  );

  expect(screen.getByRole("alert")).toHaveTextContent("服务暂时不可用");
  await userEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(retry).toHaveBeenCalledOnce();
});

it("announces toast updates politely without creating a focus target", () => {
  render(<ToastRegion message="保存成功" />);

  const status = screen.getByRole("status");
  expect(status).toHaveAttribute("aria-live", "polite");
  expect(status).toHaveAttribute("aria-atomic", "true");
  expect(status).not.toHaveAttribute("tabindex");
});

it("uses the route error reset callback and hides error internals", async () => {
  const reset = vi.fn();
  render(
    <AppError
      error={new Error("database password backend-secret")}
      reset={reset}
    />,
  );

  expect(screen.getByRole("heading", { name: "服务出现异常" })).toBeVisible();
  expect(screen.queryByText(/backend-secret/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(reset).toHaveBeenCalledOnce();
});

it("uses shared loading and not-found states for app routes", () => {
  const { container, rerender } = render(<AppLoading />);
  expect(screen.getByRole("status")).toHaveTextContent("正在加载");
  expect(container.querySelector(".loading-feature")).toBeInTheDocument();

  rerender(<NotFound />);
  expect(
    screen.getByRole("heading", { name: "没有找到这条新闻" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "返回新闻首页" })).toHaveAttribute(
    "href",
    "/",
  );
});
