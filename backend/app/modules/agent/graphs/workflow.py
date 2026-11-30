from __future__ import annotations

import logging
from typing import Any, Optional
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph

from app.modules.agent.graphs.nodes import (
    code_explorer_node,
    conversational_chat_node,
    list_pull_requests_node,
    pre_review_node,
    pr_drafter_node,
    requirement_analysis_node,
    supervisor_node,
    task_approval_node,
    verify_implementation_node,
)
from app.modules.agent.graphs.state import AgentState

logger = logging.getLogger(__name__)

# Default in-memory checkpoint saver for active sessions
_default_checkpointer: BaseCheckpointSaver = MemorySaver()


def _route_supervisor(state: AgentState) -> str:
    """Routes execution from supervisor to appropriate domain agent node or terminates."""
    next_step = state.get("next_step")
    if next_step in ("code_explorer", "pre_review", "pr_drafter", "conversational_chat", "verify_implementation", "list_pull_requests", "requirement_analysis"):
        return next_step
    return "end"


def _route_after_task_gate(state: AgentState) -> str:
    if state.get("approval_status") != "approved":
        return "end"
    return state.get("next_step") or "end"


def build_agent_graph(checkpointer: Optional[BaseCheckpointSaver] = None):
    """
    Constructs and compiles the TraceIQ Multi-Agent LangGraph workflow.
    Enforces Human-in-the-Loop checkpointer gates before standards audits and PR generation.
    """
    builder = StateGraph(AgentState)

    # Register domain agent nodes
    builder.add_node("supervisor", supervisor_node)
    builder.add_node("task_approval", task_approval_node)
    builder.add_node("conversational_chat", conversational_chat_node)
    builder.add_node("code_explorer", code_explorer_node)
    builder.add_node("verify_implementation", verify_implementation_node)
    builder.add_node("list_pull_requests", list_pull_requests_node)
    builder.add_node("requirement_analysis", requirement_analysis_node)
    builder.add_node("pre_review", pre_review_node)
    builder.add_node("pr_drafter", pr_drafter_node)

    # Entry edge
    builder.add_edge(START, "supervisor")

    # Conditional routing from supervisor
    builder.add_conditional_edges(
        "supervisor",
        lambda state: "task_approval" if (
            state.get("execution_mode") == "permission"
            and (state.get("task_intent") != "chat" or state.get("repository_id") or state.get("requirement_id"))
        ) else _route_supervisor(state),
        {
            "task_approval": "task_approval",
            "code_explorer": "code_explorer",
            "pre_review": "pre_review",
            "pr_drafter": "pr_drafter",
            "conversational_chat": "conversational_chat",
            "verify_implementation": "verify_implementation",
            "list_pull_requests": "list_pull_requests",
            "requirement_analysis": "requirement_analysis",
            "end": END,
        },
    )

    builder.add_conditional_edges(
        "task_approval",
        _route_after_task_gate,
        {
            "code_explorer": "code_explorer",
            "pre_review": "pre_review",
            "pr_drafter": "pr_drafter",
            "conversational_chat": "conversational_chat",
            "verify_implementation": "verify_implementation",
            "list_pull_requests": "list_pull_requests",
            "requirement_analysis": "requirement_analysis",
            "end": END,
        },
    )

    # Verification verdict -> End (no HITL; user drills in with follow-ups)
    builder.add_edge("verify_implementation", END)
    builder.add_edge("list_pull_requests", END)
    builder.add_edge("requirement_analysis", END)

    # Conversational Chat -> End
    builder.add_edge("conversational_chat", END)

    builder.add_edge("code_explorer", END)
    builder.add_edge("pre_review", END)

    # PR Drafter -> End
    builder.add_edge("pr_drafter", END)

    saver = checkpointer if checkpointer is not None else _default_checkpointer
    return builder.compile(checkpointer=saver)


# Singleton compiled graph instance
agent_graph = build_agent_graph()
