import importlib
import unittest

try:
    catalog = importlib.import_module("scripts.news_copy_catalog")
except ModuleNotFoundError:
    catalog = None


BANNED_TERMS = ("测试", "模拟", "本地开发", "不对应真实")
EXPECTED_CATEGORIES = {
    "头条",
    "社会",
    "国内",
    "国际",
    "娱乐",
    "体育",
    "科技",
    "财经",
}


class NewsCopyCatalogTests(unittest.TestCase):
    def require_module(self):
        self.assertIsNotNone(catalog, "scripts.news_copy_catalog must exist")
        return catalog

    def test_each_category_has_twenty_unique_editorial_titles(self):
        module = self.require_module()

        self.assertEqual(set(module.NEWS_TITLE_CATALOG), EXPECTED_CATEGORIES)
        all_titles = []
        for category_name, titles in module.NEWS_TITLE_CATALOG.items():
            with self.subTest(category=category_name):
                self.assertEqual(len(titles), 20)
                self.assertEqual(len(set(titles)), 20)
                self.assertTrue(all(8 <= len(title) <= 80 for title in titles))
            all_titles.extend(titles)

        self.assertEqual(len(set(all_titles)), 160)
        self.assertFalse(
            any(term in title for title in all_titles for term in BANNED_TERMS)
        )

    def test_category_metadata_uses_normal_visible_copy(self):
        module = self.require_module()

        self.assertEqual(set(module.CATEGORY_COPY), EXPECTED_CATEGORIES)
        for category_name, metadata in module.CATEGORY_COPY.items():
            visible_copy = (
                f"{metadata.source_name} {metadata.author} "
                f"{metadata.summary_template}"
            )
            with self.subTest(category=category_name):
                self.assertFalse(
                    any(term in visible_copy for term in BANNED_TERMS)
                )
                self.assertNotEqual(metadata.source_name, "头条新闻长文测试数据")
                self.assertNotEqual(metadata.author, "测试内容编辑部")

    def test_seed_catalog_has_eleven_additional_normal_titles_per_category(self):
        module = self.require_module()

        self.assertTrue(
            hasattr(module, "SEED_TITLE_CATALOG"),
            "scripts.news_copy_catalog.SEED_TITLE_CATALOG must exist",
        )
        self.assertEqual(set(module.SEED_TITLE_CATALOG), EXPECTED_CATEGORIES)
        long_titles = {
            title
            for titles in module.NEWS_TITLE_CATALOG.values()
            for title in titles
        }
        seed_titles = []
        for category_name, titles in module.SEED_TITLE_CATALOG.items():
            with self.subTest(category=category_name):
                self.assertEqual(len(titles), 11)
                self.assertEqual(len(set(titles)), 11)
                self.assertTrue(all(8 <= len(title) <= 80 for title in titles))
            seed_titles.extend(titles)

        self.assertEqual(len(set(seed_titles)), 88)
        self.assertTrue(long_titles.isdisjoint(seed_titles))
        self.assertFalse(
            any(term in title for title in seed_titles for term in BANNED_TERMS)
        )


if __name__ == "__main__":
    unittest.main()
