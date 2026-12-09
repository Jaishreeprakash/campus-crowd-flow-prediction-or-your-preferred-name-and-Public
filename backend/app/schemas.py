from typing import Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


class CrowdRecordIn(BaseModel):
    interval_index: Optional[int] = Field(default=None, ge=1)
    time_label: str = Field(default="Interval", min_length=1, max_length=64)
    arrivals: int = Field(..., ge=0)
    departures: int = Field(default=0, ge=0)
    occupancy: Optional[int] = Field(default=None, ge=0)
    phase: str = Field(default="", max_length=64)


class EventCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    venue: str = Field(..., min_length=2, max_length=150)
    event_date: str = Field(..., min_length=4, max_length=32)
    interval_minutes: float = Field(..., gt=0, le=1440)
    capacity: int = Field(..., gt=0, le=500000)
    description: str = Field(default="", max_length=1000)
    is_demo: bool = Field(default=False)
    records: Optional[List[CrowdRecordIn]] = None


class EventUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    venue: Optional[str] = Field(default=None, min_length=2, max_length=150)
    event_date: Optional[str] = Field(default=None, min_length=4, max_length=32)
    interval_minutes: Optional[float] = Field(default=None, gt=0, le=1440)
    capacity: Optional[int] = Field(default=None, gt=0, le=500000)
    description: Optional[str] = Field(default=None, max_length=1000)


class RecordUpdate(BaseModel):
    time_label: Optional[str] = Field(default=None, min_length=1, max_length=64)
    arrivals: Optional[int] = Field(default=None, ge=0)
    departures: Optional[int] = Field(default=None, ge=0)
    occupancy: Optional[int] = Field(default=None, ge=0)
    phase: Optional[str] = Field(default=None, max_length=64)


class PredictionRequest(BaseModel):
    event_id: Optional[int] = None
    event_name: str = Field(..., min_length=1, max_length=150)
    venue_name: str = Field(..., min_length=1, max_length=150)
    event_date: str = Field(..., min_length=4, max_length=32)
    interval_minutes: float = Field(..., gt=0, le=1440)
    observed_arrivals: List[int] = Field(..., min_length=1)
    num_intervals: Optional[int] = Field(default=None, ge=1, le=500)
    venue_capacity: int = Field(..., gt=0, le=500000)
    time_labels: Optional[List[str]] = None
    save_history: bool = True

    @field_validator("observed_arrivals")
    @classmethod
    def check_non_negative_arrivals(cls, v: List[int]) -> List[int]:
        if any(x < 0 for x in v):
            raise ValueError("Observed arrival counts must be non-negative integers.")
        return v


class RiskAssessmentRequest(BaseModel):
    event_id: Optional[int] = None
    event_name: str = Field(default="Ad-hoc Campus Risk Scenario", min_length=1, max_length=150)
    capacity_ct: int = Field(..., gt=0, le=500000)
    current_occupancy: int = Field(..., ge=0, le=500000)
    lambda_per_minute: float = Field(..., ge=0, le=100000)
    mu_per_minute: float = Field(default=0.0, ge=0, le=100000)
    interval_minutes: float = Field(default=1.0, gt=0, le=1440)
    target_time_t_minutes: Optional[float] = Field(default=None, ge=0)
    historical_arrivals: Optional[List[int]] = None
    historical_departures: Optional[List[int]] = None
    horizon_intervals: int = Field(default=12, ge=1, le=60)
    save_history: bool = True


class ComparativeRequest(BaseModel):
    event_id: Optional[int] = None
    dataset_name: str = Field(default="Custom Crowd Dataset", min_length=1, max_length=150)
    observed_arrivals: List[int] = Field(..., min_length=3)
    interval_minutes: float = Field(default=1.0, gt=0, le=1440)
    significance_alpha: float = Field(default=0.05, ge=0.001, le=0.25)
    conventional_estimates: Optional[List[float]] = None
    time_labels: Optional[List[str]] = None
    save_history: bool = True

    @field_validator("observed_arrivals")
    @classmethod
    def check_arrivals(cls, v: List[int]) -> List[int]:
        if any(x < 0 for x in v):
            raise ValueError("Observed arrival counts cannot be negative.")
        return v


class SettingsUpdate(BaseModel):
    settings: Dict[str, str]
