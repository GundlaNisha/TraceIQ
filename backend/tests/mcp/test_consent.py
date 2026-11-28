from app.mcp.auth.routes import ConsentRequest


def test_consent_can_be_denied_without_a_workspace() -> None:
    consent = ConsentRequest(
        request_id="a" * 32,
        approved=False,
    )

    assert consent.workspace_id is None