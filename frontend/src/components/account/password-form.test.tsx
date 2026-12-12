import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PasswordForm } from "./password-form";

const replace = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push }) }));

afterEach(() => {
  replace.mockReset();
  push.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("blocks mismatched password confirmation", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  render(<PasswordForm />);

  await userEvent.type(screen.getByLabelText("旧密码"), "password123");
  await userEvent.type(screen.getByLabelText("新密码"), "password456");
  await userEvent.type(screen.getByLabelText("确认新密码"), "password789");
  await userEvent.click(screen.getByRole("button", { name: "修改密码" }));

  expect(screen.getByText("两次输入的新密码不一致")).toBeVisible();
  expect(screen.getByLabelText("确认新密码")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.getByLabelText("确认新密码")).toHaveFocus();
  expect(request).not.toHaveBeenCalled();
});

it("submits exact password keys and returns to login after success", async () => {
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "修改密码成功，请重新登录", data: null }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);
  const storageSpy = vi.spyOn(Storage.prototype, "setItem");
  render(<PasswordForm />);

  await userEvent.type(screen.getByLabelText("旧密码"), "password123");
  await userEvent.type(screen.getByLabelText("新密码"), "password456");
  await userEvent.type(screen.getByLabelText("确认新密码"), "password456");
  await userEvent.click(screen.getByRole("button", { name: "修改密码" }));

  expect(request).toHaveBeenCalledWith("/api/users/password", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      oldPassword: "password123",
      newPassword: "password456",
      confirmPassword: "password456",
    }),
  });
  expect(replace).toHaveBeenCalledWith("/login?passwordChanged=1");
  expect(storageSpy).not.toHaveBeenCalled();
});

it("maps backend validation errors to password fields without logging values", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 422,
          message: "请求参数校验失败",
          data: [
            {
              location: ["body", "newPassword"],
              message: "新密码至少需要 8 位",
              type: "string_too_short",
            },
          ],
        }),
        { status: 422 },
      ),
    ),
  );
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  render(<PasswordForm />);

  await userEvent.type(screen.getByLabelText("旧密码"), "password123");
  await userEvent.type(screen.getByLabelText("新密码"), "password456");
  await userEvent.type(screen.getByLabelText("确认新密码"), "password456");
  await userEvent.click(screen.getByRole("button", { name: "修改密码" }));

  const newPassword = screen.getByLabelText("新密码");
  expect(await screen.findByText("新密码至少需要 8 位")).toBeVisible();
  expect(newPassword).toHaveAttribute("aria-invalid", "true");
  expect(newPassword).toHaveFocus();
  expect(log).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
});

it("shows a form-level password message for an unmappable 422 issue", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 422,
          message: "新密码不能与旧密码相同",
          data: [
            {
              location: ["body"],
              message: "密码组合无效",
              type: "value_error",
            },
          ],
        }),
        { status: 422 },
      ),
    ),
  );
  render(<PasswordForm />);

  await userEvent.type(screen.getByLabelText("旧密码"), "password123");
  await userEvent.type(screen.getByLabelText("新密码"), "password456");
  await userEvent.type(screen.getByLabelText("确认新密码"), "password456");
  await userEvent.click(screen.getByRole("button", { name: "修改密码" }));

  expect(await screen.findByRole("status")).toHaveTextContent(
    "新密码不能与旧密码相同",
  );
});

it("keeps password inputs without replaying an uncertain password change", async () => {
  const request = vi
    .fn()
    .mockRejectedValueOnce(new Error("Bearer backend-secret"));
  vi.stubGlobal("fetch", request);
  render(<PasswordForm />);

  await userEvent.type(screen.getByLabelText("旧密码"), "password123");
  await userEvent.type(screen.getByLabelText("新密码"), "password456");
  await userEvent.type(screen.getByLabelText("确认新密码"), "password456");
  await userEvent.click(screen.getByRole("button", { name: "修改密码" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("结果可能已生效");
  expect(screen.getByLabelText("旧密码")).toHaveValue("password123");
  expect(screen.getByLabelText("新密码")).toHaveValue("password456");

  await userEvent.click(screen.getByRole("button", { name: "前往登录" }));
  expect(request).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith("/login?passwordChanged=1");
});
