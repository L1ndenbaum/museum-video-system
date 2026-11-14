from pydantic import BaseModel, SecretStr


class DatabaseConfig(BaseModel):
    url: SecretStr = SecretStr("postgresql+asyncpg://museum:museum-local@localhost:5432/museum")
