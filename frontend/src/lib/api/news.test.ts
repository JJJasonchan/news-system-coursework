import { getNewsDetail } from "./news";

const api = vi.hoisted(() => ({ fetchApi: vi.fn() }));

vi.mock("./fetch-api", () => api);

it("fetches each detail without caching the view-counting request", async () => {
  api.fetchApi.mockResolvedValue({ detail: {}, relatedNews: [] });

  await getNewsDetail(17);

  expect(api.fetchApi).toHaveBeenCalledWith("/api/news/detail?newsId=17", {
    cache: "no-store",
  });
});
