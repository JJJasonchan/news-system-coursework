import { ApiError } from "./errors";
import { fetchApi } from "./fetch-api";

describe("fetchApi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns data from the unified envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ code: 200, message: "成功", data: { id: 1 } }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    await expect(fetchApi<{ id: number }>("/api/users/info")).resolves.toEqual({ id: 1 });
  });

  it("throws a sanitized ApiError for backend errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: 503,
            message: "数据库服务暂时不可用",
            data: null,
          }),
          { status: 503, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const error = await fetchApi("/api/news/categories").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 503,
      message: "数据库服务暂时不可用",
    });
  });

  it("sanitizes network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed: http://internal")));

    await expect(fetchApi("/api/news/categories")).rejects.toMatchObject({
      status: 503,
      message: "服务暂时不可用",
      data: null,
    });
  });

  it("preserves existing ApiError instances", async () => {
    const expected = new ApiError(502, "上游服务不可用");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(expected));

    await expect(fetchApi("/api/news/categories")).rejects.toBe(expected);
  });

  it("sanitizes invalid JSON responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("not json", {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await expect(fetchApi("/api/news/categories")).rejects.toMatchObject({
      status: 500,
      message: "服务返回了无法识别的响应",
      data: null,
    });
  });

  it("sanitizes JSON responses without the unified envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "internal error" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await expect(fetchApi("/api/news/categories")).rejects.toMatchObject({
      status: 500,
      message: "服务返回了无法识别的响应",
      data: null,
    });
  });

  it("uses the envelope status for HTTP 200 backend errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ code: 409, message: "资源冲突", data: { id: 1 } }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    await expect(fetchApi("/api/news/categories")).rejects.toMatchObject({
      status: 409,
      message: "资源冲突",
      data: { id: 1 },
    });
  });

  it("rejects non-api and absolute paths", async () => {
    await expect(fetchApi("https://evil.example" as never)).rejects.toThrow("非法 API 路径");
  });
});
