# 新闻相关的缓存方法
from typing import Any, Dict, List

from config.cache_config import get_cache_list, set_cache

CATEGORIES_KEY ="new:categories"    # 新闻分类缓存key

# 获取新闻分类
async def get_cache_categories():
    return await get_cache_list(CATEGORIES_KEY)

# 写入新闻分类缓存
async def set_cache_categories(data:List[Dict[str,Any]],expire:int=7200):
    return await set_cache(CATEGORIES_KEY,data,expire)