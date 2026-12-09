from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://financas:financas@db:5432/financas"
    secret_key: str
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 dias
    cookie_secure: bool = False  # True quando estiver atrás de HTTPS

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
