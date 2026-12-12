import { issuesToFieldErrors } from "./field-errors";

it("maps FastAPI locations to camelCase form fields", () => {
  expect(
    issuesToFieldErrors([
      {
        location: ["body", "newPassword"],
        message: "至少 8 个字符",
        type: "string_too_short",
      },
    ]),
  ).toEqual({ newPassword: "至少 8 个字符" });
});

it("keeps the first message for each field and ignores form-level issues", () => {
  expect(
    issuesToFieldErrors([
      { location: ["body"], message: "表单无效", type: "value_error" },
      { location: ["body", "email"], message: "邮箱无效", type: "value_error" },
      { location: ["body", "email"], message: "重复消息", type: "value_error" },
    ]),
  ).toEqual({ email: "邮箱无效" });
});
