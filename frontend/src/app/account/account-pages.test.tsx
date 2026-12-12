import { render, screen } from "@testing-library/react";
import { ApiError } from "@/lib/api/errors";
import AccountLayout from "./layout";
import ProfilePage from "./profile/page";
import SecurityPage from "./security/page";

const { protectedFetch, redirect, requireSession } = vi.hoisted(() => ({
  protectedFetch: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  requireSession: vi.fn(),
}));

vi.mock("@/lib/api/protected-fetch", () => ({ protectedFetch }));
vi.mock("@/lib/auth/session", () => ({ requireSession }));
vi.mock("next/navigation", () => ({
  redirect,
  usePathname: () => "/account/profile",
  useRouter: () => ({ replace: vi.fn() }),
}));

beforeEach(() => {
  requireSession.mockResolvedValue("server-token");
  protectedFetch.mockResolvedValue({
    id: 1,
    username: "reader_01",
    nickname: "读者",
    avatar: null,
    email: null,
    gender: 0,
    bio: null,
    phone: null,
  });
});

afterEach(() => {
  requireSession.mockReset();
  protectedFetch.mockReset();
  redirect.mockClear();
});

it("renders the responsive account shell around account content", () => {
  render(
    <AccountLayout>
      <p>账户内容</p>
    </AccountLayout>,
  );

  expect(screen.getByRole("navigation", { name: "个人中心" })).toBeVisible();
  expect(screen.getByText("账户内容")).toBeVisible();
});

it("protects the profile page with its exact return path before loading data", async () => {
  render(await ProfilePage());

  expect(requireSession).toHaveBeenCalledWith("/account/profile");
  expect(requireSession.mock.invocationCallOrder[0]).toBeLessThan(
    protectedFetch.mock.invocationCallOrder[0],
  );
  expect(protectedFetch).toHaveBeenCalledWith("/api/users/info", {
    method: "GET",
  });
  expect(screen.getByRole("heading", { name: "个人资料" })).toBeVisible();
  expect(screen.getByDisplayValue("reader_01")).toBeDisabled();
});

it("protects the security page with its exact return path", async () => {
  render(await SecurityPage());

  expect(requireSession).toHaveBeenCalledWith("/account/security");
  expect(protectedFetch).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: "账户安全" })).toBeVisible();
});

it("redirects an expired server profile session back to login", async () => {
  protectedFetch.mockRejectedValue(new ApiError(401, "登录已失效"));

  await expect(ProfilePage()).rejects.toThrow(
    "NEXT_REDIRECT:/api/auth/session?returnTo=%2Faccount%2Fprofile",
  );
  expect(redirect).toHaveBeenCalledWith(
    "/api/auth/session?returnTo=%2Faccount%2Fprofile",
  );
});

it("renders a safe retry page when profile loading returns 503", async () => {
  protectedFetch.mockRejectedValue(new ApiError(503, "private backend detail"));

  render(await ProfilePage());

  expect(
    screen.getByRole("heading", { name: "服务暂时不可用" }),
  ).toBeVisible();
  expect(screen.queryByText("private backend detail")).not.toBeInTheDocument();
});
