"""Pydantic request/response contracts (camelCase on the wire)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

Role = Literal["intake_officer", "reviewing_officer", "supervisor", "auditor"]
CaseType = Literal["permit", "benefits", "grievance", "compliance", "verification"]
Priority = Literal["low", "medium", "high", "critical"]
CaseStatus = Literal["queued", "intake", "investigating", "awaiting_review", "approved", "rejected", "escalated", "returned"]
Decision = Literal["approve", "approve_with_conditions", "request_information", "escalate", "reject"]
DecisionAction = Literal["approve", "edit", "escalate"]


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, str_strip_whitespace=True)


class Officer(CamelModel):
    id: str
    name: str
    title: str
    department: str
    email: str
    role: Role


class TokenRequest(CamelModel):
    role: Role = "reviewing_officer"
    mode: Literal["simulation"] | None = Field(
        default=None, description="Optional assertion; the server refuses demo tokens when not in simulation mode."
    )


class TokenResponse(CamelModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    mode: str
    officer: Officer


class ApplicantIn(CamelModel):
    name: str = Field(min_length=1, max_length=200)
    entity_type: Literal["individual", "company", "partnership", "trust", "government"] = "individual"
    contact: str = Field(default="", max_length=200)
    location: str = Field(default="", max_length=200)


class TagIn(CamelModel):
    label: str = Field(min_length=1, max_length=40)
    tone: Literal["blue", "violet", "emerald", "amber", "rose", "slate"] = "slate"


class CaseCreate(CamelModel):
    title: str = Field(min_length=4, max_length=200)
    type: CaseType
    priority: Priority = "medium"
    department: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=4000)
    applicant: ApplicantIn
    jurisdiction: str = Field(default="", max_length=160)
    channel: str = Field(default="API intake", max_length=120)
    sla_hours: int = Field(default=72, ge=1, le=720)
    policy_codes: list[str] = Field(default_factory=list)
    declared_facts: dict[str, Any] = Field(default_factory=dict)
    tags: list[TagIn] = Field(default_factory=list)


class DocumentIn(CamelModel):
    name: str = Field(min_length=1, max_length=200)
    kind: Literal["pdf", "docx", "txt", "image", "csv"] = "txt"
    text: str = Field(default="", max_length=500_000)
    pages_text: list[str] = Field(default_factory=list)
    page_count: int = Field(default=1, ge=1, le=500)
    size_kb: int | None = Field(default=None, ge=0)
    parse_status: Literal["parsed", "failed", "empty"] = "parsed"

    @model_validator(mode="after")
    def _content_required(self) -> "DocumentIn":
        if self.kind in {"pdf", "docx", "txt", "csv"} and self.parse_status == "parsed" and not (
            self.text.strip() or any(page.strip() for page in self.pages_text)
        ):
            raise ValueError("Parsed documents must include extracted text.")
        return self


class DecisionIn(CamelModel):
    action: DecisionAction
    final_decision: Decision
    reasoning: str = Field(min_length=20, max_length=4000)
    edited_summary: str | None = Field(default=None, max_length=4000)
    edited_conditions: list[str] = Field(default_factory=list)
    escalated_to: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _edits_are_substantive(self) -> "DecisionIn":
        if self.action == "edit" and not (self.edited_summary or self.edited_conditions):
            raise ValueError("An edited decision must include an edited summary or at least one edited condition.")
        if self.action == "escalate" and self.final_decision != "escalate":
            raise ValueError("The escalate action must record escalate as the final decision.")
        return self


class CaseSummary(CamelModel):
    id: str
    ref: str
    title: str
    type: str
    status: str
    priority: str
    department: str
    applicant_name: str
    created_at: str
    updated_at: str
    has_recommendation: bool
    has_decision: bool
    decision: str | None = None
    risk_level: str | None = None
    confidence: float | None = None


class CaseDetail(CamelModel):
    case: dict[str, Any]
    recommendation: dict[str, Any] | None = None
    decision: dict[str, Any] | None = None
    audit_count: int = 0


class InvestigationResponse(CamelModel):
    case_id: str
    ref: str
    status: str
    mode: str
    engine: str
    recommendation: dict[str, Any]
    audit_entries: int


class DecisionResponse(CamelModel):
    case_id: str
    ref: str
    status: str
    decision: dict[str, Any]
    audit_entry: dict[str, Any]


class ChainVerification(CamelModel):
    valid: bool
    checked: int
    entries: int
    broken_at_seq: int | None = None
    message: str
