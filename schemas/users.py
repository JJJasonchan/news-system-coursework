from typing import Literal

from pydantic import (
    AliasChoices,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    model_validator,
)


# 注册请求体模型
class UserRequest(BaseModel):
    username: str = Field(
        min_length=3,
        max_length=50,
        pattern=r"^[a-zA-Z0-9_]+$",
        description="用户名",
    )
    password: str = Field(
        min_length=8,
        max_length=128,
        description="原始密码",
    )


# 创建用户请求体模型
# class CreateUserRequest(BaseModel):
#     """创建用户请求体。"""

#     # 模型配置
#     model_config = ConfigDict(str_strip_whitespace=True)

#     username: str = Field(
#         min_length=3,
#         max_length=50,
#         pattern=r"^[a-zA-Z0-9_]+$",
#         description="用户名",
#     )

#     password: str = Field(
#         min_length=8,
#         max_length=128,
#         description="原始密码",
#     )

#     nickname: str | None = Field(
#         default=None,
#         max_length=50,
#         description="昵称",
#     )

#     avatar_url: HttpUrl | None = Field(
#         default=None,
#         description="头像地址",
#     )

#     email: EmailStr | None = Field(
#         default=None,
#         description="邮箱",
#     )

#     gender: Literal[0, 1, 2] | None = Field(
#         default=None,
#         description="性别：0未知，1男，2女",
#     )

#     bio: str | None = Field(
#         default=None,
#         max_length=255,
#         description="个人简介",
#     )

#     phone: str | None = Field(
#         default=None,
#         min_length=6,
#         max_length=20,
#         pattern=r"^\+?[0-9]+$",
#         description="手机号",
#     )


class UserInfoTResponse(BaseModel):
    """用户信息响应体。"""

    # 模型配置,让pydantic从orm模型中自动生成响应数据
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(description="用户ID")
    username: str = Field(max_length=50, description="用户名")
    nickname: str | None = Field(
        default=None,
        max_length=50,
        description="昵称",
    )
    avatar_url: str | None = Field(
        default=None,
        max_length=500,
        description="头像URL",
        validation_alias=AliasChoices("avatar", "avatar_url"),
        serialization_alias="avatar",
    )
    email: EmailStr | None = Field(
        default=None,
        description="邮箱",
    )
    gender: int | None = Field(
        default=None,
        ge=0,
        le=2,
        description="性别：0未知，1男，2女",
    )
    bio: str | None = Field(
        default=None,
        max_length=255,
        description="个人简介",
    )
    phone: str | None = Field(
        default=None,
        max_length=20,
        description="手机号",
    )


# 认证接口响应中的 data 数据类型
class UserAuthData(BaseModel):
    token: str
    user_info: UserInfoTResponse = Field(
        serialization_alias="userInfo",
    )


class UserInfoUpdate(BaseModel):
    """修改当前用户资料的请求体。"""

    model_config = ConfigDict(
        str_strip_whitespace=True,  # 去掉字符串首尾空格
        extra="forbid",  # 不允许传入多余字段
    )

    nickname: str | None = Field(
        default=None,
        min_length=1,
        max_length=50,
        description="昵称",
    )
    avatar_url: str | None = Field(
        default=None,
        max_length=500,
        description="头像URL",
        validation_alias=AliasChoices("avatar", "avatar_url"),
    )
    email: EmailStr | None = Field(
        default=None,
        description="邮箱",
    )
    gender: Literal[0, 1, 2] | None = Field(
        default=None,
        description="性别：0未知，1男，2女",
    )
    bio: str | None = Field(
        default=None,
        max_length=255,
        description="个人简介",
    )
    phone: str | None = Field(
        default=None,
        min_length=6,
        max_length=20,
        pattern=r"^\+?[0-9]+$",
        description="手机号",
    )

    # 验证器，确保至少传入一个字段
    @model_validator(mode="after")
    def validate_update_fields(self) -> "UserInfoUpdate":
        # 必须至少传入一个字段；显式传入 null 仍表示清空该字段。
        if not self.model_fields_set:
            raise ValueError("至少需要提供一个要修改的字段")

        return self


# 修改密码请求体模型
class UserPasswordUpdate(BaseModel):
    """修改当前登录用户密码的请求体。"""

    model_config = ConfigDict(
        extra="forbid",
        validate_by_name=True,
        validate_by_alias=True,
    )

    old_password: str = Field(
        min_length=8,
        max_length=128,
        alias="oldPassword",
        description="旧密码",
    )
    new_password: str = Field(
        min_length=8,
        max_length=128,
        alias="newPassword",
        description="新密码",
    )
    confirm_password: str = Field(
        min_length=8,
        max_length=128,
        alias="confirmPassword",
        description="确认新密码",
    )

    # 验证器，确保新密码和确认密码一致,触发时机是after,在验证完
    @model_validator(mode="after")
    def validate_passwords(self) -> "UserPasswordUpdate":
        # 直接比较明文；安全密码哈希包含随机盐，不能用两个哈希值判断是否一致。
        if self.new_password != self.confirm_password:
            raise ValueError("新密码和确认密码不一致")
        if self.old_password == self.new_password:
            raise ValueError("新密码不能与旧密码相同")

        return self
