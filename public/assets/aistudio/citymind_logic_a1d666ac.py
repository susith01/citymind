from datetime import datetime
from sklearn.linear_model import LinearRegression
import numpy as np

# These are simple demonstration thresholds, not official safety standards.
LIMITS = {
    "traffic": {"high": 800, "description": "Heavy traffic level"},
    "pollution": {"high": 150, "description": "High AQI reading"},
    "water": {"high": 20000, "description": "Unusually high water usage"},
    "energy": {"high": 12000, "description": "High energy consumption"},
    "waste": {"high": 85, "description": "Waste container nearing capacity"},
}

def check_reading(reading):
    category = reading.get("category")
    limit = LIMITS.get(category)
    if not limit:
        return None

    value = float(reading.get("value", 0))
    if value <= limit["high"]:
        return None

    return {
        "category": category,
        "area": reading.get("area", "Unknown"),
        "message": (
            f'{limit["description"]}: {value} '
            f'{reading.get("unit", "")} in {reading.get("area", "Unknown")}.'
        ),
        "severity": "High",
        "status": "Open",
    }

def make_prediction(readings):
    """Predict the next value from recorded order using linear regression.

    This is a learning/demo feature. It is not a validated city forecast.
    At least three readings are needed.
    """
    if len(readings) < 3:
        return None

    ordered = list(reversed(readings))
    values = [float(row["value"]) for row in ordered]
    x_values = np.arange(len(values)).reshape(-1, 1)
    model = LinearRegression()
    model.fit(x_values, values)
    next_value = model.predict(np.array([[len(values)]]))[0]
    return round(max(0, float(next_value)), 2)
