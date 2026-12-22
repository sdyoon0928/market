from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_QR_SECRET = "dev-only-qr-secret"  # 공개 저장소에 있는 값이라 개발할 때만 씀


class Settings(BaseSettings):
    app_name: str = "길따라장따라 API"
    environment: str = "development"
    database_url: str = "postgresql+psycopg://market:market_dev_password@localhost:5432/market"
    cors_origins: str = "*"
    # 점포 QR 주소를 만드는 비밀 값. 바꾸면 이미 인쇄한 QR은 모두 못 쓰게 됨
    qr_secret: str = DEV_QR_SECRET
    # QR에 들어가는 주소 앞부분. 이 도메인은 아직 사지 않아서 지금은 앱 안에서만 찍을 수 있음
    qr_base_url: str = "https://jangttara.kr/q/"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @model_validator(mode="after")
    def check_secret(self) -> "Settings":
        """실제 서비스에서 개발용 비밀 값을 쓰면 누구나 QR을 위조할 수 있어서 서버를 켜지 않음"""
        if self.environment == "production" and self.qr_secret == DEV_QR_SECRET:
            raise ValueError("QR_SECRET을 .env에 새로 정해야 합니다.")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",")]


@lru_cache
def get_settings() -> Settings:
    return Settings()
