from typing import Literal

from pydantic import BaseModel, Field


class ImpactedFile(BaseModel):
    file_path: str
    confidence: float  # 0.0 to 1.0
    reasoning: str
    related_symbols: list[str]
    related_tests: list[str]


class ImpactAnalysisOutput(BaseModel):
    impacted_files: list[ImpactedFile]


class PRReviewFindingOutput(BaseModel):
    file_path: str
    line_number: int | None
    severity: Literal["high", "medium", "low"]
    message: str
    requirement_gap: (
        str | None
    )  # How this finding violates the stated requirement (if any)


class PRReviewCodeSuggestionOutput(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    file_path: str = Field(min_length=1, max_length=1024)
    line_number: int | None = None
    rationale: str = Field(min_length=1, max_length=1200)
    language: str = Field(min_length=1, max_length=40)
    suggested_code: str = Field(min_length=1, max_length=2500)


class PRReviewOutput(BaseModel):
    findings: list[PRReviewFindingOutput]
    summary: str  # Overall AI summary of the PR review
    code_suggestions: list[PRReviewCodeSuggestionOutput] = Field(
        default_factory=list, max_length=3
    )
