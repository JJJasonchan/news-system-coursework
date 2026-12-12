import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserInfo } from "@/lib/api/contracts";
import { ProfileForm } from "./profile-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const user: UserInfo = {
  id: 1,
  username: "reader_01",
  nickname: "旧昵称",
  avatar: null,
  email: null,
  gender: 0,
  bio: null,
  phone: null,
};

afterEach(() => {
  replace.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("PATCHes only changed profile fields", async () => {
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        code: 200,
        message: "修改成功",
        data: { ...user, nickname: "新昵称" },
      }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);

  render(<ProfileForm user={user} />);
  await userEvent.clear(screen.getByLabelText("昵称"));
  await userEvent.type(screen.getByLabelText("昵称"), "新昵称");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(request).toHaveBeenCalledWith(
    "/api/users/info",
    expect.objectContaining({
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname: "新昵称" }),
    }),
  );
  expect(await screen.findByRole("status")).toHaveTextContent("修改成功");
});

it("preserves a null gender when another profile field changes", async () => {
  const nullGenderUser = { ...user, gender: null };
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        code: 200,
        message: "修改成功",
        data: { ...nullGenderUser, nickname: "新昵称" },
      }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);

  render(<ProfileForm user={nullGenderUser} />);
  expect(screen.getByLabelText("性别")).toHaveValue("");
  await userEvent.clear(screen.getByLabelText("昵称"));
  await userEvent.type(screen.getByLabelText("昵称"), "新昵称");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(request).toHaveBeenCalledWith(
    "/api/users/info",
    expect.objectContaining({ body: JSON.stringify({ nickname: "新昵称" }) }),
  );
});

it("submits gender zero when a user explicitly selects it from unset", async () => {
  const nullGenderUser = { ...user, gender: null };
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        code: 200,
        message: "修改成功",
        data: { ...nullGenderUser, gender: 0 },
      }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);

  render(<ProfileForm user={nullGenderUser} />);
  await userEvent.selectOptions(screen.getByLabelText("性别"), "0");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(request).toHaveBeenCalledWith(
    "/api/users/info",
    expect.objectContaining({ body: JSON.stringify({ gender: 0 }) }),
  );
});

it("refuses an empty profile PATCH", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);

  render(<ProfileForm user={user} />);
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(request).not.toHaveBeenCalled();
  expect(screen.getByRole("status")).toHaveTextContent("资料没有变化");
});

it("shows backend field errors accessibly and focuses the first invalid field", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 422,
          message: "请求参数校验失败",
          data: [
            {
              location: ["body", "email"],
              message: "邮箱格式不正确",
              type: "value_error",
            },
          ],
        }),
        { status: 422 },
      ),
    ),
  );

  render(<ProfileForm user={user} />);
  const email = screen.getByLabelText("邮箱");
  await userEvent.type(email, "invalid@example");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(await screen.findByText("邮箱格式不正确")).toBeVisible();
  expect(email).toHaveAttribute("aria-invalid", "true");
  expect(email).toHaveAttribute("aria-describedby", "profile-email-error");
  expect(email).toHaveFocus();
});

it("shows a form-level profile message for an unmappable 422 issue", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 422,
          message: "资料组合不符合要求",
          data: [
            {
              location: ["body"],
              message: "资料组合无效",
              type: "value_error",
            },
          ],
        }),
        { status: 422 },
      ),
    ),
  );

  render(<ProfileForm user={user} />);
  await userEvent.type(screen.getByLabelText("个人简介"), "新的简介");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(await screen.findByRole("status")).toHaveTextContent(
    "资料组合不符合要求",
  );
});

it("redirects an expired profile session without exposing credentials", async () => {
  const storageSpy = vi.spyOn(Storage.prototype, "setItem");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 401, message: "登录已失效", data: null }),
        { status: 401 },
      ),
    ),
  );

  render(<ProfileForm user={user} />);
  await userEvent.type(screen.getByLabelText("个人简介"), "新的简介");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(replace).toHaveBeenCalledWith(
    "/login?returnTo=%2Faccount%2Fprofile",
  );
  expect(storageSpy).not.toHaveBeenCalled();
});

it("keeps edited profile values and retries a 500 response", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 500, message: "database backend-secret", data: null }),
        { status: 500 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 200,
          message: "修改成功",
          data: { ...user, nickname: "保留的昵称" },
        }),
        { status: 200 },
      ),
    );
  vi.stubGlobal("fetch", request);

  render(<ProfileForm user={user} />);
  const nickname = screen.getByLabelText("昵称");
  await userEvent.clear(nickname);
  await userEvent.type(nickname, "保留的昵称");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("服务出现异常");
  expect(screen.getByRole("alert")).not.toHaveTextContent("backend-secret");
  expect(nickname).toHaveValue("保留的昵称");

  await userEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(request).toHaveBeenCalledTimes(2);
  expect(await screen.findByRole("status")).toHaveTextContent("修改成功");
});
