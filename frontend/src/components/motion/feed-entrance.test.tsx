import { render } from "@testing-library/react";
import { FeedEntrance } from "./feed-entrance";

it("staggered entry keeps delayed cards hidden, avoids replay on return, and honors reduced motion", () => {
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  const previous = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
  let reduced = false;
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  const cards = <><article className="image-card">新闻一</article><article className="image-card">新闻二</article><article className="image-card">新闻三</article></>;
  try {
    const { rerender, unmount } = render(<FeedEntrance feedKey="test:1">{cards}</FeedEntrance>);
    expect(animate).toHaveBeenCalledTimes(3);
    expect(animate.mock.calls[1]).toEqual([expect.any(Array), expect.objectContaining({ fill: "backwards", delay: 50 })]);
    rerender(<FeedEntrance feedKey="test:2">{cards}</FeedEntrance>);
    expect(cancel).toHaveBeenCalledTimes(3);
    expect(animate).toHaveBeenCalledTimes(4);
    rerender(<FeedEntrance feedKey="test:1">{cards}</FeedEntrance>);
    expect(animate).toHaveBeenCalledTimes(4);
    reduced = true;
    rerender(<FeedEntrance feedKey="test:3">{cards}</FeedEntrance>);
    expect(animate).toHaveBeenCalledTimes(4);
    unmount();
  } finally {
    if (previous) Object.defineProperty(Element.prototype, "animate", previous);
    else Reflect.deleteProperty(Element.prototype, "animate");
    vi.unstubAllGlobals();
  }
});
