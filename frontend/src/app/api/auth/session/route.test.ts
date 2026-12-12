import { GET } from "./route";

it("clears the HttpOnly session cookie before redirecting to login", async () => {
  const response = GET(
    new Request(
      "http://local/api/auth/session?returnTo=%2Faccount%2Fprofile",
    ),
  );

  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe(
    "http://local/login?returnTo=%2Faccount%2Fprofile",
  );
  expect(response.headers.get("set-cookie")).toContain("fake_news_session=");
  expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
});

it("does not accept an external return target", async () => {
  const response = GET(
    new Request(
      "http://local/api/auth/session?returnTo=https%3A%2F%2Fevil.example%2Fsteal",
    ),
  );

  expect(response.headers.get("location")).toBe(
    "http://local/login?returnTo=%2F",
  );
});
