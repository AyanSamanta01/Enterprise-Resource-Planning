import os
from fastapi import Depends, FastAPI, Header, HTTPException
from .predictor import generate_forecast
from .schemas import PredictRequest, PredictResponse, TrainRequest, TrainResponse
from .trainer import ARTIFACTS_DIR, train_product_model

ML_SERVICE_API_KEY = os.getenv("ML_SERVICE_API_KEY", "").strip()


def verify_internal_api_key(x_internal_api_key: str = Header(default="")) -> None:
    if ML_SERVICE_API_KEY and x_internal_api_key != ML_SERVICE_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing internal ML service API key")


app = FastAPI(
    title="ERP Future Price Forecasting ML Service",
    version="2.0.0",
    description="Time-series causal feature engineering, ensemble walk-forward validation, quantile intervals, and multi-horizon forecasting API.",
)


@app.get("/health")
def health():
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    artifacts_count = len(list(ARTIFACTS_DIR.glob("*.joblib")))
    return {
        "status": "ok",
        "version": "2.0.0",
        "artifacts_dir": str(ARTIFACTS_DIR),
        "artifacts_count": artifacts_count,
    }


@app.post("/train", response_model=TrainResponse, dependencies=[Depends(verify_internal_api_key)])
def train(payload: TrainRequest):
    if not payload.products:
        raise HTTPException(status_code=400, detail="At least one product series is required")

    results = [train_product_model(item) for item in payload.products]
    return TrainResponse(status="completed", results=results)


@app.post("/predict", response_model=PredictResponse, dependencies=[Depends(verify_internal_api_key)])
def predict(payload: PredictRequest):
    try:
        return generate_forecast(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
