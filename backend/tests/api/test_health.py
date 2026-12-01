import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app


@pytest.fixture
async def direct_client():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac


async def test_health_liveness(direct_client: AsyncClient):
    response = await direct_client.get("/api/v1/health/liveness")
    assert response.status_code == 200
    assert response.json() == {"status": "alive"}


async def test_health_ai_telemetry_requires_authentication(direct_client: AsyncClient):
    response = await direct_client.get("/api/v1/health/ai")
    assert response.status_code == 401

