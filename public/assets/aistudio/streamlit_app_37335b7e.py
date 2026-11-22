import os
from datetime import datetime

import pandas as pd
import plotly.express as px
import streamlit as st
from dotenv import load_dotenv

from supabase_client import get_supabase
from citymind_logic import check_reading, make_prediction

load_dotenv()

st.set_page_config(
    page_title="CityMind | Smart City Intelligence",
    page_icon="🏙️",
    layout="wide",
)

CATEGORIES = {
    "traffic": {"label": "Traffic", "unit": "vehicles/hour"},
    "pollution": {"label": "Air pollution (AQI)", "unit": "AQI"},
    "water": {"label": "Water usage", "unit": "litres"},
    "energy": {"label": "Energy usage", "unit": "kWh"},
    "waste": {"label": "Waste level", "unit": "%"},
}

st.markdown("""
<style>
    .block-container {padding-top: 1.8rem; padding-bottom: 2rem;}
    [data-testid="stMetric"] {
        background: #ffffff;
        border: 1px solid #e6ebf2;
        padding: 16px;
        border-radius: 12px;
    }
    .small-note {color: #718096; font-size: 0.88rem;}
</style>
""", unsafe_allow_html=True)


def get_readings():
    response = (
        get_supabase()
        .table("city_readings")
        .select("*")
        .order("recorded_at", desc=True)
        .limit(1000)
        .execute()
    )
    return response.data or []


def get_alerts():
    response = (
        get_supabase()
        .table("city_alerts")
        .select("*")
        .order("created_at", desc=True)
        .limit(500)
        .execute()
    )
    return response.data or []


def save_reading(category, area, value, notes):
    details = CATEGORIES[category]
    payload = {
        "category": category,
        "area": area.strip(),
        "value": float(value),
        "unit": details["unit"],
        "notes": notes.strip(),
    }
    response = get_supabase().table("city_readings").insert(payload).execute()
    saved = response.data[0] if response.data else payload

    alert = check_reading(saved)
    if alert:
        get_supabase().table("city_alerts").insert(alert).execute()


def show_connection_error(error):
    st.error("Could not communicate with Supabase.")
    st.code(str(error))
    st.info(
        "Check that your .env file contains the correct SUPABASE_URL "
        "and SUPABASE_SERVICE_ROLE_KEY values, and that schema.sql was run."
    )


st.title("🏙️ CityMind")
st.caption("Smart City Intelligence System")
st.sidebar.title("Navigation")
page = st.sidebar.radio(
    "Choose a section",
    ["Dashboard", "Add Reading", "All Readings", "Alerts", "Predictions", "CSV Upload"],
)
st.sidebar.divider()
st.sidebar.caption("Academic project prototype · Sample/manual data")

try:
    readings = get_readings()
    alerts = get_alerts()
except Exception as error:
    show_connection_error(error)
    st.stop()

reading_df = pd.DataFrame(readings)
alert_df = pd.DataFrame(alerts)

if page == "Dashboard":
    st.subheader("City overview")

    latest = {}
    if not reading_df.empty:
        reading_df["recorded_at"] = pd.to_datetime(
            reading_df["recorded_at"], errors="coerce"
        )
        latest_df = reading_df.sort_values("recorded_at", ascending=False)
        for _, row in latest_df.iterrows():
            latest.setdefault(row["category"], row)

    open_alerts = 0
    if not alert_df.empty and "status" in alert_df:
        open_alerts = int((alert_df["status"] == "Open").sum())

    c1, c2, c3 = st.columns(3)
    c1.metric("Total readings", len(reading_df))
    c2.metric("Open alerts", open_alerts)
    c3.metric("Categories monitored", len(latest))

    st.markdown("### Latest monitoring values")
    metric_columns = st.columns(5)
    for column, (category, details) in zip(metric_columns, CATEGORIES.items()):
        item = latest.get(category)
        if item is None:
            column.metric(details["label"], "No data")
        else:
            column.metric(
                details["label"],
                f'{item["value"]} {item.get("unit", details["unit"])}',
                item.get("area", ""),
            )

    st.markdown("### Reading trends")
    if reading_df.empty:
        st.info("No readings yet. Use Add Reading or CSV Upload to enter sample data.")
    else:
        for category, details in CATEGORIES.items():
            category_df = reading_df[reading_df["category"] == category].copy()
            if category_df.empty:
                continue
            category_df = category_df.sort_values("recorded_at")
            fig = px.line(
                category_df,
                x="recorded_at",
                y="value",
                color="area",
                markers=True,
                title=details["label"],
                labels={"recorded_at": "Recorded time", "value": details["unit"]},
            )
            st.plotly_chart(fig, use_container_width=True)

    st.markdown("### Recent alerts")
    if alert_df.empty:
        st.info("No alerts have been generated.")
    else:
        st.dataframe(alert_df.head(8), use_container_width=True, hide_index=True)

elif page == "Add Reading":
    st.subheader("Add a city reading")
    st.write("Enter a measurement for one of the monitoring categories.")
    with st.form("add_reading_form"):
        category = st.selectbox(
            "Monitoring category",
            list(CATEGORIES.keys()),
            format_func=lambda key: CATEGORIES[key]["label"],
        )
        area = st.text_input("Area / location", placeholder="Example: Central Road")
        value = st.number_input("Measured value", min_value=0.0, step=1.0)
        notes = st.text_area("Notes (optional)")
        submitted = st.form_submit_button("Save reading", type="primary")

    if submitted:
        if not area.strip():
            st.warning("Please enter an area or location.")
        else:
            try:
                save_reading(category, area, value, notes)
                st.success("Reading saved successfully.")
                st.rerun()
            except Exception as error:
                show_connection_error(error)

elif page == "All Readings":
    st.subheader("All city readings")
    if reading_df.empty:
        st.info("No readings found.")
    else:
        selected_category = st.selectbox(
            "Filter by category",
            ["All"] + list(CATEGORIES.keys()),
            format_func=lambda key: "All categories" if key == "All" else CATEGORIES[key]["label"],
        )
        filtered = reading_df.copy()
        if selected_category != "All":
            filtered = filtered[filtered["category"] == selected_category]
        st.dataframe(filtered, use_container_width=True, hide_index=True)

        st.markdown("### Delete a reading")
        ids = filtered["id"].tolist()
        if ids:
            selected_id = st.selectbox("Choose reading ID", ids)
            if st.button("Delete selected reading", type="secondary"):
                try:
                    get_supabase().table("city_readings").delete().eq("id", selected_id).execute()
                    st.success("Reading deleted.")
                    st.rerun()
                except Exception as error:
                    show_connection_error(error)

elif page == "Alerts":
    st.subheader("City alerts")
    st.caption("Alerts are generated using demonstration thresholds in citymind_logic.py.")
    if alert_df.empty:
        st.info("No alerts have been generated.")
    else:
        st.dataframe(alert_df, use_container_width=True, hide_index=True)
        open_rows = alert_df[alert_df["status"] == "Open"] if "status" in alert_df else pd.DataFrame()
        if not open_rows.empty:
            alert_ids = open_rows["id"].tolist()
            selected_alert = st.selectbox("Select an open alert to resolve", alert_ids)
            if st.button("Mark as resolved"):
                try:
                    get_supabase().table("city_alerts").update(
                        {"status": "Resolved"}
                    ).eq("id", selected_alert).execute()
                    st.success("Alert marked as resolved.")
                    st.rerun()
                except Exception as error:
                    show_connection_error(error)

elif page == "Predictions":
    st.subheader("Trend predictions")
    st.warning(
        "Academic demonstration only. These simple estimates are not validated "
        "forecasts and must not be used for real city operations."
    )
    prediction_columns = st.columns(5)
    for column, (category, details) in zip(prediction_columns, CATEGORIES.items()):
        rows = []
        if not reading_df.empty:
            rows = reading_df[reading_df["category"] == category].to_dict("records")
            rows = sorted(rows, key=lambda row: row.get("recorded_at", ""))
        prediction = make_prediction(rows)
        if prediction is None:
            column.metric(details["label"], "Need 3 readings")
        else:
            column.metric(
                details["label"],
                f"{prediction} {details['unit']}",
                "Estimated next value",
            )

elif page == "CSV Upload":
    st.subheader("Import readings from CSV")
    st.write("Required columns: `category`, `area`, `value`. Optional: `notes`.")
    st.caption("Allowed categories: traffic, pollution, water, energy, waste.")
    uploaded_file = st.file_uploader("Choose a CSV file", type=["csv"])

    if uploaded_file is not None:
        try:
            upload_df = pd.read_csv(uploaded_file)
            required_columns = {"category", "area", "value"}
            missing = required_columns - set(upload_df.columns)
            if missing:
                st.error("Missing required columns: " + ", ".join(sorted(missing)))
            else:
                st.write("Preview")
                st.dataframe(upload_df.head(10), use_container_width=True, hide_index=True)
                if st.button("Import CSV readings", type="primary"):
                    saved_count = 0
                    for _, row in upload_df.iterrows():
                        category = str(row["category"]).strip().lower()
                        area = str(row["area"]).strip()
                        if category not in CATEGORIES or not area:
                            continue
                        value = float(row["value"])
                        if value < 0:
                            continue
                        notes = str(row.get("notes", ""))
                        save_reading(category, area, value, notes)
                        saved_count += 1
                    st.success(f"Imported {saved_count} reading(s).")
                    st.rerun()
        except Exception as error:
            st.error(f"Could not read or import this CSV: {error}")

st.divider()
st.caption(
    "CityMind is an academic prototype. Use verified datasets for analysis; "
    "do not interpret sample readings as live city measurements."
)
