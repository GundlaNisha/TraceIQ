from __future__ import annotations

from typing import Annotated, Any, Optional
from typing_extensions import TypedDict
from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages


class AgentState(TypedDict):
    """
    Central state container for the LangGraph multi-agent orchestration workflow.
    Maintains conversation trajectory, active metadata, codebase context,
    audit findings, and Human-in-the-Loop (HITL) checkpoints.
    """
    messages: Annotated[list[BaseMessage], add_messages]
    session_id: str
    workspace_id: str
    repository_id: Optional[str]
    requirement_id: Optional[str]
    current_phase: str
    starting_points: list[dict[str, Any]]
    impact_summary: dict[str, Any]
    review_findings: list[dict[str, Any]]
    test_gaps: list[dict[str, Any]]
    pr_draft: dict[str, Any]
    pending_approval: Optional[dict[str, Any]]
    approval_status: Optional[str]
    user_feedback: Optional[str]
    next_step: Optional[str]
    tagged_entities: list[dict[str, Any]]
    entity_context: Optional[str]
    # Pasted unified diff supplied with the triggering message (```diff fences
    # or a tagged PR with stored patches). Consumed by the pre-review node.
    diff_text: Optional[str]
    execution_mode: Optional[str]
    task_intent: Optional[str]
    task_summary: Optional[str]
    pr_numbers: Optional[list[int]]
    user_id: Optional[str]
    pr_review_id: Optional[str]
    # Stable per-request identifier used to deduplicate usage events on retries.
    usage_run_id: Optional[str]
