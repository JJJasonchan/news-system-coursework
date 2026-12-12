import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FavoriteButton } from "./favorite-button";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

afterEach(() => {
  mockPush.mockReset();
  vi.unstubAllGlobals();
});

it("redirects an unauthenticated user without issuing a mutation", async () => {
  vi.stubGlobal("fetch", vi.fn());

  render(
    <FavoriteButton
      newsId={7}
      initialFavorite={false}
      authenticated={false}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));

  expect(fetch).not.toHaveBeenCalled();
  expect(mockPush).toHaveBeenCalledWith("/login?returnTo=%2Fnews%2F7");
});

it("waits for a successful add before showing the favorite state", async () => {
  let resolveResponse!: (response: Response) => void;
  const request = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        resolveResponse = resolve;
      }),
  );
  vi.stubGlobal("fetch", request);

  render(
    <FavoriteButton
      newsId={7}
      initialFavorite={false}
      authenticated={true}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));

  expect(request).toHaveBeenCalledWith("/api/favorite/add?newsId=7", {
    method: "POST",
  });
  expect(screen.getByRole("button", { name: "收藏中…" })).toBeDisabled();
  expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");

  await act(async () => {
    resolveResponse(
      new Response(
        JSON.stringify({ code: 200, message: "添加收藏成功", data: null }),
        { status: 200 },
      ),
    );
  });

  expect(
    await screen.findByRole("button", { name: "已收藏" }),
  ).toHaveAttribute("aria-pressed", "true");
});

it("uses DELETE and waits for success before removing a favorite", async () => {
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "取消收藏成功", data: null }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);

  render(
    <FavoriteButton
      newsId={7}
      initialFavorite={true}
      authenticated={true}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "已收藏" }));

  expect(request).toHaveBeenCalledWith("/api/favorite/remove?newsId=7", {
    method: "DELETE",
  });
  expect(
    await screen.findByRole("button", { name: "收藏" }),
  ).toHaveAttribute("aria-pressed", "false");
});

it("reconciles a 409 response with the backend favorite state", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 409, message: "已收藏", data: null }),
        { status: 409 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 200,
          message: "检查收藏状态成功",
          data: { isFavorite: true },
        }),
        { status: 200 },
      ),
    );
  vi.stubGlobal("fetch", request);

  render(
    <FavoriteButton
      newsId={7}
      initialFavorite={false}
      authenticated={true}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));

  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(request).toHaveBeenNthCalledWith(
    2,
    "/api/favorite/check?newsId=7",
    { method: "GET" },
  );
  expect(
    await screen.findByRole("button", { name: "已收藏" }),
  ).toHaveAttribute("aria-pressed", "true");
});

it("retries only the favorite check when reconciliation is temporarily unavailable", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 409, message: "已收藏", data: null }),
        { status: 409 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 503, message: "upstream detail", data: null }),
        { status: 503 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 200,
          message: "检查收藏状态成功",
          data: { isFavorite: true },
        }),
        { status: 200 },
      ),
    );
  vi.stubGlobal("fetch", request);

  render(
    <FavoriteButton newsId={7} initialFavorite={false} authenticated />,
  );
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("服务暂时不可用");
  expect(screen.getByRole("alert")).not.toHaveTextContent("upstream detail");
  await userEvent.click(
    screen.getByRole("button", { name: "重新核对收藏状态" }),
  );

  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  expect(request).toHaveBeenNthCalledWith(1, "/api/favorite/add?newsId=7", {
    method: "POST",
  });
  expect(request).toHaveBeenNthCalledWith(2, "/api/favorite/check?newsId=7", {
    method: "GET",
  });
  expect(request).toHaveBeenNthCalledWith(3, "/api/favorite/check?newsId=7", {
    method: "GET",
  });
  expect(
    await screen.findByRole("button", { name: "已收藏" }),
  ).toHaveAttribute("aria-pressed", "true");
});

it("routes a stale authenticated session to login after a 401", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 401, message: "登录已失效", data: null }),
        { status: 401 },
      ),
    ),
  );

  render(
    <FavoriteButton
      newsId={7}
      initialFavorite={false}
      authenticated={true}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));

  await waitFor(() => {
    expect(mockPush).toHaveBeenCalledWith("/login?returnTo=%2Fnews%2F7");
  });
});

it("restores the action and shows sanitized feedback after a network failure", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("Bearer backend-secret")),
  );

  render(
    <FavoriteButton
      newsId={7}
      initialFavorite={false}
      authenticated={true}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("服务暂时不可用");
  expect(screen.getByRole("button", { name: "收藏" })).toBeEnabled();
  expect(screen.getByRole("alert")).not.toHaveTextContent("backend-secret");
});

it("retries a failed favorite mutation without changing the current state", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", request);

  render(
    <FavoriteButton newsId={7} initialFavorite={false} authenticated />,
  );
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("服务暂时不可用");
  expect(screen.getByRole("button", { name: "收藏" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await userEvent.click(screen.getByRole("button", { name: "重试" }));

  expect(request).toHaveBeenCalledTimes(2);
  expect(
    await screen.findByRole("button", { name: "已收藏" }),
  ).toHaveAttribute("aria-pressed", "true");
});

it("checks state instead of replaying an uncertain favorite removal", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 503, message: "暂时不可用", data: null }),
        { status: 503 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 200,
          message: "检查收藏状态成功",
          data: { isFavorite: false },
        }),
        { status: 200 },
      ),
    );
  vi.stubGlobal("fetch", request);

  render(
    <FavoriteButton newsId={7} initialFavorite authenticated />,
  );
  await userEvent.click(screen.getByRole("button", { name: "已收藏" }));

  await userEvent.click(
    await screen.findByRole("button", { name: "重新核对收藏状态" }),
  );

  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenNthCalledWith(1, "/api/favorite/remove?newsId=7", {
    method: "DELETE",
  });
  expect(request).toHaveBeenNthCalledWith(2, "/api/favorite/check?newsId=7", {
    method: "GET",
  });
  expect(
    await screen.findByRole("button", { name: "收藏" }),
  ).toHaveAttribute("aria-pressed", "false");
});
