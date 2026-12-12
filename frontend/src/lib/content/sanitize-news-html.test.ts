import { sanitizeNewsHtml } from "./sanitize-news-html";

it("removes scripts, event handlers, and dangerous protocols", () => {
  const dirty =
    '<p onclick="alert(1)">正文</p><script>alert(1)</script><a href="javascript:alert(1)">危险</a>';
  const clean = sanitizeNewsHtml(dirty);

  expect(clean).toContain("<p>正文</p>");
  expect(clean).not.toMatch(/script|onclick|javascript:/i);
});

it("keeps safe article markup and hardens outbound links", () => {
  const clean = sanitizeNewsHtml(
    '<h2>标题</h2><a href="https://news.example/source" title="来源">来源</a><img src="https://news.example/image.jpg" alt="配图"><iframe src="https://evil.example"></iframe>',
  );

  expect(clean).toContain("<h2>标题</h2>");
  expect(clean).toContain('href="https://news.example/source"');
  expect(clean).toContain('target="_blank"');
  expect(clean).toContain('rel="noopener noreferrer"');
  expect(clean).toContain('src="https://news.example/image.jpg"');
  expect(clean).not.toMatch(/iframe/i);
});

it("rejects protocol-relative and relative article URLs", () => {
  const clean = sanitizeNewsHtml(
    '<a href="//evil.example/path">链接</a><img src="//evil.example/image.jpg"><a href="/relative">相对链接</a><img src="/relative.jpg">',
  );

  expect(clean).not.toMatch(/\/\/evil\.example/);
  expect(clean).not.toMatch(/\/relative/);
  expect(clean).not.toMatch(/<img/i);
});
