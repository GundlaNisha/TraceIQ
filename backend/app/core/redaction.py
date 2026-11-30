"""Redact common credential formats before code or prompts leave the process."""

from __future__ import annotations

import re

_PRIVATE_KEY = re.compile(
    r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----.*?-----END [A-Z0-9 ]*PRIVATE KEY-----",
    re.DOTALL,
)
_TOKEN_PATTERNS = (
    re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{16,}\b"),
    re.compile(r"\b(?:sk_live_|sk_test_|AIza)[A-Za-z0-9_-]{16,}\b"),
    re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
    re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/-]{16,}={0,2}"),
)
_SECRET_KEYS = (
    "api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|"
    "secret(?:[_-]?key)?|password|passwd|private[_-]?key|authorization|"
    "credential(?:s)?|signing[_-]?key|webhook[_-]?secret"
)
_QUOTED_SECRET_ASSIGNMENT = re.compile(
    rf"(?i)(?P<prefix>[\"']?\b(?:{_SECRET_KEYS})[\"']?\s*[:=]\s*)"
    r"(?P<quote>[\"'])(?P<value>[^\r\n\"']{6,})(?P=quote)"
)
_BARE_SECRET_ASSIGNMENT = re.compile(
    rf"(?i)(?P<prefix>[\"']?\b(?:{_SECRET_KEYS})[\"']?\s*[:=]\s*)"
    r"(?P<value>[^\s,;#}\]\"'($]{10,})"
)


def redact_sensitive_text(value: str) -> str:
    """Mask recognizable credentials while leaving surrounding code intact."""
    redacted = _PRIVATE_KEY.sub("[REDACTED PRIVATE KEY]", value)
    for pattern in _TOKEN_PATTERNS:
        redacted = pattern.sub("[REDACTED TOKEN]", redacted)
    redacted = _QUOTED_SECRET_ASSIGNMENT.sub(
        lambda match: f"{match.group('prefix')}{match.group('quote')}[REDACTED]{match.group('quote')}",
        redacted,
    )
    return _BARE_SECRET_ASSIGNMENT.sub(
        lambda match: f"{match.group('prefix')}[REDACTED]", redacted
    )


def is_sensitive_path(path: str) -> bool:
    """Exclude common secret stores and credential bundles from indexing."""
    parts = [part.lower() for part in path.replace("\\", "/").split("/")]
    basename = parts[-1] if parts else ""
    if any(part in {".aws", ".ssh", ".gcloud", ".azure", ".kube", "secrets", "credentials"} for part in parts[:-1]):
        return True
    if basename.startswith(".env"):
        return True
    if basename in {
        "credentials.json",
        "application_default_credentials.json",
        "secrets.json",
        "secrets.yaml",
        "secrets.yml",
        "id_rsa",
        "id_ed25519",
        "known_hosts",
    }:
        return True
    if basename.startswith(("service-account", "firebase-adminsdk")) and basename.endswith(".json"):
        return True
    return basename.endswith((".pem", ".key", ".p12", ".pfx", ".jks", ".keystore", ".tfstate", ".tfstate.backup"))
