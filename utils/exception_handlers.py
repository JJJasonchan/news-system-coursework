import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError, ResponseValidationError
from sqlalchemy.exc import IntegrityError, OperationalError, SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

from utils.response import error_response

# 使用当前模块名作为日志器名称，便于定位异常来源。
logger = logging.getLogger(__name__)


def register_exception_handlers(app: FastAPI) -> None:
    """注册全局异常处理器。

    将不同类型的异常转换为统一的 code/message/data 响应结构。
    """

    # 同时处理业务中主动抛出的 HTTPException，以及框架产生的 404、405 等异常。
    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request,
        exc: StarletteHTTPException,
    ):
        return error_response(
            status_code=exc.status_code,
            message=str(exc.detail),
        )

    # 处理请求体、查询参数或路径参数的 Pydantic 校验错误。
    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request,
        exc: RequestValidationError,
    ):
        # 不回传 input 字段，避免将密码等原始请求数据返回给客户端。
        errors = [
            {
                "location": list(error["loc"]),
                "message": error["msg"],
                "type": error["type"],
            }
            for error in exc.errors()
        ]

        return error_response(
            status_code=422,
            message="请求参数校验失败",
            data=errors,
        )

    # 响应数据不符合 response_model 时，说明后端返回结构存在问题。
    @app.exception_handler(ResponseValidationError)
    async def response_validation_exception_handler(
        request: Request,
        exc: ResponseValidationError,
    ):
        # 记录具体校验错误供开发者排查，对客户端只返回通用信息。
        logger.error(
            "响应数据校验失败",
            exc_info=(type(exc), exc, exc.__traceback__),
        )

        return error_response(
            status_code=500,
            message="服务器响应数据格式错误",
        )

    # 处理唯一约束、外键约束和非空约束等数据库完整性错误。
    @app.exception_handler(IntegrityError)
    async def integrity_exception_handler(
        request: Request,
        exc: IntegrityError,
    ):
        # 记录完整 traceback，但不向客户端暴露 SQL 或表结构。
        logger.error(
            "数据库唯一约束或完整性约束异常",
            exc_info=(type(exc), exc, exc.__traceback__),
        )

        return error_response(
            status_code=409,
            message="数据已存在或存在约束冲突",
        )

    # 处理数据库无法连接、连接中断或超时等运行异常。
    @app.exception_handler(OperationalError)
    async def database_operational_exception_handler(
        request: Request,
        exc: OperationalError,
    ):
        logger.error(
            "数据库连接或运行异常",
            exc_info=(type(exc), exc, exc.__traceback__),
        )

        return error_response(
            status_code=503,
            message="数据库服务暂时不可用",
        )

    # 兜底处理其他 SQLAlchemy 异常，例如 SQL 执行或会话状态错误。
    @app.exception_handler(SQLAlchemyError)
    async def sqlalchemy_exception_handler(
        request: Request,
        exc: SQLAlchemyError,
    ):
        logger.error(
            "数据库操作异常",
            exc_info=(type(exc), exc, exc.__traceback__),
        )

        return error_response(
            status_code=500,
            message="数据库操作失败",
        )

    # 兜底处理其他未预期异常，对外只返回通用错误信息。
    @app.exception_handler(Exception)
    async def general_exception_handler(
        request: Request,
        exc: Exception,
    ):
        # 详细错误仅写入服务端日志，便于调试并避免泄露内部信息。
        logger.error(
            "未处理的服务器异常",
            exc_info=(type(exc), exc, exc.__traceback__),
        )

        return error_response(
            status_code=500,
            message="服务器内部错误",
        )
