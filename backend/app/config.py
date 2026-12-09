from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://financas:financas@db:5432/financas"
    secret_key: str
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 dias
    cookie_secure: bool = False  # True quando estiver atrás de HTTPS
    allow_registration: bool = False  # cadastro público pela tela "Cadastre-se"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, v: str) -> str:
        # Hospedagens como Render/Heroku fornecem "postgres://" ou "postgresql://".
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v


settings = Settings()
