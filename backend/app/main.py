from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import init_db, seed_demo_data
from app.routers import comparative, dashboard, events, predictions, reports, risk


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_demo_data()
    yield


app = FastAPI(
    title="Campus Crowd Flow Prediction & Congestion Risk Monitoring API",
    description="Probabilistic crowd-flow modeling using Poisson, Skellam, and Exponential distributions with statistical validation.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "campus-crowd-analytics"}


app.include_router(dashboard.router)
app.include_router(predictions.router)
app.include_router(risk.router)
app.include_router(comparative.router)
app.include_router(events.router)
app.include_router(reports.router)
