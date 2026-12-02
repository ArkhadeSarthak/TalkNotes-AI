import uuid
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.action_item import ActionItem
from app.models.decision import Decision
from app.models.export import Export
from app.models.summary import Summary
from app.models.transcript import TranscriptSegment
from app.models.user import User
from app.services.meeting_service import get_owned_meeting
from app.utils.timestamp_utils import format_seconds


def generate_meeting_pdf(db: Session, *, meeting_id: uuid.UUID, user: User) -> Export:
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=user)
    summary = db.scalar(select(Summary).where(Summary.meeting_id == meeting.id))
    actions = list(
        db.scalars(select(ActionItem).where(ActionItem.meeting_id == meeting.id)).all()
    )
    decisions = list(
        db.scalars(select(Decision).where(Decision.meeting_id == meeting.id)).all()
    )
    segments = list(
        db.scalars(
            select(TranscriptSegment)
            .where(TranscriptSegment.meeting_id == meeting.id)
            .order_by(TranscriptSegment.start_time)
        ).all()
    )

    settings = get_settings()
    file_name = f"talknotes_{meeting.id.hex[:10]}.pdf"
    pdf_path = settings.export_dir / file_name

    styles = getSampleStyleSheet()
    brand_style = ParagraphStyle(
        "Brand",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#6C4EF6"),
        spaceAfter=4,
    )
    title_style = ParagraphStyle(
        "MeetingTitle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    section_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#1E293B"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "Body",
        parent=styles["Normal"],
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#334155"),
    )

    story = [
        Paragraph("TALKNOTES AI — AUTONOMOUS MEETING INTELLIGENCE", brand_style),
        Paragraph(meeting.title, title_style),
        Paragraph(
            f"Date: {meeting.created_at.strftime('%Y-%m-%d %H:%M UTC')} &nbsp;|&nbsp; "
            f"Duration: {format_seconds(meeting.duration_seconds)} &nbsp;|&nbsp; "
            f"Language: {meeting.language}",
            body_style,
        ),
        Spacer(1, 12),
    ]

    story.append(Paragraph("Executive Summary", section_style))
    if summary and summary.points:
        for idx, pt in enumerate(summary.points, start=1):
            story.append(Paragraph(f"{idx}. {pt}", body_style))
            story.append(Spacer(1, 3))
    else:
        story.append(Paragraph("No summary generated yet.", body_style))

    story.append(Paragraph("Action Items", section_style))
    if actions:
        rows = [["Task", "Owner", "Due Date", "Status"]]
        for act in actions:
            rows.append([act.task, act.owner, act.due_date, act.status])
        table = Table(rows, colWidths=[240, 100, 90, 70])
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#151A2B")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(table)
    else:
        story.append(Paragraph("No action items extracted.", body_style))

    story.append(Paragraph("Verified Decisions", section_style))
    if decisions:
        for dec in decisions:
            ts_list = ", ".join(format_seconds(t) for t in (dec.timestamps or []))
            ts_note = f" (Timestamps: {ts_list})" if ts_list else ""
            story.append(Paragraph(f"• <b>{dec.decision}</b>{ts_note}", body_style))
            if dec.rationale:
                story.append(Paragraph(f"&nbsp;&nbsp;<i>{dec.rationale}</i>", body_style))
            story.append(Spacer(1, 4))
    else:
        story.append(Paragraph("No decisions recorded.", body_style))

    story.append(Paragraph("Timestamped Transcript", section_style))
    if segments:
        for seg in segments:
            ts = format_seconds(seg.start_time)
            story.append(
                Paragraph(f"<b>[{ts}] {seg.speaker_label}:</b> {seg.text}", body_style)
            )
            story.append(Spacer(1, 3))
    else:
        story.append(Paragraph("Transcript has not been generated yet.", body_style))

    doc = SimpleDocTemplate(str(pdf_path), pagesize=letter, title=meeting.title)
    doc.build(story)

    size_bytes = Path(pdf_path).stat().st_size
    export = Export(
        meeting_id=meeting.id,
        user_id=user.id,
        export_format="pdf",
        file_name=file_name,
        storage_path=str(pdf_path),
        file_size_bytes=size_bytes,
    )
    db.add(export)
    db.commit()
    db.refresh(export)
    return export

