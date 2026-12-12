import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeControl } from "./theme-control";

it("writes the non-sensitive theme cookie and updates the document", () => {
  render(<ThemeControl initialMode="system" />);
  fireEvent.change(screen.getByLabelText("主题模式"), {
    target: { value: "dark" },
  });
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(document.cookie).toContain("fake_news_theme=dark");
});

it("keeps the compact selector labelled, keyboard-focusable, and synchronized", async () => {
  const user = userEvent.setup();
  render(<ThemeControl initialMode="light" compact />);
  const select = screen.getByRole("combobox", { name: "主题模式" });

  expect(select.closest("label")).toHaveClass("theme-control--compact");
  expect(select).toHaveAttribute("title", "主题模式");
  await user.tab();
  expect(select).toHaveFocus();
  await user.selectOptions(select, "dark");
  expect(select).toHaveValue("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(document.cookie).toContain("fake_news_theme=dark");
});

it("synchronizes theme changes across controls on the same page", async () => {
  const user = userEvent.setup();
  render(
    <>
      <ThemeControl initialMode="light" />
      <ThemeControl initialMode="light" compact />
    </>,
  );
  const [regularSelect, compactSelect] = screen.getAllByRole("combobox", {
    name: "主题模式",
  });

  await user.selectOptions(regularSelect, "dark");

  expect(regularSelect).toHaveValue("dark");
  expect(compactSelect).toHaveValue("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(document.cookie).toContain("fake_news_theme=dark");
});
