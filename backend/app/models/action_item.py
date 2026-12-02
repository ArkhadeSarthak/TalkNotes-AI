import uuid

from sqlalchemy import Boolean, ForeignKey, Index, JSON, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ActionItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "action_items"
    __table_args__ = (
        Index("ix_action_items_meeting_status", "meeting_id", "status"),
    )

    meeting_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("meetings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    task: Mapped[str] = mapped_column(Text, nullable=False)
    owner: Mapped[str] = mapped_column(String(120), default="not mentioned", nullable=False)
    due_date: Mapped[str] = mapped_column(String(64), default="not mentioned", nullable=False)
    priority: Mapped[str] = mapped_column(String(24), default="MEDIUM", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    evidence_segment_ids: Mapped[list] = mapped_column(JSON, default=list, nullable=False)

    meeting: Mapped["Meeting"] = relationship(back_populates="action_items")
