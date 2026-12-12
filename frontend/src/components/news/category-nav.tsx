import Link from "next/link";
import type { Category } from "@/lib/api/contracts";

export function CategoryNav({
  categories,
  currentCategoryId,
}: {
  categories: Category[];
  currentCategoryId: number;
}) {
  return (
    <nav className="category-nav" aria-label="新闻分类">
      <div className="category-nav__track">
        {categories.map((category) => {
          const isCurrent = category.id === currentCategoryId;

          return (
            <Link
              aria-current={isCurrent ? "page" : undefined}
              className="category-nav__link focus-link"
              href={`/?categoryId=${category.id}&page=1`}
              key={category.id}
            >
              {category.name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
