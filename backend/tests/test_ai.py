"""No network: fake engine, httpx.MockTransport and a stub Claude client."""

import base64
import json
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

import ai
from aiengine import ContentError, Engine, ProviderError, ProviderStore
from aiengine.providers import Anthropic, Gemini, OpenAICompat
from main import app

JPEG = b"\xff\xd8fake"
CASES = json.loads((Path(__file__).parents[2] / "shared" / "naming-cases.json").read_text())


class Fake:
    def __init__(self, reply):
        self.reply, self.images = reply, []

    def complete(self, system, prompt, max_tokens, image=None):
        self.images.append(image)
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


def engine(*replies):
    fakes = [Fake(r) for r in replies]
    configs = [{"id": str(i), "label": f"P{i}", "model": "m", "enabled": True} for i in range(len(fakes))]
    return Engine(configs, factory=lambda cfg, http: fakes[int(cfg["id"])])


@pytest.fixture
def client(tmp_path):
    store = ProviderStore(tmp_path / "providers.json")
    app.dependency_overrides[ai.get_store] = lambda: store
    yield TestClient(app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
    app.dependency_overrides.clear()


def classify(client, fake_engine):
    app.dependency_overrides[ai.get_engine] = lambda: fake_engine
    return client.post("/api/ai/classify", json={"folders": ["Beach"], "image": base64.b64encode(JPEG).decode()})


@pytest.mark.parametrize("case", CASES["patterns"], ids=lambda c: c["input"])
def test_patterns_match_shared_cases(case):
    assert ai.valid_pattern(case["input"]) is case["valid"]


def test_classify_fails_over_and_rejects_unknown_folders(client):
    reply = classify(client, engine(ProviderError("HTTP 429"), '{"folder": "../etc", "description": "sand"}'))
    assert reply.json() == {"folder": "Needs Review", "description": "sand", "provider": "P1"}


def test_classify_errors(client):
    assert classify(client, engine("no json here")).status_code == 422
    assert classify(client, engine(ContentError("cut off"))).status_code == 422
    assert classify(client, engine(ProviderError("HTTP 500"))).status_code == 503


def test_plan_drops_invalid_folders_and_pattern(client):
    app.dependency_overrides[ai.get_engine] = lambda: engine(
        '{"folders": ["Beach", "beach", "a/b", "CON", "Needs Review", 3], "pattern": "../{seq}"}')
    body = client.post("/api/ai/plan", json={"prompt": "x"}).json()
    assert body["folders"] == ["Beach"] and body["pattern"] == ai.DEFAULT_PATTERN


def test_keys_stay_private_and_follow_their_server(client):
    cfg = {"kind": "openai_compat", "label": "A", "base_url": "https://one.example/v1", "api_key": "sk-secret"}
    saved = client.post("/api/ai/providers", json=cfg)
    assert "sk-secret" not in saved.text and saved.json()["providers"][0]["has_key"]
    cfg = {**cfg, "id": saved.json()["providers"][0]["id"], "api_key": ""}
    assert client.post("/api/ai/providers", json=cfg).json()["providers"][0]["has_key"]
    cfg["base_url"] = "https://evil.example/v1"
    assert not client.post("/api/ai/providers", json=cfg).json()["providers"][0]["has_key"]


def test_only_this_computer(client, monkeypatch):
    assert client.get("/api/ai/providers", headers={"origin": "https://evil.example"}).status_code == 403
    assert client.get("/api/ai/providers", headers={"host": "evil.example"}).status_code == 403
    remote = TestClient(app, base_url="http://127.0.0.1", client=("10.0.0.5", 5000))
    assert remote.get("/api/ai/providers").status_code == 403
    monkeypatch.setenv("VERCEL", "1")
    assert client.get("/api/ai/providers").status_code == 403


def test_http_adapters_send_the_image_and_hide_the_key():
    seen = []

    def handler(request):
        seen.append(json.loads(request.content))
        if "google" in request.url.host:
            return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "ok"}]}}]})
        return httpx.Response(200, json={"choices": [{"message": {"content": "ok"}}]})

    http = httpx.Client(transport=httpx.MockTransport(handler))
    assert Gemini("sk-secret", "m", http).complete("s", "p", 10, JPEG) == "ok"
    assert OpenAICompat("http://localhost/v1", "sk-secret", "m", http).complete("s", "p", 10, JPEG) == "ok"
    b64 = base64.b64encode(JPEG).decode()
    assert seen[0]["contents"][0]["parts"][0]["inlineData"]["data"] == b64
    assert seen[1]["messages"][1]["content"][1]["image_url"]["url"] == f"data:image/jpeg;base64,{b64}"

    limited = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(429)))
    with pytest.raises(ProviderError) as error:
        Gemini("sk-secret", "m", limited).complete("s", "p", 10)
    assert "sk-secret" not in str(error.value)


def test_claude_adapter_sends_the_image():
    sent = {}

    def create(**kw):
        sent.update(kw)
        return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text="ok")])

    stub = SimpleNamespace(messages=SimpleNamespace(create=create))
    assert Anthropic(None, "m", client=stub).complete("s", "p", 10, JPEG) == "ok"
    assert sent["messages"][0]["content"][0]["source"]["media_type"] == "image/jpeg"
