"""
Enterprise AI Advisor — Backend integration tests
Covers: health, auth, projects CRUD + isolation, chat (multi-turn),
knowledge endpoints, recommendations (4 tabs), stats overview.
"""
import os
import uuid
import time
import pytest
import requests

BASE_URL = os.environ.get("BACKEND_URL", os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8000")).rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@enterprise-ai.dev"
DEMO_PASS = "demo1234"


# ---------------- fixtures ----------------
@pytest.fixture(scope="session")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


@pytest.fixture(scope="session")
def demo_token(s):
    r = s.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASS}, timeout=30)
    assert r.status_code == 200, f"demo login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def demo_headers(demo_token):
    return {"Authorization": f"Bearer {demo_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def secondary_user(s):
    """Create a fresh user used to verify multi-tenant isolation."""
    email = f"test_{uuid.uuid4().hex[:8]}@enterprise-ai.dev"
    r = s.post(f"{API}/auth/register", json={
        "email": email,
        "password": "secret123",
        "full_name": "Tenant B",
        "company": "B Corp",
        "role": "PM",
    }, timeout=30)
    assert r.status_code == 200, r.text
    body = r.json()
    return {"email": email, "token": body["access_token"], "user": body["user"]}


# ---------------- health ----------------
class TestHealth:
    def test_health_ok(self, s):
        r = s.get(f"{API}/health", timeout=15)
        assert r.status_code == 200
        b = r.json()
        assert b["status"] == "ok"
        assert "claude-sonnet-4-5" in b["model"]


# ---------------- auth ----------------
class TestAuth:
    def test_register_and_login(self, s):
        email = f"test_{uuid.uuid4().hex[:8]}@enterprise-ai.dev"
        r = s.post(f"{API}/auth/register", json={
            "email": email, "password": "abc12345",
            "full_name": "Test User", "company": "Acme", "role": "CTO",
        }, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "access_token" in body
        assert body["user"]["email"] == email
        # login
        r2 = s.post(f"{API}/auth/login", json={"email": email, "password": "abc12345"}, timeout=30)
        assert r2.status_code == 200
        assert r2.json()["user"]["email"] == email

    def test_demo_login(self, s):
        r = s.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASS}, timeout=30)
        assert r.status_code == 200
        assert r.json()["user"]["email"] == DEMO_EMAIL

    def test_login_invalid(self, s):
        r = s.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": "wrong"}, timeout=30)
        assert r.status_code == 401

    def test_me_with_token(self, s, demo_headers):
        r = s.get(f"{API}/auth/me", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        assert r.json()["email"] == DEMO_EMAIL

    def test_me_without_token(self, s):
        r = s.get(f"{API}/auth/me", timeout=15)
        assert r.status_code == 401


# ---------------- projects CRUD + isolation ----------------
class TestProjects:
    project_id = None

    def test_create_project(self, s, demo_headers):
        r = s.post(f"{API}/projects", headers=demo_headers, json={
            "name": "TEST_AIChatbot",
            "use_case": "Customer support chatbot using RAG",
            "budget_monthly_usd": 5000,
            "expected_monthly_users": 10000,
            "latency_requirement_ms": 1500,
            "compliance": ["SOC2"],
            "notes": "test"
        }, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["name"] == "TEST_AIChatbot"
        assert d["user_id"]
        TestProjects.project_id = d["id"]

    def test_list_projects(self, s, demo_headers):
        r = s.get(f"{API}/projects", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        ids = [p["id"] for p in r.json()]
        assert TestProjects.project_id in ids

    def test_get_project(self, s, demo_headers):
        r = s.get(f"{API}/projects/{TestProjects.project_id}", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_AIChatbot"

    def test_update_project(self, s, demo_headers):
        r = s.put(f"{API}/projects/{TestProjects.project_id}", headers=demo_headers, json={
            "name": "TEST_AIChatbot_v2",
            "use_case": "Updated use case",
            "budget_monthly_usd": 8000,
        }, timeout=30)
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_AIChatbot_v2"
        # verify persisted
        r2 = s.get(f"{API}/projects/{TestProjects.project_id}", headers=demo_headers, timeout=15)
        assert r2.json()["name"] == "TEST_AIChatbot_v2"

    def test_isolation_other_user_cannot_read(self, s, secondary_user):
        h = {"Authorization": f"Bearer {secondary_user['token']}"}
        r = s.get(f"{API}/projects/{TestProjects.project_id}", headers=h, timeout=15)
        assert r.status_code == 404

    def test_isolation_other_user_cannot_delete(self, s, secondary_user):
        h = {"Authorization": f"Bearer {secondary_user['token']}"}
        r = s.delete(f"{API}/projects/{TestProjects.project_id}", headers=h, timeout=15)
        assert r.status_code == 404

    def test_zz_delete_project(self, s, demo_headers):
        r = s.delete(f"{API}/projects/{TestProjects.project_id}", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        r2 = s.get(f"{API}/projects/{TestProjects.project_id}", headers=demo_headers, timeout=15)
        assert r2.status_code == 404


# ---------------- knowledge ----------------
class TestKnowledge:
    def test_llm_models(self, s, demo_headers):
        r = s.get(f"{API}/knowledge/llm-models", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        data = r.json()
        # Either array or object containing one
        assert data, "knowledge llm-models is empty"

    def test_architectures(self, s, demo_headers):
        r = s.get(f"{API}/knowledge/architectures", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        assert r.json()

    def test_frameworks(self, s, demo_headers):
        r = s.get(f"{API}/knowledge/frameworks", headers=demo_headers, timeout=15)
        assert r.status_code == 200

    def test_rag(self, s, demo_headers):
        r = s.get(f"{API}/knowledge/rag-patterns", headers=demo_headers, timeout=15)
        assert r.status_code == 200


# ---------------- chat (LLM, slow) ----------------
class TestChat:
    sid = None

    def test_create_session(self, s, demo_headers):
        r = s.post(f"{API}/chat/sessions", headers=demo_headers, json={"title": "TEST_session"}, timeout=20)
        assert r.status_code == 200
        TestChat.sid = r.json()["id"]

    def test_send_message(self, s, demo_headers):
        r = s.post(
            f"{API}/chat/sessions/{TestChat.sid}/message",
            headers=demo_headers,
            json={"content": "In one short sentence, what is RAG?"},
            timeout=60,
        )
        assert r.status_code == 200, r.text
        b = r.json()
        assert b["user_message"]["role"] == "user"
        assert b["assistant_message"]["role"] == "assistant"
        assert len(b["assistant_message"]["content"]) > 0

    def test_list_messages(self, s, demo_headers):
        r = s.get(f"{API}/chat/sessions/{TestChat.sid}/messages", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        msgs = r.json()["messages"]
        assert len(msgs) >= 2
        # chronological
        roles = [m["role"] for m in msgs]
        assert roles[0] == "user" and roles[1] == "assistant"

    def test_zz_delete_session(self, s, demo_headers):
        r = s.delete(f"{API}/chat/sessions/{TestChat.sid}", headers=demo_headers, timeout=15)
        assert r.status_code == 200


# ---------------- recommendations (LLM, slow) ----------------
class TestRecommendations:
    project_id = None

    @classmethod
    def _create_project(cls, s, demo_headers):
        if cls.project_id:
            return cls.project_id
        r = s.post(f"{API}/projects", headers=demo_headers, json={
            "name": "TEST_RecProj",
            "use_case": "RAG for legal docs, 5k monthly users, SOC2",
            "budget_monthly_usd": 4000,
            "expected_monthly_users": 5000,
            "latency_requirement_ms": 2000,
            "compliance": ["SOC2"],
        }, timeout=30)
        assert r.status_code == 200
        cls.project_id = r.json()["id"]
        return cls.project_id

    def test_cost_recommendation(self, s, demo_headers):
        pid = self._create_project(s, demo_headers)
        r = s.post(f"{API}/recommendations/generate", headers=demo_headers,
                   json={"project_id": pid, "tab": "cost"}, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()["data"]
        assert "monthly_total_usd" in data
        assert "breakdown" in data and isinstance(data["breakdown"], list)
        assert "forecast_months" in data

    def test_architecture_recommendation(self, s, demo_headers):
        pid = self._create_project(s, demo_headers)
        r = s.post(f"{API}/recommendations/generate", headers=demo_headers,
                   json={"project_id": pid, "tab": "architecture"}, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()["data"]
        assert "stacks" in data and isinstance(data["stacks"], list)
        assert len(data["stacks"]) >= 1

    def test_roadmap_recommendation(self, s, demo_headers):
        pid = self._create_project(s, demo_headers)
        r = s.post(f"{API}/recommendations/generate", headers=demo_headers,
                   json={"project_id": pid, "tab": "roadmap"}, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()["data"]
        assert "phases" in data and isinstance(data["phases"], list)

    def test_experimentation_recommendation(self, s, demo_headers):
        pid = self._create_project(s, demo_headers)
        r = s.post(f"{API}/recommendations/generate", headers=demo_headers,
                   json={"project_id": pid, "tab": "experimentation"}, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()["data"]
        assert "options" in data and isinstance(data["options"], list)

    def test_cloud_recommendation(self, s, demo_headers):
        pid = self._create_project(s, demo_headers)
        r = s.post(f"{API}/recommendations/generate", headers=demo_headers,
                   json={"project_id": pid, "tab": "cloud"}, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()["data"]
        assert "monthly_comparison" in data and isinstance(data["monthly_comparison"], list)
        assert len(data["monthly_comparison"]) == 3, "expected 3 providers"
        providers = {p.get("provider", "").upper() for p in data["monthly_comparison"]}
        # accept exact AWS/Azure/GCP labels
        assert any("AWS" in pr for pr in providers)
        assert any("AZURE" in pr for pr in providers)
        assert any("GCP" in pr or "GOOGLE" in pr for pr in providers)
        assert "service_mapping" in data and isinstance(data["service_mapping"], dict)
        assert "recommended_provider" in data
        assert "savings_levers" in data
        assert "compliance_notes" in data

    def test_list_recommendations(self, s, demo_headers):
        pid = self._create_project(s, demo_headers)
        r = s.get(f"{API}/recommendations/{pid}", headers=demo_headers, timeout=20)
        assert r.status_code == 200
        out = r.json()
        for tab in ("cost", "architecture", "roadmap", "experimentation", "cloud"):
            assert tab in out, f"missing tab {tab} in /api/recommendations/{{pid}} response"

    def test_export_brief_markdown(self, s, demo_headers):
        pid = self._create_project(s, demo_headers)
        r = s.get(f"{API}/projects/{pid}/export", headers=demo_headers, timeout=20)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "markdown" in body and "project" in body
        md = body["markdown"]
        assert isinstance(md, str) and len(md) > 100
        assert "Enterprise AI Advisor" in md
        # All 5 sections expected since all recs were generated above
        assert "Cost Advisor" in md
        assert "Architecture" in md
        assert "Roadmap" in md
        assert "Experimentation" in md
        assert "Cloud Cost Comparison" in md
        assert body["project"]["id"] == pid

    def test_export_brief_isolation(self, s, secondary_user):
        # Other user cannot export demo's project -> 404
        pid = TestRecommendations.project_id
        assert pid, "no project created"
        h = {"Authorization": f"Bearer {secondary_user['token']}"}
        r = s.get(f"{API}/projects/{pid}/export", headers=h, timeout=15)
        assert r.status_code == 404

    def test_zz_cleanup(self, s, demo_headers):
        if TestRecommendations.project_id:
            s.delete(f"{API}/projects/{TestRecommendations.project_id}", headers=demo_headers, timeout=15)


# ---------------- blueprint (LLM, slow ~30-60s) ----------------
class TestBlueprint:
    project_id = None

    def test_blueprint_extract_basic(self, s, demo_headers):
        r = s.post(f"{API}/blueprint/extract", headers=demo_headers, json={
            "problem_statement": "We want to build a HIPAA-compliant clinical-notes summarization assistant for hospital staff. Roughly 8000 monthly users, sub-second latency preferred."
        }, timeout=90)
        assert r.status_code == 200, r.text
        d = r.json()
        for key in ("name", "use_case", "budget_monthly_usd", "expected_monthly_users",
                    "latency_requirement_ms", "compliance", "priority", "clarifying_questions"):
            assert key in d, f"missing key {key} in extract response"
        assert isinstance(d["clarifying_questions"], list)

    def test_blueprint_extract_overrides(self, s, demo_headers):
        r = s.post(f"{API}/blueprint/extract", headers=demo_headers, json={
            "problem_statement": "Internal AI search across 200k engineering docs. About 2000 users.",
            "budget_monthly_usd": 12345,
            "expected_monthly_users": 9999,
            "compliance": ["SOC2", "GDPR"],
            "priority": "accuracy",
        }, timeout=90)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["budget_monthly_usd"] == 12345
        assert d["expected_monthly_users"] == 9999
        assert d["compliance"] == ["SOC2", "GDPR"]
        assert d["priority"] == "accuracy"

    def test_blueprint_generate_unauthenticated(self, s):
        r = s.post(f"{API}/blueprint/generate",
                   json={"problem_statement": "Build a customer support copilot for SaaS."},
                   timeout=15)
        assert r.status_code in (401, 403), f"expected unauthenticated reject, got {r.status_code}"

    def test_blueprint_generate_full_flow(self, s, demo_headers):
        # SLOW: kicks off 1 extract + 5 recommendations in parallel, then polls job status.
        r = s.post(f"{API}/blueprint/generate", headers=demo_headers, json={
            "problem_statement": "TEST_BP Build an AI risk-scoring agent for fintech KYC. ~3000 reviews/day, SOC2 compliance, must respond < 2s.",
            "budget_monthly_usd": 6000,
            "expected_monthly_users": 5000,
            "compliance": ["SOC2"],
            "priority": "accuracy",
        }, timeout=300)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "job_id" in body and body["status"] == "running"

        job = None
        deadline = time.time() + 240
        while time.time() < deadline:
            jr = s.get(f"{API}/blueprint/jobs/{body['job_id']}", headers=demo_headers, timeout=20)
            assert jr.status_code == 200, jr.text
            job = jr.json()
            if job["status"] in ("done", "failed"):
                break
            time.sleep(3)

        assert job and job["status"] == "done", job
        TestBlueprint.project_id = job["project_id"]
        recs = job["recommendations"]
        for tab in ("cost", "architecture", "roadmap", "experimentation", "cloud"):
            assert tab in recs, f"recommendations missing {tab}"
        non_null = [t for t, v in recs.items() if v]
        assert len(non_null) >= 4, f"Too many tabs failed: only {non_null} succeeded"

    def test_blueprint_recommendations_listed(self, s, demo_headers):
        if not TestBlueprint.project_id:
            pytest.skip("blueprint generate did not run")
        r = s.get(f"{API}/recommendations/{TestBlueprint.project_id}", headers=demo_headers, timeout=20)
        assert r.status_code == 200
        out = r.json()
        for tab in ("cost", "architecture", "roadmap", "experimentation", "cloud"):
            assert tab in out

    def test_zz_blueprint_cleanup(self, s, demo_headers):
        if TestBlueprint.project_id:
            s.delete(f"{API}/projects/{TestBlueprint.project_id}", headers=demo_headers, timeout=15)


# ---------------- stats ----------------
class TestStats:
    def test_overview(self, s, demo_headers):
        r = s.get(f"{API}/stats/overview", headers=demo_headers, timeout=15)
        assert r.status_code == 200
        b = r.json()
        for k in ("projects", "chat_sessions", "messages", "recommendations", "model"):
            assert k in b
        assert "claude" in b["model"].lower()
