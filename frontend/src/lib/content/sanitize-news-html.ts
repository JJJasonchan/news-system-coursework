import "server-only";

import sanitizeHtml from "sanitize-html";
import { safeHttpUrl } from "./safe-url";

const allowedTags = [
  "p",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "blockquote",
  "figure",
  "figcaption",
  "br",
  "pre",
  "code",
  "a",
  "img",
];

const allowedAttributes = {
  a: ["href", "title", "target", "rel"],
  img: ["src", "alt", "title", "width", "height", "loading"],
};

export function sanitizeNewsHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags,
    allowedAttributes,
    allowedSchemes: ["http", "https"],
    allowProtocolRelative: false,
    exclusiveFilter: (frame) =>
      frame.tag === "img" && typeof frame.attribs.src !== "string",
    transformTags: {
      a: (_tagName, attributes) => {
        const attribs = { ...attributes };
        const href = safeHttpUrl(attribs.href);
        if (href) attribs.href = href;
        else delete attribs.href;

        return {
          tagName: "a",
          attribs: {
            ...attribs,
            target: "_blank",
            rel: "noopener noreferrer",
          },
        };
      },
      img: (_tagName, attributes) => {
        const attribs = { ...attributes };
        const src = safeHttpUrl(attribs.src);
        if (src) attribs.src = src;
        else delete attribs.src;

        return { tagName: "img", attribs };
      },
    },
  });
}
