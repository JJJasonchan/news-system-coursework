import { SITE_CONFIG } from "./site-config";

describe("SITE_CONFIG", () => {
  it("uses the approved Chinese Fake News identity", () => {
    expect(SITE_CONFIG).toEqual({
      name: "Fake News",
      locale: "zh-CN",
      description: "面向中文读者的现代新闻阅读平台",
    });
  });
});
