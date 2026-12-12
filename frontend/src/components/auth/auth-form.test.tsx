import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthForm } from "./auth-form";

const replace = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push }) }));

afterEach(() => {
  replace.mockReset();
  push.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("submits credentials without storing the returned session in browser storage", async () => {
  let resolveResponse!: (value: Response) => void;
  const responsePromise = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });
  vi.stubGlobal("fetch", vi.fn(() => responsePromise));
  const localSpy = vi.spyOn(Storage.prototype, "setItem");

  render(<AuthForm mode="login" returnTo="/" />);
  await userEvent.type(screen.getByLabelText("用户名"), "reader_01");
  await userEvent.type(screen.getByLabelText("密码"), "password123");
  await userEvent.click(screen.getByRole("button", { name: "登录" }));

  expect(screen.getByRole("button", { name: "登录中…" })).toBeDisabled();

  resolveResponse(
    new Response(
      JSON.stringify({
        code: 200,
        message: "登录成功",
        data: { userInfo: { id: 1, username: "reader_01" } },
      }),
      { status: 200 },
    ),
  );

  await screen.findByText("登录成功");
  expect(localSpy).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith("/");
});

it("toggles password visibility without changing the password value", async () => {
  render(<AuthForm mode="register" returnTo="/" />);
  const password = screen.getByLabelText("密码");

  await userEvent.type(password, "password123");
  await userEvent.click(screen.getByRole("button", { name: "显示密码" }));

  expect(password).toHaveAttribute("type", "text");
  expect(password).toHaveValue("password123");
  expect(screen.getByRole("button", { name: "隐藏密码" })).toBeInTheDocument();
});

it("maps backend validation details to their fields without navigating", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 422,
          message: "请求参数校验失败",
          data: [
            {
              location: ["body", "username"],
              message: "用户名格式不正确",
              type: "string_pattern_mismatch",
            },
            {
              location: ["body", "password"],
              message: "密码至少需要 8 位",
              type: "string_too_short",
            },
            {
              location: ["body"],
              message: "表单数据无效",
              type: "value_error",
            },
          ],
        }),
        { status: 422 },
      ),
    ),
  );

  render(<AuthForm mode="register" returnTo="/favorites" />);
  await userEvent.type(screen.getByLabelText("用户名"), "reader_01");
  await userEvent.type(screen.getByLabelText("密码"), "password123");
  await userEvent.click(screen.getByRole("button", { name: "注册" }));

  const username = screen.getByLabelText("用户名");
  const password = screen.getByLabelText("密码");
  await screen.findByText("用户名格式不正确");

  expect(username).toHaveAttribute("aria-invalid", "true");
  expect(username).toHaveFocus();
  expect(username).toHaveAttribute(
    "aria-describedby",
    "register-username-errors",
  );
  expect(document.getElementById("register-username-errors")).toHaveTextContent(
    "用户名格式不正确",
  );
  expect(password).toHaveAttribute("aria-invalid", "true");
  expect(password).toHaveAttribute(
    "aria-describedby",
    "register-password-errors",
  );
  expect(document.getElementById("register-password-errors")).toHaveTextContent(
    "密码至少需要 8 位",
  );
  const formErrors = screen.getByRole("list", { name: "表单错误" });
  expect(formErrors).toHaveTextContent("表单数据无效");
  expect(formErrors).not.toHaveTextContent("用户名格式不正确");
  expect(formErrors).not.toHaveTextContent("密码至少需要 8 位");
  expect(screen.queryByText("请求参数校验失败")).not.toBeInTheDocument();
  expect(replace).not.toHaveBeenCalled();
});

it("keeps credentials and retries a temporary service failure", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 503, message: "internal upstream detail", data: null }),
        { status: 503 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 200, message: "登录成功", data: {} }),
        { status: 200 },
      ),
    );
  vi.stubGlobal("fetch", request);

  render(<AuthForm mode="login" returnTo="/" />);
  const username = screen.getByLabelText("用户名");
  const password = screen.getByLabelText("密码");
  await userEvent.type(username, "reader_01");
  await userEvent.type(password, "password123");
  await userEvent.click(screen.getByRole("button", { name: "登录" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("服务暂时不可用");
  expect(screen.getByRole("alert")).not.toHaveTextContent("upstream detail");
  expect(username).toHaveValue("reader_01");
  expect(password).toHaveValue("password123");

  await userEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(request).toHaveBeenCalledTimes(2);
  expect(replace).toHaveBeenCalledWith("/");
});

it("does not replay an uncertain registration and sends the user to login", async () => {
  const request = vi.fn().mockRejectedValue(new Error("backend-secret"));
  vi.stubGlobal("fetch", request);

  render(<AuthForm mode="register" returnTo="/account/favorites" />);
  await userEvent.type(screen.getByLabelText("用户名"), "reader_01");
  await userEvent.type(screen.getByLabelText("密码"), "password123");
  await userEvent.click(screen.getByRole("button", { name: "注册" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("结果可能已生效");
  expect(screen.getByRole("alert")).not.toHaveTextContent("backend-secret");
  await userEvent.click(screen.getByRole("button", { name: "前往登录" }));

  expect(request).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith(
    "/login?returnTo=%2Faccount%2Ffavorites",
  );
});
