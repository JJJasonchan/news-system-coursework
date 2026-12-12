from pwdlib import PasswordHash

# # 创建密码上下文
# pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# # 密码加密
# def hash_password(password: str):
#     return pwd_context.hash(password)

# # 验证密码
# # plain_password: 明文密码
# # hashed_password: 密文密码(数据库中保存的密码)
# def verify_password(plain_password, hashed_password):
#     result = pwd_context.verify(plain_password, hashed_password)
#     return result


# 创建密码哈希对象，使用推荐的算法
password_hasher = PasswordHash.recommended()

# 哈希密码哈希
def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(
    plain_password: str,
    hashed_password: str,
) -> bool:
    # plain_password: 明文密码
    # hashed_password: 密文密码(数据库中保存的密码)
    return password_hasher.verify(
        plain_password,
        hashed_password,
    )