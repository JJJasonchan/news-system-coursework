import { fireEvent, render, screen } from "@testing-library/react";
import { SafeNewsImage } from "./safe-news-image";

it("shows a themed fallback instead of rendering an unsafe image URL", () => {
  render(
    <SafeNewsImage
      alt="新闻封面"
      height={900}
      src="javascript:alert(1)"
      width={1600}
    />,
  );

  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(document.querySelector(".safe-news-image__fallback")).toBeVisible();
});
it("replaces a failed remote image with the fallback", () => {
  render(
    <SafeNewsImage
      alt="新闻封面"
      height={900}
      src="https://news.example/cover.jpg"
      width={1600}
    />,
  );

  fireEvent.error(screen.getByRole("img", { name: "新闻封面" }));

  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(document.querySelector(".safe-news-image__fallback")).toBeVisible();
});
