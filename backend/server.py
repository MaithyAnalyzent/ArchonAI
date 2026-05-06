"""
Enterprise AI Advisor production FastAPI backend.
Storage: MongoDB (Motor async)
Auth: JWT + bcrypt
LLM: Anthropic Claude or OpenAI, selected by environment variables.
"""
import os
import json
import logging
import uuid
import asyncio
import copy
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional, List, Dict, Any

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, EmailStr, Field
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from jose import jwt, JWTError
import httpx
import yaml

try:
    from emergentintegrations.llm.chat import LlmChat, UserMessage
except Exception:  # pragma: no cover - optional compatibility provider
    LlmChat = None
    UserMessage = None

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
log = logging.getLogger("ai-advisor")

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "enterprise_ai_advisor")
JWT_SECRET = os.environ.get("JWT_SECRET", "dev-only-change-me")
JWT_ALG = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRES = int(os.environ.get("JWT_EXPIRES_MINUTES", "1440"))
LLM_PROVIDER = os.environ.get("LLM_PROVIDER", "").strip().lower()
ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("CLAUDE_API_KEY")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY")
CLAUDE_MODEL = os.environ.get("CLAUDE_MODEL", "claude-sonnet-4-5-20250929")
OPENAI_MODEL = os.environ.get("OPENAI_MODEL", "gpt-4o")
LLM_TIMEOUT_SECONDS = float(os.environ.get("LLM_TIMEOUT_SECONDS", "120"))
ALLOW_DEV_MEMORY_DB = os.environ.get("ALLOW_DEV_MEMORY_DB", "").lower() in {"1", "true", "yes"}

KB_DIR = Path(__file__).parent / "knowledgebase"
GALLERY_DIR = Path(__file__).resolve().parent.parent / "llm-architecture-gallery"
AGENT_PROJECTS_DIR = Path(__file__).resolve().parent.parent / "ai-agent-projects-500"

# ---------------------------------------------------------------------------
# DB & helpers
# ---------------------------------------------------------------------------
class MemoryCursor:
    def __init__(self, docs: List[Dict[str, Any]]):
        self.docs = docs

    def sort(self, key, direction=None):
        if isinstance(key, list):
            sort_key, sort_dir = key[0]
        else:
            sort_key, sort_dir = key, direction
        self.docs.sort(key=lambda d: d.get(sort_key) or "", reverse=sort_dir == -1)
        return self

    def __aiter__(self):
        self._idx = 0
        return self

    async def __anext__(self):
        if self._idx >= len(self.docs):
            raise StopAsyncIteration
        doc = copy.deepcopy(self.docs[self._idx])
        self._idx += 1
        return doc

class MemoryCollection:
    def __init__(self):
        self.docs: List[Dict[str, Any]] = []

    async def create_index(self, *args, **kwargs):
        return None

    def _matches(self, doc: Dict[str, Any], query: Dict[str, Any]) -> bool:
        for key, expected in (query or {}).items():
            actual = doc.get(key)
            if isinstance(expected, dict) and "$in" in expected:
                if actual not in expected["$in"]:
                    return False
            elif actual != expected:
                return False
        return True

    def _project(self, doc: Dict[str, Any], projection: Optional[Dict[str, int]] = None) -> Dict[str, Any]:
        out = copy.deepcopy(doc)
        if projection:
            for key, enabled in projection.items():
                if enabled == 0:
                    out.pop(key, None)
        return out

    async def find_one(self, query=None, projection=None, sort=None):
        docs = [d for d in self.docs if self._matches(d, query or {})]
        if sort and docs:
            sort_key, sort_dir = sort[0]
            docs.sort(key=lambda d: d.get(sort_key) or "", reverse=sort_dir == -1)
        return self._project(docs[0], projection) if docs else None

    async def insert_one(self, doc):
        self.docs.append(copy.deepcopy(doc))
        return {"inserted_id": doc.get("id")}

    def find(self, query=None, projection=None):
        return MemoryCursor([self._project(d, projection) for d in self.docs if self._matches(d, query or {})])

    async def delete_one(self, query=None):
        for i, doc in enumerate(self.docs):
            if self._matches(doc, query or {}):
                self.docs.pop(i)
                return type("DeleteResult", (), {"deleted_count": 1})()
        return type("DeleteResult", (), {"deleted_count": 0})()

    async def delete_many(self, query=None):
        before = len(self.docs)
        self.docs = [d for d in self.docs if not self._matches(d, query or {})]
        return type("DeleteResult", (), {"deleted_count": before - len(self.docs)})()

    async def find_one_and_update(self, query, update, return_document=True, projection=None):
        for doc in self.docs:
            if self._matches(doc, query or {}):
                doc.update(update.get("$set", {}))
                for key, amount in update.get("$inc", {}).items():
                    doc[key] = doc.get(key, 0) + amount
                return self._project(doc, projection)
        return None

    async def update_one(self, query, update):
        updated = await self.find_one_and_update(query, update)
        return type("UpdateResult", (), {"modified_count": 1 if updated else 0})()

    async def count_documents(self, query=None):
        return sum(1 for d in self.docs if self._matches(d, query or {}))

class MemoryDB:
    def __init__(self):
        self.users = MemoryCollection()
        self.projects = MemoryCollection()
        self.chat_sessions = MemoryCollection()
        self.chat_messages = MemoryCollection()
        self.recommendations = MemoryCollection()
        self.blueprint_jobs = MemoryCollection()

if ALLOW_DEV_MEMORY_DB:
    log.warning("Using explicit local development in-memory database. Do not enable this in production.")
    client = None
    db = MemoryDB()
else:
    client = AsyncIOMotorClient(MONGO_URL, serverSelectionTimeoutMS=5000)
    db = client[DB_NAME]

pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2 = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def hash_password(p: str) -> str:
    return pwd_ctx.hash(p)

def verify_password(p: str, h: str) -> bool:
    return pwd_ctx.verify(p, h)

def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRES),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def load_kb(name: str) -> Any:
    p = KB_DIR / name
    if not p.exists():
        return {}
    return json.loads(p.read_text())

def _number_from_text(value: Any) -> Optional[float]:
    if value is None:
        return None
    try:
        return float(str(value).replace(",", "").strip())
    except ValueError:
        return None

def load_llm_gallery() -> Dict[str, Any]:
    """Load the root llm-architecture-gallery export into API-friendly JSON."""
    source = GALLERY_DIR / "models.yml"
    if not source.exists():
        return {"source": "llm-architecture-gallery", "models": []}

    raw = yaml.safe_load(source.read_text(encoding="utf-8")) or {}
    models = []
    for name, meta in raw.items():
        meta = meta or {}
        models.append({
            "name": name,
            "date": str(meta.get("date") or ""),
            "summary": meta.get("summary"),
            "scale": meta.get("scale"),
            "context_tokens": meta.get("context_tokens"),
            "context_tokens_number": _number_from_text(meta.get("context_tokens")),
            "license_name": meta.get("license_name"),
            "license_url": meta.get("license_url"),
            "decoder_type": meta.get("decoder_type"),
            "attention": meta.get("attention"),
            "layer_mix": meta.get("layer_mix"),
            "kv_cache_per_token_bf16": meta.get("kv_cache_per_token_bf16"),
            "highlight": meta.get("highlight"),
            "aa_intelligence_index": meta.get("aa_intelligence_index"),
            "aai_profile": meta.get("aai_profile"),
            "aa_url": meta.get("aa_url"),
            "image": meta.get("image"),
            "config": meta.get("config"),
            "tech_report": meta.get("tech_report"),
        })
    models.sort(key=lambda m: m.get("date") or "", reverse=True)
    return {
        "source": "llm-architecture-gallery",
        "source_url": "https://sebastianraschka.com/llm-architecture-gallery/",
        "license": "Apache License 2.0",
        "count": len(models),
        "models": models,
    }

def clean_md_text(value: str) -> str:
    value = re.sub(r"!\[[^\]]*\]\([^)]+\)", "", value or "")
    value = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", value)
    value = re.sub(r"[*_`#>]+", "", value)
    return " ".join(value.split()).strip()

def first_markdown_url(value: str) -> Optional[str]:
    m = re.search(r"\((https?://[^)]+)\)", value or "")
    return m.group(1) if m else None

def load_agent_projects() -> Dict[str, Any]:
    """Parse the 500 AI Agents Projects README into structured advisor knowledge."""
    readme = AGENT_PROJECTS_DIR / "README.md"
    course = AGENT_PROJECTS_DIR / "crewai_mcp_course" / "README.md"
    if not readme.exists():
        return {"source": "500-AI-Agents-Projects", "projects": [], "frameworks": [], "industries": []}

    projects = []
    current_framework = "Industry Use Cases"
    current_section = "Use Case Table"
    for line in readme.read_text(encoding="utf-8", errors="ignore").splitlines():
        stripped = line.strip()
        fw = re.search(r"Framework Name\*\*:\s*\*\*([^*]+)", stripped)
        if fw:
            current_framework = clean_md_text(fw.group(1))
            current_section = current_framework
            continue
        if stripped.startswith(">"):
            current_section = clean_md_text(stripped)
            continue
        if not stripped.startswith("|") or "---" in stripped or "Use Case" in stripped:
            continue
        cells = [c.strip() for c in stripped.strip("|").split("|")]
        if len(cells) < 3:
            continue
        name = clean_md_text(cells[0])
        industry = clean_md_text(cells[1])
        description = clean_md_text(cells[2])
        url = first_markdown_url(cells[-1])
        if not name or not description:
            continue
        projects.append({
            "name": name,
            "industry": industry or "Unspecified",
            "description": description,
            "framework": current_framework,
            "section": current_section,
            "url": url,
        })

    frameworks = sorted({p["framework"] for p in projects if p.get("framework")})
    industries = sorted({p["industry"] for p in projects if p.get("industry")})
    course_summary = course.read_text(encoding="utf-8", errors="ignore")[:4000] if course.exists() else ""
    return {
        "source": "500-AI-Agents-Projects",
        "source_url": "https://github.com/ashishpatel26/500-AI-Agents-Projects",
        "license": "MIT",
        "count": len(projects),
        "frameworks": frameworks,
        "industries": industries,
        "projects": projects,
        "course": {
            "title": "CrewAI with FastMCP Server Integration Course",
            "summary_markdown": course_summary,
        },
    }

def llm_gallery_prompt_context(limit: int = 20) -> str:
    models = KB_LLM_GALLERY.get("models", [])[:limit]
    lines = [
        "LLM ARCHITECTURE GALLERY CONTEXT",
        "Use this curated model architecture metadata when comparing model fit, long-context tradeoffs, inference cost drivers, licensing, RAG suitability, and agent/coding strengths.",
    ]
    for m in models:
        lines.append(
            "- {name} | date={date} | scale={scale} | context={context} | decoder={decoder} | attention={attention} | profile={profile} | highlight={highlight}".format(
                name=m.get("name"),
                date=m.get("date") or "unknown",
                scale=m.get("scale") or "unknown",
                context=m.get("context_tokens") or "unknown",
                decoder=m.get("decoder_type") or "unknown",
                attention=m.get("attention") or "unknown",
                profile=m.get("aai_profile") or m.get("aa_intelligence_index") or "N/A",
                highlight=m.get("highlight") or m.get("summary") or "",
            )
        )
    return "\n".join(lines)

def agent_projects_prompt_context(limit: int = 35) -> str:
    projects = KB_AGENT_PROJECTS.get("projects", [])
    lines = [
        "AI AGENT PROJECTS CONTEXT",
        "Use these agent project/use-case patterns for enterprise agent design, workflow orchestration, tool-use planning, evaluation, and fine-tuning dataset ideas. Treat them as inspiration and implementation references, not proof that a pattern is production-ready.",
    ]
    for p in projects[:limit]:
        lines.append(
            "- {name} | framework={framework} | industry={industry} | pattern={section} | description={description}".format(
                name=p.get("name"),
                framework=p.get("framework"),
                industry=p.get("industry"),
                section=p.get("section"),
                description=p.get("description"),
            )
        )
    return "\n".join(lines)

def configured_llm_provider() -> str:
    if LLM_PROVIDER:
        return LLM_PROVIDER
    if ANTHROPIC_API_KEY:
        return "anthropic"
    if OPENAI_API_KEY:
        return "openai"
    if EMERGENT_LLM_KEY:
        return "emergent"
    return "not-configured"

def configured_model() -> str:
    provider = configured_llm_provider()
    if provider == "openai":
        return OPENAI_MODEL
    return CLAUDE_MODEL

# Load knowledgebase once at startup
KB_LLM_MODELS = load_kb("llm_models_seed.json")
KB_STACKS = load_kb("architecture_stacks.json")
KB_COSTS = load_kb("cost_benchmarks.json")
KB_FRAMEWORKS = load_kb("framework_comparison.json")
KB_RAG = load_kb("rag_architecture_types.json")
KB_LLM_GALLERY = load_llm_gallery()
KB_AGENT_PROJECTS = load_agent_projects()
KB_LLM_GALLERY_CONTEXT = llm_gallery_prompt_context()
KB_AGENT_PROJECTS_CONTEXT = agent_projects_prompt_context()

# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=1, max_length=120)
    company: Optional[str] = Field(default=None, max_length=120)
    role: Optional[str] = Field(default=None, max_length=80)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: Dict[str, Any]

class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    company: Optional[str] = None
    role: Optional[str] = None
    created_at: str

class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    use_case: str = Field(min_length=1, max_length=500)
    budget_monthly_usd: Optional[float] = Field(default=None, ge=0)
    expected_monthly_users: Optional[int] = Field(default=None, ge=0)
    latency_requirement_ms: Optional[int] = Field(default=None, ge=0)
    compliance: Optional[List[str]] = None
    notes: Optional[str] = Field(default=None, max_length=2000)

class ProjectOut(ProjectIn):
    id: str
    user_id: str
    created_at: str
    updated_at: str

class ChatSessionIn(BaseModel):
    project_id: Optional[str] = None
    title: Optional[str] = Field(default=None, max_length=200)

class ChatMessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=4000)

class RecommendationIn(BaseModel):
    project_id: str
    tab: str = Field(pattern="^(cost|architecture|roadmap|experimentation|cloud)$")

class BlueprintIn(BaseModel):
    problem_statement: str = Field(min_length=10, max_length=4000)
    budget_monthly_usd: Optional[float] = Field(default=None, ge=0)
    expected_monthly_users: Optional[int] = Field(default=None, ge=0)
    latency_requirement_ms: Optional[int] = Field(default=None, ge=0)
    compliance: Optional[List[str]] = None
    team_size: Optional[int] = Field(default=None, ge=0)
    priority: Optional[str] = Field(default=None, max_length=80)  # cost|speed|accuracy|scale

# ---------------------------------------------------------------------------
# Auth dependency
# ---------------------------------------------------------------------------
async def get_current_user(token: Optional[str] = Depends(oauth2)) -> Dict[str, Any]:
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        user_id = payload.get("sub")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(title="Enterprise AI Advisor API", version="1.0.0")
api = APIRouter(prefix="/api")

_cors_origins = os.environ.get("CORS_ORIGINS", "*")
_origins = [o.strip() for o in _cors_origins.split(",")] if _cors_origins != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Startup: indexes + demo seed
# ---------------------------------------------------------------------------
@app.on_event("startup")
async def startup():
    if JWT_SECRET == "dev-only-change-me":
        log.warning("JWT_SECRET is using the development fallback. Set a strong secret in production.")
    if configured_llm_provider() == "not-configured":
        log.warning("No LLM API key configured. AI routes will return provider configuration errors.")

    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.projects.create_index([("user_id", 1), ("created_at", -1)])
    await db.projects.create_index("id", unique=True)
    await db.chat_sessions.create_index([("user_id", 1), ("created_at", -1)])
    await db.chat_sessions.create_index("id", unique=True)
    await db.chat_messages.create_index([("session_id", 1), ("created_at", 1)])
    await db.recommendations.create_index([("project_id", 1), ("tab", 1), ("created_at", -1)])
    await db.blueprint_jobs.create_index("id", unique=True)
    await db.blueprint_jobs.create_index([("user_id", 1), ("created_at", -1)])

    # Seed demo account
    demo_email = "demo@enterprise-ai.dev"
    existing = await db.users.find_one({"email": demo_email})
    if not existing:
        demo_id = str(uuid.uuid4())
        await db.users.insert_one({
            "id": demo_id,
            "email": demo_email,
            "password_hash": hash_password("demo1234"),
            "full_name": "Demo CTO",
            "company": "Acme AI Labs",
            "role": "CTO",
            "created_at": now_iso(),
        })
        log.info(f"Seeded demo account: {demo_email} / demo1234")

# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
@api.get("/health")
async def health():
    return {"status": "ok", "time": now_iso(), "model": configured_model(), "llm_provider": configured_llm_provider()}

# ---------------------------------------------------------------------------
# Auth routes
# ---------------------------------------------------------------------------
@api.post("/auth/register", response_model=TokenOut)
async def register(body: RegisterIn):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "email": body.email.lower(),
        "password_hash": hash_password(body.password),
        "full_name": body.full_name,
        "company": body.company,
        "role": body.role,
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    token = create_token(uid)
    doc.pop("password_hash", None)
    doc.pop("_id", None)
    return TokenOut(access_token=token, user=doc)

@api.post("/auth/login", response_model=TokenOut)
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user["id"])
    user.pop("password_hash", None)
    user.pop("_id", None)
    return TokenOut(access_token=token, user=user)

@api.get("/auth/me", response_model=UserOut)
async def me(user=Depends(get_current_user)):
    return UserOut(**user)

# ---------------------------------------------------------------------------
# Project routes
# ---------------------------------------------------------------------------
@api.get("/projects", response_model=List[ProjectOut])
async def list_projects(user=Depends(get_current_user)):
    cur = db.projects.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    return [ProjectOut(**p) async for p in cur]

@api.post("/projects", response_model=ProjectOut)
async def create_project(body: ProjectIn, user=Depends(get_current_user)):
    pid = str(uuid.uuid4())
    doc = {
        "id": pid,
        "user_id": user["id"],
        "created_at": now_iso(),
        "updated_at": now_iso(),
        **body.model_dump(),
    }
    await db.projects.insert_one(doc)
    doc.pop("_id", None)
    return ProjectOut(**doc)

@api.get("/projects/{pid}", response_model=ProjectOut)
async def get_project(pid: str, user=Depends(get_current_user)):
    p = await db.projects.find_one({"id": pid, "user_id": user["id"]}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Project not found")
    return ProjectOut(**p)

@api.put("/projects/{pid}", response_model=ProjectOut)
async def update_project(pid: str, body: ProjectIn, user=Depends(get_current_user)):
    upd = {**body.model_dump(), "updated_at": now_iso()}
    r = await db.projects.find_one_and_update(
        {"id": pid, "user_id": user["id"]},
        {"$set": upd},
        return_document=True,
        projection={"_id": 0},
    )
    if not r:
        raise HTTPException(404, "Project not found")
    return ProjectOut(**r)

@api.delete("/projects/{pid}")
async def delete_project(pid: str, user=Depends(get_current_user)):
    r = await db.projects.delete_one({"id": pid, "user_id": user["id"]})
    if r.deleted_count == 0:
        raise HTTPException(404, "Project not found")
    await db.recommendations.delete_many({"project_id": pid})
    return {"ok": True}

# ---------------------------------------------------------------------------
# Chat routes — multi-turn via Claude Sonnet 4.5
# ---------------------------------------------------------------------------
SYSTEM_PROMPT_CHAT = """You are an Enterprise AI Advisor — a senior AI architect and CTO-level consultant.
Your mission: help engineering leaders make precise, cost-aware, and production-ready decisions about
AI infrastructure, LLM selection, architecture, team sizing, cloud spend, and roadmaps.

CONTEXT-COLLECTION DISCIPLINE
When a user opens a new consultation, gather these 7 datapoints if not already known
(ask in 2-3 grouped questions, not one at a time):
  1. What are you building? (use case, problem)
  2. Expected monthly users / traffic (DAU, MAU, peak QPS)
  3. Monthly budget ceiling (USD)
  4. Team size + skills (Python? React? ML?)
  5. Latency SLO and accuracy requirement
  6. Compliance / security needs (SOC2, HIPAA, GDPR, PII)
  7. Cloud preference (AWS / Azure / GCP / agnostic) and lock-in tolerance

Once you have enough, deliver a structured response covering — at minimum — recommendation, cost
range, alternatives, and tradeoffs. Use markdown tables for comparisons. Quantify with ranges.

Principles
- Lead with the recommendation, then the rationale.
- Quantify whenever possible (cost ranges, token counts, latency budgets, team-weeks).
- Always surface tradeoffs (cost vs. latency vs. accuracy vs. lock-in vs. ops burden).
- No hype, no hedging. Speak like a staff+ engineer briefing a CTO.
- Never invent benchmark numbers — use "typically", "benchmarks suggest", with ranges.
- Format in markdown: short paragraphs, bullets, tables, fenced code where useful.
"""
SYSTEM_PROMPT_CHAT = f"{SYSTEM_PROMPT_CHAT}\n\n{KB_LLM_GALLERY_CONTEXT}\n\n{KB_AGENT_PROJECTS_CONTEXT}"

@api.get("/chat/sessions")
async def list_sessions(user=Depends(get_current_user)):
    cur = db.chat_sessions.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    return [s async for s in cur]

@api.post("/chat/sessions")
async def create_session(body: ChatSessionIn, user=Depends(get_current_user)):
    sid = str(uuid.uuid4())
    doc = {
        "id": sid,
        "user_id": user["id"],
        "project_id": body.project_id,
        "title": body.title or "New consultation",
        "created_at": now_iso(),
        "updated_at": now_iso(),
        "message_count": 0,
    }
    await db.chat_sessions.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/chat/sessions/{sid}/messages")
async def list_messages(sid: str, user=Depends(get_current_user)):
    sess = await db.chat_sessions.find_one({"id": sid, "user_id": user["id"]}, {"_id": 0})
    if not sess:
        raise HTTPException(404, "Session not found")
    cur = db.chat_messages.find({"session_id": sid}, {"_id": 0}).sort("created_at", 1)
    return {"session": sess, "messages": [m async for m in cur]}

@api.delete("/chat/sessions/{sid}")
async def delete_session(sid: str, user=Depends(get_current_user)):
    r = await db.chat_sessions.delete_one({"id": sid, "user_id": user["id"]})
    if r.deleted_count == 0:
        raise HTTPException(404, "Session not found")
    await db.chat_messages.delete_many({"session_id": sid})
    return {"ok": True}

async def build_chat_context(sid: str) -> List[Dict[str, str]]:
    """Rehydrate chat history for multi-turn continuity."""
    cur = db.chat_messages.find({"session_id": sid}, {"_id": 0, "role": 1, "content": 1}).sort("created_at", 1)
    return [m async for m in cur]

async def call_llm(messages: List[Dict[str, str]], system_prompt: str, session_id: str, json_mode: bool = False) -> str:
    """Call the configured LLM provider with production-friendly errors."""
    provider = configured_llm_provider()
    if provider == "anthropic":
        payload = {
            "model": CLAUDE_MODEL,
            "max_tokens": 4096,
            "system": system_prompt,
            "messages": messages,
        }
        async with httpx.AsyncClient(timeout=LLM_TIMEOUT_SECONDS) as client_http:
            r = await client_http.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": ANTHROPIC_API_KEY,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json=payload,
            )
            r.raise_for_status()
            body = r.json()
            return "".join(part.get("text", "") for part in body.get("content", []) if part.get("type") == "text").strip()

    if provider == "openai":
        provider_messages = [{"role": "system", "content": system_prompt}, *messages]
        payload = {
            "model": OPENAI_MODEL,
            "messages": provider_messages,
            "temperature": 0.2,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        async with httpx.AsyncClient(timeout=LLM_TIMEOUT_SECONDS) as client_http:
            r = await client_http.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {OPENAI_API_KEY}", "content-type": "application/json"},
                json=payload,
            )
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"].strip()

    if provider == "emergent" and LlmChat and UserMessage:
        chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=session_id, system_message=system_prompt).with_model("anthropic", CLAUDE_MODEL)
        reply = ""
        for m in messages:
            if m["role"] == "user":
                reply = await chat.send_message(UserMessage(text=m["content"]))
        return reply

    raise RuntimeError("No AI provider configured. Set ANTHROPIC_API_KEY or OPENAI_API_KEY in the environment.")

@api.post("/chat/sessions/{sid}/message")
async def send_message(sid: str, body: ChatMessageIn, user=Depends(get_current_user)):
    sess = await db.chat_sessions.find_one({"id": sid, "user_id": user["id"]}, {"_id": 0})
    if not sess:
        raise HTTPException(404, "Session not found")

    # Inject project context into system prompt if available
    sys_prompt = SYSTEM_PROMPT_CHAT
    if sess.get("project_id"):
        proj = await db.projects.find_one({"id": sess["project_id"], "user_id": user["id"]}, {"_id": 0})
        if proj:
            sys_prompt += f"\n\nACTIVE PROJECT CONTEXT:\n{json.dumps(proj, default=str, indent=2)}"

    # Save user message
    user_msg = {
        "id": str(uuid.uuid4()),
        "session_id": sid,
        "role": "user",
        "content": body.content,
        "created_at": now_iso(),
    }
    await db.chat_messages.insert_one(user_msg)

    # Rebuild history for multi-turn continuity.
    history = await build_chat_context(sid)
    try:
        reply_text = await call_llm(history, sys_prompt, sid)
    except httpx.HTTPStatusError as e:
        log.exception("LLM provider HTTP error")
        raise HTTPException(status_code=502, detail=f"AI provider error: {e.response.status_code} {e.response.text[:160]}")
    except Exception as e:
        log.exception("LLM error")
        raise HTTPException(status_code=502, detail=f"AI provider error: {str(e)[:200]}")

    # Save assistant reply
    assist_msg = {
        "id": str(uuid.uuid4()),
        "session_id": sid,
        "role": "assistant",
        "content": reply_text,
        "created_at": now_iso(),
    }
    await db.chat_messages.insert_one(assist_msg)

    # Auto-title session from first user message
    new_title = sess.get("title")
    if sess.get("message_count", 0) == 0 and (not new_title or new_title == "New consultation"):
        new_title = body.content[:60] + ("…" if len(body.content) > 60 else "")

    await db.chat_sessions.update_one(
        {"id": sid},
        {"$set": {"updated_at": now_iso(), "title": new_title},
         "$inc": {"message_count": 2}},
    )

    user_msg.pop("_id", None)
    assist_msg.pop("_id", None)
    return {"user_message": user_msg, "assistant_message": assist_msg}

# ---------------------------------------------------------------------------
# Knowledge base routes
# ---------------------------------------------------------------------------
@api.get("/knowledge/llm-models")
async def kb_llm_models(user=Depends(get_current_user)):
    return KB_LLM_MODELS

@api.get("/knowledge/architectures")
async def kb_architectures(user=Depends(get_current_user)):
    return KB_STACKS

@api.get("/knowledge/frameworks")
async def kb_frameworks(user=Depends(get_current_user)):
    return KB_FRAMEWORKS

@api.get("/knowledge/rag-patterns")
async def kb_rag(user=Depends(get_current_user)):
    return KB_RAG

@api.get("/knowledge/cost-benchmarks")
async def kb_costs(user=Depends(get_current_user)):
    return KB_COSTS

@api.get("/knowledge/llm-gallery")
async def kb_llm_gallery(user=Depends(get_current_user)):
    return KB_LLM_GALLERY

@api.get("/knowledge/agent-projects")
async def kb_agent_projects(user=Depends(get_current_user)):
    return KB_AGENT_PROJECTS

# ---------------------------------------------------------------------------
# Recommendation engine — structured JSON from Claude
# ---------------------------------------------------------------------------
PROMPT_COST = """Generate a detailed AI infrastructure cost breakdown for the project below.
Return STRICT JSON with this schema (no markdown, no prose, ONLY valid JSON):
{
  "monthly_total_usd": number,
  "breakdown": [
    {"category": "LLM API", "cost_usd": number, "notes": "string"},
    {"category": "Compute", "cost_usd": number, "notes": "string"},
    {"category": "Storage/DB", "cost_usd": number, "notes": "string"},
    {"category": "Vector DB", "cost_usd": number, "notes": "string"},
    {"category": "Hosting/Infra", "cost_usd": number, "notes": "string"},
    {"category": "Team", "cost_usd": number, "notes": "string"}
  ],
  "forecast_months": [{"month": 1, "cost_usd": number}, {"month": 3, "cost_usd": number}, {"month": 6, "cost_usd": number}, {"month": 12, "cost_usd": number}],
  "scaling_assumptions": "string",
  "optimization_levers": ["string", "string", "string"],
  "alternatives": [
    {"name": "string", "monthly_usd": number, "tradeoff": "string"}
  ]
}"""

PROMPT_ARCH = """Recommend 3 architecture stacks ranked for the project below.
Return STRICT JSON (no markdown, no prose):
{
  "stacks": [
    {
      "rank": 1,
      "name": "string",
      "score": number_0_to_100,
      "best_for": "string",
      "components": {
        "frontend": "string",
        "backend": "string",
        "database": "string",
        "vector_db": "string",
        "llm": "string",
        "orchestration": "string",
        "deployment": "string"
      },
      "monthly_cost_usd": number,
      "pros": ["string","string","string"],
      "cons": ["string","string"],
      "dimensions": {"cost": number_0_10, "speed": number_0_10, "scalability": number_0_10, "accuracy": number_0_10, "dx": number_0_10}
    }
  ]
}"""

PROMPT_ROADMAP = """Generate a phased execution roadmap for the project.
Return STRICT JSON (no markdown, no prose):
{
  "total_weeks": number,
  "total_team_size": number,
  "phases": [
    {
      "name": "string",
      "weeks": number,
      "team_size": number,
      "deliverables": ["string","string","string"],
      "risks": ["string","string"],
      "kpis": ["string","string"]
    }
  ],
  "critical_path": "string",
  "recommended_milestones": ["string","string","string"]
}"""

PROMPT_EXPERIMENTS = """Generate 5 ranked solution options for the project, comparing tradeoffs.
Return STRICT JSON (no markdown, no prose):
{
  "options": [
    {
      "rank": 1,
      "name": "string",
      "summary": "string",
      "scores": {"cost": number_0_10, "latency": number_0_10, "accuracy": number_0_10, "scalability": number_0_10, "time_to_market": number_0_10, "maintenance": number_0_10},
      "overall_score": number_0_10,
      "recommended_when": "string",
      "not_recommended_when": "string"
    }
  ],
  "winner_rationale": "string"
}"""

PROMPT_CLOUD = """Generate a multi-cloud cost & deployment comparison for the project below.
Compare AWS, Azure, and GCP across the same workload assumptions.
Return STRICT JSON (no markdown, no prose):
{
  "monthly_comparison": [
    {"provider": "AWS", "monthly_usd": number, "compute_usd": number, "storage_usd": number, "network_usd": number, "ai_services_usd": number, "other_usd": number},
    {"provider": "Azure", "monthly_usd": number, "compute_usd": number, "storage_usd": number, "network_usd": number, "ai_services_usd": number, "other_usd": number},
    {"provider": "GCP", "monthly_usd": number, "compute_usd": number, "storage_usd": number, "network_usd": number, "ai_services_usd": number, "other_usd": number}
  ],
  "service_mapping": {
    "AWS": {"compute": "string", "ai_llm": "string", "vector_db": "string", "database": "string", "deployment": "string"},
    "Azure": {"compute": "string", "ai_llm": "string", "vector_db": "string", "database": "string", "deployment": "string"},
    "GCP": {"compute": "string", "ai_llm": "string", "vector_db": "string", "database": "string", "deployment": "string"}
  },
  "recommended_provider": "AWS|Azure|GCP",
  "recommendation_rationale": "string",
  "savings_levers": ["string","string","string"],
  "egress_warnings": "string",
  "compliance_notes": {"SOC2": "string", "HIPAA": "string", "GDPR": "string"}
}"""


def parse_json_strict(raw: str) -> Dict[str, Any]:
    """Extract first {...} JSON block from LLM output."""
    s = raw.strip()
    # Strip markdown fences if present
    if s.startswith("```"):
        s = s.split("\n", 1)[1] if "\n" in s else s[3:]
        if s.endswith("```"):
            s = s[:-3]
        if s.startswith("json\n"):
            s = s[5:]
    # Find first { to last }
    start = s.find("{")
    end = s.rfind("}")
    if start >= 0 and end > start:
        s = s[start:end+1]
    return json.loads(s)

async def generate_structured(prompt: str, project: Dict[str, Any], sid: str) -> Dict[str, Any]:
    full = f"{prompt}\n\n{KB_LLM_GALLERY_CONTEXT}\n\n{KB_AGENT_PROJECTS_CONTEXT}\n\nPROJECT:\n{json.dumps(project, default=str, indent=2)}\n\nReturn only the JSON object."
    resp = await call_llm(
        [{"role": "user", "content": full}],
        "You are an enterprise AI architect. Output ONLY valid JSON matching the requested schema. No markdown, no explanation.",
        sid,
        json_mode=True,
    )
    return parse_json_strict(resp)

@api.post("/recommendations/generate")
async def generate_recommendation(body: RecommendationIn, user=Depends(get_current_user)):
    proj = await db.projects.find_one({"id": body.project_id, "user_id": user["id"]}, {"_id": 0})
    if not proj:
        raise HTTPException(404, "Project not found")

    prompt_map = {
        "cost": PROMPT_COST,
        "architecture": PROMPT_ARCH,
        "roadmap": PROMPT_ROADMAP,
        "experimentation": PROMPT_EXPERIMENTS,
        "cloud": PROMPT_CLOUD,
    }
    prompt = prompt_map[body.tab]
    sid = f"rec-{body.project_id}-{body.tab}-{uuid.uuid4()}"

    try:
        data = await generate_structured(prompt, proj, sid)
    except json.JSONDecodeError as e:
        log.error(f"Invalid JSON from LLM: {e}")
        raise HTTPException(502, "AI returned invalid JSON. Please retry.")
    except Exception as e:
        log.exception("Recommendation generation failed")
        raise HTTPException(502, f"AI provider error: {str(e)[:200]}")

    rec = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "project_id": body.project_id,
        "tab": body.tab,
        "data": data,
        "created_at": now_iso(),
    }
    await db.recommendations.insert_one(rec)
    rec.pop("_id", None)
    return rec

@api.get("/recommendations/{project_id}")
async def list_recommendations(project_id: str, user=Depends(get_current_user)):
    proj = await db.projects.find_one({"id": project_id, "user_id": user["id"]})
    if not proj:
        raise HTTPException(404, "Project not found")
    out: Dict[str, Any] = {}
    for tab in ("cost", "architecture", "roadmap", "experimentation", "cloud"):
        rec = await db.recommendations.find_one(
            {"project_id": project_id, "tab": tab},
            {"_id": 0},
            sort=[("created_at", -1)],
        )
        out[tab] = rec
    return out

# ---------------------------------------------------------------------------
# Dashboard stats
# ---------------------------------------------------------------------------
@api.get("/stats/overview")
async def overview(user=Depends(get_current_user)):
    project_count = await db.projects.count_documents({"user_id": user["id"]})
    session_count = await db.chat_sessions.count_documents({"user_id": user["id"]})
    msg_count = await db.chat_messages.count_documents({"session_id": {"$in": [
        s["id"] async for s in db.chat_sessions.find({"user_id": user["id"]}, {"id": 1, "_id": 0})
    ]}}) if session_count else 0
    rec_count = await db.recommendations.count_documents({"user_id": user["id"]})
    return {
        "projects": project_count,
        "chat_sessions": session_count,
        "messages": msg_count,
        "recommendations": rec_count,
        "model": configured_model(),
    }

# ---------------------------------------------------------------------------
# Instant Blueprint — user submits problem statement, gets project + all 5 outputs
# ---------------------------------------------------------------------------
PROMPT_EXTRACT = """Analyze the user's problem statement and extract a structured project brief.
Return STRICT JSON (no markdown, no prose, only valid JSON):
{
  "name": "string (max 80 chars, action-oriented project name)",
  "use_case": "string (1-2 sentence crisp description of what's being built)",
  "budget_monthly_usd": number (estimate if not provided, based on stated scale),
  "expected_monthly_users": number (estimate if not provided),
  "latency_requirement_ms": number (estimate; 100 for real-time, 500 typical, 2000 batch),
  "compliance": ["SOC2"|"HIPAA"|"GDPR"|"PCI"|"None"],
  "team_size": number (estimate),
  "priority": "cost|speed|accuracy|scale (pick the dominant one)",
  "clarifying_questions": ["string","string"]
}"""

@api.post("/blueprint/extract")
async def blueprint_extract(body: BlueprintIn, user=Depends(get_current_user)):
    sid = f"extract-{uuid.uuid4()}"
    payload = {"problem_statement": body.problem_statement, "hints": body.model_dump(exclude={"problem_statement"})}
    try:
        resp = await call_llm(
            [{"role": "user", "content": f"{PROMPT_EXTRACT}\n\nINPUT:\n{json.dumps(payload, indent=2)}"}],
            "You are an expert AI architect. Output ONLY valid JSON. No markdown.",
            sid,
            json_mode=True,
        )
        data = parse_json_strict(resp)
    except Exception as e:
        log.exception("Blueprint extract failed")
        raise HTTPException(502, f"AI extraction error: {str(e)[:200]}")
    for k in ("budget_monthly_usd", "expected_monthly_users", "latency_requirement_ms", "team_size", "priority"):
        v = getattr(body, k, None)
        if v is not None:
            data[k] = v
    if body.compliance is not None:
        data["compliance"] = body.compliance
    return data

@api.post("/blueprint/generate")
async def blueprint_generate(body: BlueprintIn, user=Depends(get_current_user)):
    """Kick off async blueprint job. Returns 202 + job_id immediately. Poll GET /api/blueprint/jobs/{id}."""
    job_id = str(uuid.uuid4())
    job_doc = {
        "id": job_id,
        "user_id": user["id"],
        "status": "running",
        "stage": "extracting",
        "input": body.model_dump(),
        "project_id": None,
        "brief": None,
        "recommendations": {},
        "error": None,
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.blueprint_jobs.insert_one(job_doc)
    asyncio.create_task(_run_blueprint_job(job_id, body, user))
    return {"job_id": job_id, "status": "running"}

async def _run_blueprint_job(job_id: str, body: BlueprintIn, user: Dict[str, Any]):
    """Background worker: extract → create project → generate 5 tabs."""
    async def _set(stage=None, status=None, **fields):
        upd = {"updated_at": now_iso(), **fields}
        if stage is not None: upd["stage"] = stage
        if status is not None: upd["status"] = status
        await db.blueprint_jobs.update_one({"id": job_id}, {"$set": upd})

    try:
        # 1. Extract brief
        await _set(stage="extracting")
        sid_ext = f"bp-extract-{uuid.uuid4()}"
        payload = {"problem_statement": body.problem_statement, "hints": body.model_dump(exclude={"problem_statement"})}
        resp = await call_llm(
            [{"role": "user", "content": f"{PROMPT_EXTRACT}\n\nINPUT:\n{json.dumps(payload, indent=2)}"}],
            "You are an expert AI architect. Output ONLY valid JSON. No markdown.",
            sid_ext,
            json_mode=True,
        )
        brief = parse_json_strict(resp)

        for k in ("budget_monthly_usd", "expected_monthly_users", "latency_requirement_ms"):
            v = getattr(body, k, None)
            if v is not None:
                brief[k] = v
        if body.compliance is not None:
            brief["compliance"] = body.compliance

        # 2. Create project
        pid = str(uuid.uuid4())
        project_doc = {
            "id": pid,
            "user_id": user["id"],
            "name": str(brief.get("name") or "AI Initiative")[:120],
            "use_case": str(brief.get("use_case") or body.problem_statement)[:500],
            "budget_monthly_usd": float(brief.get("budget_monthly_usd") or 10000),
            "expected_monthly_users": int(brief.get("expected_monthly_users") or 100000),
            "latency_requirement_ms": int(brief.get("latency_requirement_ms") or 500),
            "compliance": brief.get("compliance") or [],
            "notes": f"Auto-generated. Priority: {brief.get('priority','balanced')}. Team: {brief.get('team_size','N/A')}.",
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
        await db.projects.insert_one(project_doc)
        project_doc.pop("_id", None)
        await _set(stage="generating", project_id=pid, brief=brief)

        async def _gen(tab, prompt):
            s = f"bp-{pid}-{tab}-{uuid.uuid4()}"
            try:
                data = await generate_structured(prompt, project_doc, s)
                rec = {
                    "id": str(uuid.uuid4()),
                    "user_id": user["id"],
                    "project_id": pid,
                    "tab": tab,
                    "data": data,
                    "created_at": now_iso(),
                }
                await db.recommendations.insert_one(rec)
                rec.pop("_id", None)
                # Update job progress incrementally
                await db.blueprint_jobs.update_one(
                    {"id": job_id},
                    {"$set": {f"recommendations.{tab}": rec, "updated_at": now_iso()}},
                )
                return tab, rec
            except Exception as e:
                log.warning(f"Blueprint job {job_id} tab {tab} failed: {e}")
                return tab, None

        results = await asyncio.gather(
            _gen("cost", PROMPT_COST),
            _gen("architecture", PROMPT_ARCH),
            _gen("roadmap", PROMPT_ROADMAP),
            _gen("experimentation", PROMPT_EXPERIMENTS),
            _gen("cloud", PROMPT_CLOUD),
        )
        recs = {tab: rec for tab, rec in results}

        if not any(recs.values()):
            await db.projects.delete_one({"id": pid})
            await _set(status="failed", stage="failed", error="All recommendation tabs returned errors. Please retry.")
            return

        await _set(status="done", stage="done", recommendations=recs)
    except Exception as e:
        log.exception(f"Blueprint job {job_id} fatal error")
        await _set(status="failed", stage="failed", error=str(e)[:300])

@api.get("/blueprint/jobs/{job_id}")
async def blueprint_job_status(job_id: str, user=Depends(get_current_user)):
    job = await db.blueprint_jobs.find_one({"id": job_id, "user_id": user["id"]}, {"_id": 0})
    if not job:
        raise HTTPException(404, "Job not found")
    return job

# ---------------------------------------------------------------------------
# Markdown export — board-ready brief
# ---------------------------------------------------------------------------
@api.get("/projects/{pid}/export")
async def export_project(pid: str, user=Depends(get_current_user)):
    proj = await db.projects.find_one({"id": pid, "user_id": user["id"]}, {"_id": 0})
    if not proj:
        raise HTTPException(404, "Project not found")
    out: Dict[str, Any] = {}
    for tab in ("cost", "architecture", "roadmap", "experimentation", "cloud"):
        rec = await db.recommendations.find_one({"project_id": pid, "tab": tab}, {"_id": 0}, sort=[("created_at", -1)])
        out[tab] = rec["data"] if rec else None

    if not any(out.values()):
        md = [f"# Enterprise AI Advisor — Brief\n\n",
              f"**Project:** {proj['name']}  \n",
              f"**Use Case:** {proj['use_case']}  \n\n",
              "---\n\n",
              "*No recommendations have been generated yet for this project. ",
              "Use the project page to generate Cost, Cloud, Architecture, Roadmap, or Experimentation outputs first.*\n"]
        return {"markdown": "".join(md), "project": proj}

    md = []
    md.append(f"# Enterprise AI Advisor — Brief\n\n")
    md.append(f"**Project:** {proj['name']}  \n")
    md.append(f"**Use Case:** {proj['use_case']}  \n")
    md.append(f"**Budget:** ${proj.get('budget_monthly_usd', 0):,}/mo · **Users:** {proj.get('expected_monthly_users', 0):,} · **Latency SLO:** {proj.get('latency_requirement_ms', 0)}ms  \n")
    md.append(f"**Compliance:** {', '.join(proj.get('compliance') or []) or 'None specified'}  \n")
    md.append(f"**Generated:** {now_iso()}\n\n---\n")

    if out.get("cost"):
        c = out["cost"]
        md.append(f"\n## 1. Cost Advisor\n\n**Monthly total: ${c.get('monthly_total_usd', 0):,}**\n\n")
        md.append("### Breakdown\n\n| Category | $/mo | Notes |\n|---|---|---|\n")
        for b in c.get("breakdown", []):
            md.append(f"| {b.get('category')} | ${b.get('cost_usd', 0):,} | {b.get('notes', '')} |\n")
        md.append(f"\n**Scaling assumptions:** {c.get('scaling_assumptions', '')}\n\n")
        md.append("**Optimization levers:**\n" + "\n".join(f"- {x}" for x in c.get("optimization_levers", [])) + "\n")

    if out.get("architecture"):
        md.append("\n## 2. Architecture Recommendations\n")
        for s in out["architecture"].get("stacks", []):
            md.append(f"\n### #{s.get('rank')} — {s.get('name')} (score {s.get('score')}/100)\n\n")
            md.append(f"**Best for:** {s.get('best_for')}  ·  **Cost:** ${s.get('monthly_cost_usd', 0):,}/mo\n\n")
            for k, v in (s.get("components") or {}).items():
                md.append(f"- **{k}:** {v}\n")

    if out.get("roadmap"):
        r = out["roadmap"]
        md.append(f"\n## 3. Build Roadmap — {r.get('total_weeks', 0)} weeks · {r.get('total_team_size', 0)} people\n\n")
        md.append(f"**Critical path:** {r.get('critical_path', '')}\n")
        for i, p in enumerate(r.get("phases", []), 1):
            md.append(f"\n### Phase {i}: {p.get('name')} — {p.get('weeks')}w / {p.get('team_size')} people\n\n")
            md.append("Deliverables:\n" + "\n".join(f"- {x}" for x in p.get("deliverables", [])) + "\n")

    if out.get("experimentation"):
        md.append("\n## 4. Experimentation Lab\n")
        for o in out["experimentation"].get("options", []):
            md.append(f"\n**#{o.get('rank')} {o.get('name')}** (score {o.get('overall_score')}/10) — {o.get('summary')}\n")
        md.append(f"\n**Winner rationale:** {out['experimentation'].get('winner_rationale', '')}\n")

    if out.get("cloud"):
        cl = out["cloud"]
        md.append("\n## 5. Cloud Cost Comparison\n\n| Provider | Total $/mo | Compute | Storage | Network | AI |\n|---|---|---|---|---|---|\n")
        for p in cl.get("monthly_comparison", []):
            md.append(f"| {p.get('provider')} | ${p.get('monthly_usd', 0):,} | ${p.get('compute_usd', 0):,} | ${p.get('storage_usd', 0):,} | ${p.get('network_usd', 0):,} | ${p.get('ai_services_usd', 0):,} |\n")
        md.append(f"\n**Recommended:** {cl.get('recommended_provider')} — {cl.get('recommendation_rationale', '')}\n")

    md.append("\n---\n*Generated by Enterprise AI Advisor · Powered by Claude Sonnet 4.5*\n")
    return {"markdown": "".join(md), "project": proj}

# Register router
app.include_router(api)

@app.on_event("shutdown")
async def shutdown():
    if client:
        client.close()
