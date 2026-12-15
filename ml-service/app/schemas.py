from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class PricePointInput(BaseModel):
    recorded_at: str
    price: float = Field(..., gt=0)
    supplier_id: Optional[str] = None


class InventoryContextInput(BaseModel):
    available_qty: float = 0.0
    reorder_level: float = 0.0
    supplier_count: int = 1


class TrainProductInput(BaseModel):
    product_id: str
    product_name: Optional[str] = None
    series: List[PricePointInput]
    inventory_context: Optional[InventoryContextInput] = None


class TrainRequest(BaseModel):
    products: List[TrainProductInput]


class ModelMetrics(BaseModel):
    mae: float
    rmse: float
    mape: float
    directional_accuracy: float
    baseline_mape: Optional[float] = None
    sample_count: int


class TrainProductResult(BaseModel):
    product_id: str
    status: Literal["TRAINED", "FALLBACK"]
    model_name: str
    model_version: str
    metrics: ModelMetrics
    message: Optional[str] = None


class TrainResponse(BaseModel):
    status: str
    results: List[TrainProductResult]


class PredictRequest(BaseModel):
    product_id: str
    horizon_days: int = Field(default=14, ge=1, le=90)
    series: List[PricePointInput]
    inventory_context: Optional[InventoryContextInput] = None


class ForecastPoint(BaseModel):
    target_date: str
    predicted_price: float
    lower_bound: float
    upper_bound: float


class PredictResponse(BaseModel):
    product_id: str
    horizon_days: int
    model_name: str
    model_version: str
    metrics: ModelMetrics
    current_price: float
    predicted_end_price: float
    predicted_mean_price: float
    recommendation: Literal["BUY_NOW", "WAIT", "HOLD"]
    recommendation_reason: str
    forecasts: List[ForecastPoint]
