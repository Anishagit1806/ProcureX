
"""ProcureX FastAPI application entrypoint."""

from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.ml.dataco_predictor import predictor
from app.ml.commodity_forecaster import commodity_forecaster

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AI-Powered Procurement Decision Support with trained commodity forecasting "
        "and shipment-level late-delivery risk prediction."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1):517[34]",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", tags=["System"])
def read_root():
    return {
        "application": settings.app_name,
        "version": settings.app_version,
        "stage": "ML Model Integration",
        "docs_url": "/docs",
    }


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "environment": settings.app_env,
        "dataset_dir_exists": settings.resolved_dataset_dir.exists(),
        "database_configured": bool(settings.database_url),
        "twelve_data_configured": bool(settings.twelve_data_api_key),
        "ml_model_loaded": True,
        "commodity_model_loaded": bool(commodity_forecaster.models),
    }


@app.get("/api/ml/model-info", tags=["Machine Learning"])
def model_info():
    return {
        "model": "XGBoost",
        "dataset": "DataCo Supply Chain",
        "prediction_target": "Shipment-Level Late-Delivery Risk",
        "input_features": len(predictor.feature_columns),
        "validation_auc": predictor.metrics["validation_auc"],
        "accuracy": predictor.metrics["accuracy"],
        "precision": predictor.metrics["precision"],
        "recall": predictor.metrics["recall"],
        "f1_score": predictor.metrics["f1_score"],
    }


@app.post("/api/ml/shipment-risk", tags=["Machine Learning"])
def predict_shipment_risk(payload: dict[str, Any]):
    try:
        result = predictor.predict(payload)
        return result

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Shipment risk prediction failed."
        )


@app.get("/api/ml/commodity-model-info", tags=["Machine Learning"])
def commodity_model_info():
    return commodity_forecaster.metadata


@app.get("/api/ml/commodity-forecast", tags=["Machine Learning"])
def commodity_forecast(commodity: str, horizon: int = 3):
    try:
        return commodity_forecaster.forecast(commodity, horizon)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        raise HTTPException(status_code=500, detail="Commodity price forecasting failed.")


@app.get("/api/ml/shipment-risk/sample", tags=["Machine Learning"])
def predict_sample_shipment(index: int = 0):
    try:
        record = predictor.sample_record(index)
        return {
            "record_index": index,
            "record": record,
            "result": predictor.predict(record),
        }
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        raise HTTPException(status_code=500, detail="Sample shipment prediction failed.")
