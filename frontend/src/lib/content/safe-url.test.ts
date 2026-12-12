import { safeHttpUrl } from "./safe-url";

it.each(["https://news.example/a", "http://news.example/a"])(
  "accepts %s",
  (url) => expect(safeHttpUrl(url)).toBe(url),
);

it.each([
  "javascript:alert(1)",
  "data:text/html,x",
  "//evil.example",
  "not-a-url",
  null,
])("rejects %s", (url) => expect(safeHttpUrl(url)).toBeNull());
