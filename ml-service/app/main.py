from fastapi import FastAPI, HTTPException
from .predictor import generate_forecast
from .schemas import PredictRequest, PredictResponse, TrainRequest, TrainResponse
from .trainer import ARTIFACTS_DIR, train_product_model

app = FastAPI(
    title="ERP Future Price Forecasting ML Service",
    version="1.0.0",
    description="Time-series feature engineering, walk-forward validation, and multi-horizon forecasting API.",
)


@app.get("/health")
def health():
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    artifacts_count = len(list(ARTIFACTS_DIR.glob("*.joblib")))
    return {
        "status": "ok",
        "artifacts_dir": str(ARTIFACTS_DIR),
        "artifacts_count": artifacts_count,
    }


@app.post("/train", response_model=TrainResponse)
def train(payload: TrainRequest):
    if not payload.products:
        raise HTTPException(status_code=400, detail="At least one product series is required")

    results = [train_product_model(item) for item in payload.products]
    return TrainResponse(status="completed", results=results)


@app.post("/predict", response_model=PredictResponse)
def predict(payload: PredictRequest):
    try:
        return generate_forecast(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
