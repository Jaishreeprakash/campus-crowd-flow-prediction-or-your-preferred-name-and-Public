import io
from datetime import datetime
from typing import Any, Dict, List

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


NAVY = colors.HexColor("#0F172A")
BLUE = colors.HexColor("#1D4ED8")
SLATE = colors.HexColor("#475569")
LIGHT_BG = colors.HexColor("#F1F5F9")
BORDER = colors.HexColor("#CBD5E1")


def generate_event_pdf_report(report_data: Dict[str, Any]) -> bytes:
    """
    Generate a clean, academic-grade PDF report for a campus event using ReportLab.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=1.8 * cm,
        leftMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.8 * cm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Heading1"],
        fontSize=17,
        leading=22,
        textColor=NAVY,
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "ReportSubtitle",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=SLATE,
        spaceAfter=14,
    )
    section_style = ParagraphStyle(
        "SectionHeader",
        parent=styles["Heading2"],
        fontSize=12,
        leading=16,
        textColor=BLUE,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "BodyTextCustom",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=NAVY,
        spaceAfter=6,
    )

    ev = report_data["event"]
    pred = report_data["prediction"]
    risk = report_data["risk"]
    comp = report_data["comparative"]
    records: List[Dict[str, Any]] = report_data.get("records", [])

    elements: List[Any] = []

    # Header
    elements.append(
        Paragraph(
            "Addressing Campus Event Crowd Congestion Through Probabilistic Crowd-Flow Prediction",
            title_style,
        )
    )
    data_label = "Sample / Simulated Demo Dataset" if ev.get("is_demo") else "Recorded Campus Event Dataset"
    elements.append(
        Paragraph(
            f"Event Analysis Report | Generated {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')} | Source: {data_label}",
            subtitle_style,
        )
    )

    # 1. Event Overview Table
    elements.append(Paragraph("1. Event Summary & Key Metrics", section_style))
    overview_data = [
        ["Event Name", ev["name"], "Venue", ev["venue"]],
        ["Event Date", ev["event_date"], "Venue Capacity (Ct)", f"{ev['capacity']} people"],
        ["Time Interval (Δt)", f"{ev['interval_minutes']} min", "Intervals Recorded", str(len(records))],
        ["Arrival Rate (λ)", f"{pred['lambda_per_minute']} people/min", "Mean Arrivals / Interval", f"{pred['lambda_per_interval']}"],
        ["Predicted Peak Crowd", f"{pred['predicted_peak_crowd']} arrivals/int", "Peak Occupancy Observed", f"{report_data.get('peak_occupancy', 0)} people"],
        ["Congestion Risk", f"{risk['risk_percentage']}% ({risk['risk_level']})", "MAE / RMSE (Prob.)", f"{comp['probabilistic']['mae']} / {comp['probabilistic']['rmse']}"],
    ]
    overview_table = Table(overview_data, colWidths=[3.8 * cm, 5.2 * cm, 3.8 * cm, 4.6 * cm])
    overview_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), LIGHT_BG),
                ("BACKGROUND", (2, 0), (2, -1), LIGHT_BG),
                ("TEXTCOLOR", (0, 0), (-1, -1), NAVY),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(overview_table)
    elements.append(Spacer(1, 8))

    # 2. Probabilistic Crowd-Flow & Risk Analysis
    elements.append(Paragraph("2. Probabilistic Crowd-Flow & Congestion Risk Analysis", section_style))
    elements.append(
        Paragraph(
            f"<b>Poisson Arrival Model:</b> P(X = x) = (e<sup>-λ</sup> λ<sup>x</sup>) / x! with interval mean λ<sub>Δt</sub> = {pred['lambda_per_interval']} "
            f"(rate λ = {pred['lambda_per_minute']} people/min). Dispersion index (s²/λ̄) = {pred['dispersion_index']}. "
            f"{pred['assumptions_note']}",
            body_style,
        )
    )
    elements.append(
        Paragraph(
            f"<b>Congestion Risk Assessment:</b> At current occupancy {risk['current_occupancy']} vs threshold C<sub>t</sub> = {risk['capacity_ct']}, "
            f"next-interval occupancy exceedance probability P(O<sub>1</sub> > C<sub>t</sub>) = {risk['occupancy_exceedance_prob'] * 100:.2f}%, "
            f"single-interval arrival surge P(X > C<sub>t</sub>) = {risk['arrival_exceedance_prob'] * 100:.4f}%, "
            f"and expected inter-arrival time E[T] = {risk['expected_inter_arrival_min']} min ({risk['expected_inter_arrival_sec']} sec). "
            f"Overall Risk Score: <b>{risk['risk_percentage']}% — {risk['risk_level']}</b>. "
            f"<i>Recommended Action:</i> {risk['recommended_action']}",
            body_style,
        )
    )

    # 3. Comparative Analysis & Statistical Validation
    elements.append(Paragraph("3. Comparative Analysis & Statistical Validation", section_style))
    comp_table_data = [
        ["Method / Test", "Metric 1", "Metric 2", "Interpretation"],
        [
            "Conventional Estimation",
            f"MAE: {comp['conventional']['mae']}",
            f"RMSE: {comp['conventional']['rmse']}",
            "Static average baseline",
        ],
        [
            "Probabilistic Prediction",
            f"MAE: {comp['probabilistic']['mae']}",
            f"RMSE: {comp['probabilistic']['rmse']}",
            f"Winner: {comp['winner']}",
        ],
        [
            "Chi-Square GoF Test",
            f"χ² = {comp['chi_square']['statistic'] if comp['chi_square']['applicable'] else 'N/A'}",
            f"p = {comp['chi_square']['p_value'] if comp['chi_square']['applicable'] else 'N/A'}",
            "Fits Poisson" if comp["chi_square"].get("fits_at_alpha") else ("Rejects stationary Poisson" if comp["chi_square"].get("fits_at_alpha") is False else "Not applicable"),
        ],
        [
            "Kolmogorov-Smirnov Test",
            f"D = {comp['kolmogorov_smirnov']['statistic'] if comp['kolmogorov_smirnov']['applicable'] else 'N/A'}",
            f"p = {comp['kolmogorov_smirnov']['p_value'] if comp['kolmogorov_smirnov']['applicable'] else 'N/A'}",
            "Fits Poisson CDF" if comp["kolmogorov_smirnov"].get("fits_at_alpha") else ("Deviates from constant-λ CDF" if comp["kolmogorov_smirnov"].get("fits_at_alpha") is False else "Not applicable"),
        ],
    ]
    comp_table = Table(comp_table_data, colWidths=[4.3 * cm, 3.2 * cm, 3.2 * cm, 6.7 * cm])
    comp_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(comp_table)
    elements.append(Spacer(1, 6))
    elements.append(Paragraph(f"<b>Validation Summary:</b> {comp['summary_text']} {comp['validation_explanation']}", body_style))

    # 4. Interval Crowd Log (up to 25 rows)
    if records:
        elements.append(Paragraph("4. Interval Crowd Data & Poisson Predictions", section_style))
        rec_rows = [["#", "Time", "Observed Arr.", "Departures", "Occupancy", "Poisson Exp.", "Phase"]]
        pred_map = {r["interval_index"]: r for r in pred.get("interval_predictions", [])}
        for r in records[:25]:
            pr = pred_map.get(r["interval_index"], {})
            rec_rows.append(
                [
                    str(r["interval_index"]),
                    str(r["time_label"]),
                    str(r["arrivals"]),
                    str(r["departures"]),
                    str(r["occupancy"]),
                    str(pr.get("predicted_adaptive", pr.get("predicted_poisson", "-"))),
                    str(r.get("phase") or "-"),
                ]
            )
        rec_table = Table(rec_rows, colWidths=[1.0 * cm, 2.4 * cm, 2.6 * cm, 2.4 * cm, 2.4 * cm, 2.8 * cm, 3.8 * cm])
        rec_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), BLUE),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("ALIGN", (0, 0), (-2, -1), "CENTER"),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        elements.append(rec_table)

    doc.build(elements)
    buffer.seek(0)
    return buffer.read()
