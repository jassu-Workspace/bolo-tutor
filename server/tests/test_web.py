from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app.main import app
from app.web import allowed_origins, harden

client = TestClient(app)
SITE = "https://vaani.vercel.app"


def guarded_app(origins: list[str]) -> TestClient:
    small = FastAPI()

    @small.post("/echo")
    async def echo(request: Request) -> dict[str, int]:
        return {"bytes": len(await request.body())}

    harden(small, origins, lambda path: 10)
    return TestClient(small)


def test_origins_are_exact_secure_addresses_only():
    env = {
        "ALLOWED_ORIGINS": f"{SITE}/, https://localhost, http://localhost:5173, *, "
        "https://*.vercel.app, http://other.example, https://x.example/path, ftp://x"
    }
    assert allowed_origins(env) == [SITE, "https://localhost", "http://localhost:5173"]
    assert allowed_origins({}) == []


def test_a_listed_site_may_call_the_api():
    guarded = guarded_app([SITE])
    preflight = guarded.options(
        "/echo",
        headers={
            "Origin": SITE,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == SITE
    reply = guarded.post("/echo", content=b"hi", headers={"Origin": SITE})
    assert reply.headers["access-control-allow-origin"] == SITE
    assert "access-control-allow-credentials" not in reply.headers


def test_an_unlisted_site_gets_no_permission():
    headers = {"Origin": "https://evil.example"}
    reply = guarded_app([SITE]).post("/echo", content=b"hi", headers=headers)
    assert "access-control-allow-origin" not in reply.headers


def test_without_a_list_no_cross_origin_permission_exists():
    reply = guarded_app([]).post("/echo", content=b"hi", headers={"Origin": SITE})
    assert "access-control-allow-origin" not in reply.headers


def test_a_body_without_a_length_header_is_still_capped():
    guarded = guarded_app([])
    reply = guarded.post("/echo", content=iter([b"123456", b"789012"]))
    assert reply.status_code == 413
    assert "content-security-policy" in reply.headers


def test_a_long_streamed_question_is_rejected_by_the_real_app():
    chunks = iter([b'{"transcript": "', b"a" * 20_000, b'"}'])
    reply = client.post("/api/ask", content=chunks, headers={"content-type": "application/json"})
    assert reply.status_code == 413


def test_https_requests_get_strict_transport_security():
    secure = client.get("/api/health", headers={"x-forwarded-proto": "https"})
    assert secure.headers["strict-transport-security"] == "max-age=31536000"
    assert "strict-transport-security" not in client.get("/api/health").headers


def test_api_replies_are_not_cached_and_clips_are():
    assert client.get("/api/health").headers["cache-control"] == "no-store"
    clip = client.get("/api/pack").json()["phrases"]["correct"]["clip"]
    cached = client.get(f"/audio/{clip}.mp3").headers["cache-control"]
    assert cached == "public, max-age=31536000, immutable"
