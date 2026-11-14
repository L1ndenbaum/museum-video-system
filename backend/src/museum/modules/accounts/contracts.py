from uuid import UUID

from pydantic import Field, SecretStr

from museum.shared.http.contracts import DTO


class AccountCredentials(DTO):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_]+$")
    password: SecretStr = Field(min_length=8, max_length=128)


class AccountInfo(DTO):
    id: UUID
    username: str
