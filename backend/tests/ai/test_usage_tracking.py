from decimal import Decimal
from types import SimpleNamespace

import pytest

from app.core.config import settings
from app.modules.usage.services import pricing
from app.modules.usage.services.pricing import (
    PRICE_SOURCE_LITELLM,
    PRICE_SOURCE_LOCAL,
    PRICE_SOURCE_OVERRIDE,
    PRICE_SOURCE_UNKNOWN,
    calculate_cost,
    resolve_price,
)
from app.modules.usage.services.recorder import (
    estimate_tokens,
    extract_token_usage,
)


def test_resolve_price_uses_litellm_for_known_model():
    quote = resolve_price("gemini", "gemini/gemini-3.5-flash-lite")
    assert quote.source == PRICE_SOURCE_LITELLM
    assert quote.input_per_1m is not None
    assert quote.output_per_1m is not None
    assert quote.input_per_1m > 0


def test_resolve_price_marks_unknown_models_without_guessing():
    quote = resolve_price("custom", "custom/definitely-not-priced-model")
    assert quote.source == PRICE_SOURCE_UNKNOWN
    assert quote.input_per_1m is None
    assert quote.output_per_1m is None


def test_resolve_price_treats_local_embeddings_as_free():
    quote = resolve_price("local", "all-MiniLM-L6-v2")
    assert quote.source == PRICE_SOURCE_LOCAL
    assert quote.input_per_1m == Decimal(0)
    assert quote.output_per_1m == Decimal(0)


def test_resolve_price_prefers_explicit_override(monkeypatch):
    pricing._price_overrides.cache_clear()
    monkeypatch.setattr(
        settings,
        "ai_price_overrides",
        '{"custom/model": {"input_per_1m": 1.5, "output_per_1m": 3.0}}',
    )
    try:
        quote = resolve_price("custom", "custom/model")
        assert quote.source == PRICE_SOURCE_OVERRIDE
        assert quote.input_per_1m == Decimal("1.5")
        assert quote.output_per_1m == Decimal("3.0")
    finally:
        pricing._price_overrides.cache_clear()


def test_calculate_cost_returns_input_output_and_total():
    quote = resolve_price("gemini", "gemini/gemini-3.5-flash-lite")
    input_cost, output_cost, total_cost = calculate_cost(quote, 1000, 500)
    assert input_cost > 0
    assert output_cost > 0
    assert total_cost == input_cost + output_cost


def test_calculate_cost_is_zero_for_unknown_prices():
    quote = resolve_price("custom", "custom/unknown-model")
    assert calculate_cost(quote, 1000, 500) == (
        Decimal(0),
        Decimal(0),
        Decimal(0),
    )


def test_extract_token_usage_supports_dict_and_objects():
    dict_usage = {
        "usage": {
            "prompt_tokens": 12,
            "completion_tokens": 7,
            "total_tokens": 19,
            "prompt_tokens_details": {"cached_tokens": 3},
        }
    }
    assert extract_token_usage(dict_usage) == (12, 7, 3, 19)

    object_usage = SimpleNamespace(
        usage=SimpleNamespace(
            input_tokens=10,
            output_tokens=4,
            total_tokens=14,
        )
    )
    assert extract_token_usage(object_usage) == (10, 4, 0, 14)


def test_extract_token_usage_returns_zero_without_usage():
    assert extract_token_usage(None) == (0, 0, 0, 0)
    assert extract_token_usage({"choices": []}) == (0, 0, 0, 0)


def test_estimate_tokens_is_positive_for_text():
    assert estimate_tokens("hello world") > 0
    assert estimate_tokens(["hello world", "another chunk"]) > 0
    assert estimate_tokens([]) == 0


@pytest.mark.parametrize("value", [0, 1, 999, 1_000, 1_000_000])
def test_calculate_cost_never_negative(value):
    quote = resolve_price("gemini", "gemini/gemini-3.5-flash-lite")
    input_cost, output_cost, total_cost = calculate_cost(quote, value, value)
    assert input_cost >= 0
    assert output_cost >= 0
    assert total_cost >= 0
