import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountNav } from "./account-nav";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/account/profile",
  useRouter: () => ({ replace }),
}));

afterEach(() => {
  replace.mockReset();
  vi.unstubAllGlobals();
});

it("renders only the four account destinations and separates logout", () => {
  render(<AccountNav />);

  const navigation = screen.getByRole("navigation", { name: "个人中心" });
  expect(navigation).toHaveTextContent("个人资料");
  expect(navigation).toHaveTextContent("我的收藏");
  expect(navigation).toHaveTextContent("浏览历史");
  expect(navigation).toHaveTextContent("账户安全");
  expect(screen.getAllByRole("link")).toHaveLength(4);
  expect(screen.getByRole("link", { name: "个人资料" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByRole("button", { name: "退出登录" })).toHaveClass(
    "account-nav__logout",
  );
});

it("logs out through the BFF and returns to login", async () => {
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "退出登录成功", data: null }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);
  render(<AccountNav />);

  await userEvent.click(screen.getByRole("button", { name: "退出登录" }));

  expect(request).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
  expect(replace).toHaveBeenCalledWith("/login");
});
