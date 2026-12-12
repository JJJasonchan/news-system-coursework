from typing import Any

from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse


# 成功响应
def success_response(data=None, message: str = "成功"):
    return {"code": 200, "message": message, "data": data}


# 失败响应：同时统一 HTTP 状态码和 JSON 响应结构。
def error_response(
    *,
    status_code: int,
    message: str,
    data: Any = None,
) -> JSONResponse:
    content = {
        "code": status_code,
        "message": message,
        "data": data,
    }

    # jsonable_encoder 用于处理 Pydantic 模型、datetime 等不能直接 JSON 序列化的对象。
    return JSONResponse(
        status_code=status_code,
        content=jsonable_encoder(content),
    )
