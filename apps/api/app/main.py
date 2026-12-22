from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import auth, courses, health, markets, places, reviews, visits

settings = get_settings()
app = FastAPI(title=settings.app_name, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=settings.cors_origin_list != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api/v1")
app.include_router(markets.router, prefix="/api/v1")
app.include_router(courses.router, prefix="/api/v1")
app.include_router(places.router, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1")
app.include_router(visits.router, prefix="/api/v1")
app.include_router(reviews.router, prefix="/api/v1")


@app.get("/", tags=["meta"])
def root() -> dict[str, str]:
    return {"name": settings.app_name, "docs": "/docs"}

