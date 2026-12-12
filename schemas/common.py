from typing import Generic, TypeVar

from pydantic import BaseModel

DataT = TypeVar("DataT")


class ApiResponse(BaseModel, Generic[DataT]):
    """统一的 API 成功响应结构。"""

    code: int = 200
    message: str
    data: DataT | None = None
