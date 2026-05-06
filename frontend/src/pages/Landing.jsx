import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Cpu, LineChart, Layers, Compass, FlaskConical, Database, Shield, Zap } from 'lucide-react';

const NAV = [
  { label: 'Product', href: '#features' },
  { label: 'Architecture', href: '#architecture' },
  { label: 'Pricing', href: '#pricing' },
];

const FEATURES = [
  { icon: LineChart, kicker: '01 / Cost', title: 'Cost Advisor', body: 'Unit-economics-aware cost modeling across LLMs, compute, storage, and team. 12-month forecasts with scaling assumptions baked in.' },
  { icon: Layers, kicker: '02 / Architecture', title: 'Architecture Recommendations', body: 'Three ranked reference stacks per project — scored on cost, speed, scalability, accuracy, and DX. No handwaving.' },
  { icon: Compass, kicker: '03 / Roadmap', title: 'Build Roadmap', body: 'Phased execution plans with team sizing, deliverables, risks and KPIs. From discovery to production in defensible weeks.' },
  { icon: FlaskConical, kicker: '04 / Experiments', title: 'Experimentation Lab', body: 'Ranked solution options across six dimensions. Surface the right tradeoff before you write a single line of code.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-paper text-ink-900 font-body">
      {/* Top bar */}
      <header className="border-b border-line bg-white">
        <div className="max-w-7xl mx-auto flex items-center justify-between px-6 md:px-12 h-16">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 bg-klein" aria-hidden />
            <span className="font-heading font-black text-lg tracking-tightest">ENTERPRISE AI ADVISOR</span>
          </div>
          <nav className="hidden md:flex items-center gap-8">
            {NAV.map((n) => (
              <a key={n.label} href={n.href} className="text-sm font-medium text-ink-700 hover:text-klein transition-colors">{n.label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <Link to="/login" data-testid="nav-login" className="text-sm font-semibold hover:text-klein transition-colors">Login</Link>
            <Link to="/register" data-testid="nav-register" className="btn-primary">Start free</Link>
          </div>
        </div>
      </header>

      {/* HERO — Tetris grid */}
      <section className="border-b border-line">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-0">
          <div className="md:col-span-8 p-8 md:p-16 border-r border-line">
            <div className="label mb-6">— Claude Sonnet 4.5 · Enterprise grade</div>
            <h1 className="font-heading font-black text-5xl md:text-7xl lg:text-8xl leading-none tracking-tightest">
              The<br />architecture<br /><span className="text-klein">decision</span>,<br />defensible.
            </h1>
            <p className="mt-8 max-w-2xl text-lg text-ink-500 leading-relaxed">
              A boardroom-grade AI advisor for CTOs and engineering leaders. Cost models, architecture rankings,
              build roadmaps, and experiment matrices — generated from current benchmarks, not vibes.
            </p>
            <div className="mt-10 flex flex-wrap gap-4">
              <Link to="/register" data-testid="hero-cta-start" className="btn-primary inline-flex items-center gap-2">
                Get started <ArrowUpRight size={16} />
              </Link>
              <Link to="/login" data-testid="hero-cta-demo" className="btn-ghost inline-flex items-center gap-2">
                Try the demo login
              </Link>
            </div>
            <div className="mt-8 text-xs text-ink-400 font-mono">
              demo@enterprise-ai.dev &nbsp;·&nbsp; demo1234
            </div>
          </div>

          <div className="md:col-span-4 grid grid-rows-3">
            <div className="p-8 border-b border-line">
              <div className="label text-klein">Index</div>
              <div className="font-heading font-black text-5xl mt-2 tabular-nums">50+</div>
              <div className="text-sm text-ink-500 mt-1">frontier LLM models tracked with live specs</div>
            </div>
            <div className="p-8 border-b border-line">
              <div className="label text-klein">Dimensions</div>
              <div className="font-heading font-black text-5xl mt-2">6</div>
              <div className="text-sm text-ink-500 mt-1">scoring axes per recommendation</div>
            </div>
            <div className="p-8">
              <div className="label text-klein">Avg Savings</div>
              <div className="font-heading font-black text-5xl mt-2">37%</div>
              <div className="text-sm text-ink-500 mt-1">cost reduction on pilot infrastructures</div>
            </div>
          </div>
        </div>
      </section>

      {/* Marquee stat strip */}
      <section className="border-b border-line bg-ink-900 text-white">
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4">
          {[
            { k: '< 3s', v: 'avg recommendation time' },
            { k: 'Claude 4.5', v: 'frontier reasoning model' },
            { k: 'JWT + MongoDB', v: 'secure, multi-project' },
            { k: 'SOC-ready', v: 'enterprise posture' },
          ].map((x, i) => (
            <div key={i} className={`p-8 ${i < 3 ? 'md:border-r border-ink-700' : ''} ${i < 2 ? 'border-b md:border-b-0 border-ink-700' : ''}`}>
              <div className="font-heading font-black text-3xl md:text-4xl tracking-tightest">{x.k}</div>
              <div className="text-xs uppercase tracking-widest text-ink-300 mt-2">{x.v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features — asymmetric grid */}
      <section id="features" className="max-w-7xl mx-auto px-6 md:px-12 py-24">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 mb-16">
          <div className="md:col-span-4">
            <div className="label">— Capabilities</div>
          </div>
          <div className="md:col-span-8">
            <h2 className="font-heading font-black text-4xl md:text-5xl tracking-tightest leading-none">
              Four engines.<br />One opinionated output.
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border-l border-t border-line">
          {FEATURES.map((f) => (
            <div key={f.title} className="border-r border-b border-line p-8 md:p-12 bg-white hover:bg-paper transition-colors">
              <div className="flex items-start gap-5">
                <div className="w-11 h-11 bg-klein text-white flex items-center justify-center">
                  <f.icon size={22} strokeWidth={2} />
                </div>
                <div>
                  <div className="label text-klein">{f.kicker}</div>
                  <h3 className="font-heading font-bold text-2xl mt-2 tracking-tight">{f.title}</h3>
                  <p className="mt-3 text-ink-500 leading-relaxed">{f.body}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Architecture strip */}
      <section id="architecture" className="border-t border-line bg-white">
        <div className="max-w-7xl mx-auto px-6 md:px-12 py-24 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="label">— Under the hood</div>
            <h2 className="font-heading font-black text-4xl md:text-5xl tracking-tightest mt-4 leading-none">
              Built like<br />enterprise<br />infrastructure.
            </h2>
            <p className="mt-6 text-ink-500 leading-relaxed">
              FastAPI + MongoDB backbone with JWT auth and indexed collections. Claude Sonnet 4.5 reasoning layer.
              Strict JSON schemas for structured outputs. No hallucinated benchmarks — grounded on a curated
              knowledgebase of 52+ frontier models and reference stacks.
            </p>
          </div>
          <div className="md:col-span-7 grid grid-cols-2 gap-0 border-l border-t border-line">
            {[
              { icon: Cpu, t: 'Claude Sonnet 4.5', d: 'Frontier reasoning for recommendations & chat' },
              { icon: Database, t: 'MongoDB', d: 'Multi-tenant persistence, indexed for concurrency' },
              { icon: Shield, t: 'JWT + bcrypt', d: 'Per-user isolation, opaque tokens, hashed creds' },
              { icon: Zap, t: 'Structured JSON', d: 'Deterministic advisor outputs, no prose drift' },
            ].map((x, i) => (
              <div key={i} className="border-r border-b border-line p-6">
                <x.icon size={20} className="text-klein" />
                <div className="font-heading font-bold text-lg mt-4">{x.t}</div>
                <div className="text-sm text-ink-500 mt-1">{x.d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section id="pricing" className="border-t border-line bg-ink-900 text-white">
        <div className="max-w-7xl mx-auto px-6 md:px-12 py-24 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-8">
            <h2 className="font-heading font-black text-4xl md:text-6xl tracking-tightest leading-none">
              Stop guessing.<br />Start shipping<br />defensible decisions.
            </h2>
          </div>
          <div className="md:col-span-4 flex md:justify-end">
            <Link to="/register" data-testid="footer-cta-start" className="btn-primary inline-flex items-center gap-2 text-base">
              Claim your workspace <ArrowUpRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-white">
        <div className="max-w-7xl mx-auto px-6 md:px-12 py-10 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-ink-400">
          <div className="flex items-center gap-3">
            <div className="w-4 h-4 bg-klein" />
            <span className="font-mono uppercase tracking-widest">Enterprise AI Advisor · v1.0</span>
          </div>
          <div className="font-mono">Built for CTOs and engineering leaders</div>
        </div>
      </footer>
    </div>
  );
}
