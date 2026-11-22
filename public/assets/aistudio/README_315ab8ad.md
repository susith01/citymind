# CityMind – Smart City Intelligence System (Streamlit edition)

A Python + Streamlit + Supabase academic project prototype.

## Features

- Smart city dashboard with latest readings and Plotly trend charts
- Manual data entry for traffic, pollution, water, energy and waste
- Supabase database storage
- Rule-based alerts and alert resolution
- Filter, view and delete readings
- CSV bulk import
- Basic linear-regression trend estimate

## 1. Requirements

- Python 3.10 or newer
- VS Code (recommended)
- Supabase account and project

## 2. Create virtual environment

```bash
python -m venv .venv
```

Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install packages:

```bash
pip install -r requirements.txt
```

## 3. Set up Supabase

1. Create a project at https://supabase.com/
2. Open the Supabase SQL Editor.
3. Run the complete contents of `schema.sql`.
4. Open Project Settings -> API / API Keys.
5. Copy your Project URL and server-side service-role/secret key.
6. Copy `.env.example` to `.env` and enter your own values.

Security: the service-role key has elevated access. Keep it only in the server-side `.env` file. Never put it in Streamlit UI code, browser JavaScript, GitHub, screenshots, or share it. Do not commit `.env`. For public or multi-user deployment, implement Supabase Auth and carefully designed Row Level Security policies first.

## 4. Run the Streamlit application

```bash
streamlit run streamlit_app.py
```

Streamlit will show a local URL, usually http://localhost:8501.

## 5. Test the application

1. Add a traffic reading.
2. Add at least one reading for pollution, water, energy and waste.
3. Check the dashboard cards and trend charts.
4. Enter a value above a demonstration threshold and inspect Alerts.
5. Mark an alert as resolved.
6. Upload a CSV using the example format below.
7. Add at least three readings in a category and open Predictions.

## CSV format

Required columns: `category, area, value`
Optional column: `notes`

Example:

```csv
category,area,value,notes
traffic,Central Road,650,Afternoon sample
pollution,North Zone,110,Demo AQI
water,Zone A,12000,Daily usage
energy,Central Ward,7500,Sample usage
waste,Market Area,60,Container level
```

## Project files

- `streamlit_app.py` – Streamlit interface and page logic
- `supabase_client.py` – Supabase connection
- `citymind_logic.py` – demonstration alert rules and regression estimate
- `schema.sql` – database tables and indexes
- `.env.example` – environment variable template

The old Flask `app.py` and HTML templates are not used by this edition.

## Academic limitations

- This version uses manually entered or uploaded sample data; it is not connected to live city sensors.
- Thresholds in `citymind_logic.py` are demonstration values, not official standards.
- Predictions use simple linear regression and are not validated forecasts.
- This is a local academic prototype, not a production-ready multi-user service.

Keep dated development notes, test cases and screenshots of your actual work. Follow college rules for AI assistance and disclosure.
