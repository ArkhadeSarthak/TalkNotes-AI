from pydantic import BaseModel, Field


class ActionItemAI(BaseModel):
    task: str = Field(min_length=1)
    owner: str = Field(default="not mentioned")
    due_date: str = Field(default="not mentioned")
    priority: str = Field(default="MEDIUM")
    status: str = Field(default="pending")
    evidence_segment_ids: list[str] = Field(default_factory=list)


class DecisionAI(BaseModel):
    decision: str = Field(min_length=1)
    rationale: str = Field(default="")
    evidence_segment_ids: list[str] = Field(default_factory=list)


class SummaryAIOutput(BaseModel):
    summary: list[str] = Field(min_length=5, max_length=5)
    executive_overview: str = Field(default="")


class ActionItemsAIOutput(BaseModel):
    action_items: list[ActionItemAI] = Field(default_factory=list)


class DecisionsAIOutput(BaseModel):
    decisions: list[DecisionAI] = Field(default_factory=list)


class ChatbotAIOutput(BaseModel):
    answer: str = Field(min_length=1)
    grounded: bool
    used_segment_ids: list[str] = Field(default_factory=list)

