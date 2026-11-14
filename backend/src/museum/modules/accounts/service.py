from uuid import UUID, uuid4

from anyio import CapacityLimiter, to_thread
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.accounts.contracts import AccountCredentials, AccountInfo
from museum.modules.accounts.models import Account
from museum.shared.http.contracts import AppError


class Passwords:
    def __init__(self) -> None:
        self.hasher = PasswordHasher()
        # Argon2 占用独立内存，限制每个进程同时执行的哈希数量。
        self.limiter = CapacityLimiter(2)
        self.dummy_hash = self.hasher.hash("missing-account")

    async def hash(self, password: str) -> str:
        return await to_thread.run_sync(self.hasher.hash, password, limiter=self.limiter)

    async def matches(self, encoded: str, password: str) -> bool:
        try:
            return await to_thread.run_sync(
                self.hasher.verify, encoded, password, limiter=self.limiter
            )
        except VerifyMismatchError:
            return False


class AccountService:
    def __init__(self, session: AsyncSession, passwords: Passwords) -> None:
        self.session = session
        self.passwords = passwords

    async def register(self, body: AccountCredentials) -> AccountInfo:
        username = body.username.lower()
        encoded = await self.passwords.hash(body.password.get_secret_value())
        account_id = uuid4()
        async with self.session.begin():
            inserted = await self.session.scalar(
                insert(Account)
                .values(id=account_id, username=username, password_hash=encoded)
                .on_conflict_do_nothing(index_elements=[Account.username])
                .returning(Account.id)
            )
            if inserted is None:
                raise AppError("USERNAME_TAKEN", "用户名已被使用", 409)
        return AccountInfo(id=account_id, username=username)

    async def authenticate(self, body: AccountCredentials) -> AccountInfo:
        account = await self.session.scalar(
            select(Account).where(Account.username == body.username.lower())
        )
        # 账号不存在时也校验一次哈希，统一返回凭据无效。
        encoded = account.password_hash if account else self.passwords.dummy_hash
        matches = await self.passwords.matches(encoded, body.password.get_secret_value())
        if not matches or account is None:
            raise AppError("INVALID_CREDENTIALS", "用户名或密码错误", 401)
        return AccountInfo(id=account.id, username=account.username)

    async def current(self, account_id: UUID) -> AccountInfo:
        account = await self.session.get(Account, account_id)
        if account is None:
            raise AppError("ACCOUNT_NOT_FOUND", "账号不存在，请重新登录", 401)
        return AccountInfo(id=account.id, username=account.username)
