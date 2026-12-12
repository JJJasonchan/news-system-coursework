import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

function declarationsFor(selector: string) {
  return Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    .filter((match) =>
      match[1]
        .split(",")
        .map((item) => item.trim())
        .includes(selector),
    )
    .map((match) => match[2]);
}

it("keeps every primary shell target at least 44px tall", () => {
  expect(css).toContain("--interactive-target: 44px;");

  for (const selector of [
    ".skip-link",
    ".brand",
    ".desktop-nav .focus-link",
    ".account-link",
    ".theme-control select",
  ]) {
    expect(declarationsFor(selector).join("\n"), selector).toContain(
      "min-height: var(--interactive-target);",
    );
  }
});

it("keeps the compact mobile brand target at least 44px wide", () => {
  expect(declarationsFor(".brand").join("\n")).toContain(
    "min-width: var(--interactive-target);",
  );
});

it("globally reduces animation and transition motion when requested", () => {
  const reducedMotionDeclarations = declarationsFor("*::after").join("\n");

  expect(reducedMotionDeclarations).toContain("animation-duration: 0.01ms !important;");
  expect(reducedMotionDeclarations).toContain("animation-iteration-count: 1 !important;");
  expect(reducedMotionDeclarations).toContain("transition-duration: 0.01ms !important;");
});

it("keeps shared recovery actions reachable and loading geometry stable", () => {
  expect(declarationsFor(".inline-error button").join("\n")).toContain(
    "min-height: var(--interactive-target);",
  );
  expect(declarationsFor(".loading-skeleton__visual").join("\n")).toContain(
    "display: grid;",
  );
  expect(declarationsFor(".loading-feature").join("\n")).toContain(
    "height: 360px;",
  );
  expect(declarationsFor(".loading-card").join("\n")).toContain(
    "aspect-ratio: 4 / 3;",
  );
});
