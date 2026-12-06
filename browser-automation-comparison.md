# Final Form AI: Browser Automation Comparison

**Project:** Final Form AI  
**Report Type:** Competitor Analysis  
**Date:** 2026-12-05  
**Sources:** Official websites and documentation (n8n.io, zapier.com, make.com)

---

## Executive Summary

This report compares three major automation platforms — **n8n**, **Zapier**, and **Make.com** — against the goals of Final Form AI, a local-first, zero-cost autonomous AI automation system. All three are established workflow automation platforms, but none are designed for local-first, vision-language-model-driven, direct browser control via CDP.

---

## 1. Product Comparison Table

| Property | n8n | Zapier | Make.com |
|----------|-----|--------|----------|
| **Company** | n8n GmbH | Zapier Inc. | Celonis, Inc. (Make) |
| **Model Type** | Fair-code (source-available) | Proprietary SaaS | Proprietary SaaS |
| **Primary Interface** | Visual workflow builder | Visual "Zap" builder | Visual scenario builder |
| **Execution Location** | Self-hosted or n8n Cloud | Zapier cloud only | Make cloud only |
| **Self-Hosting** | Yes (Docker, npm, cloud providers) | No | No |
| **Free Tier** | Community Edition (self-hosted, free) | 100 tasks/month | 1,000 credits/month |
| **Pricing Model** | Per workflow execution | Per task (action execution) | Per credit (module action) |
| **Starter Paid Plan** | €20/mo (2.5K executions) | $19.99/mo (750 tasks) | $9/mo (Core, unlimited scenarios) |
| **Integrations** | 500+ native + any API via HTTP | 10,000+ apps | 3,500+ apps + custom API |
| **Custom Code** | JavaScript/Python code nodes | Zapier SDK, code steps | JavaScript/Python custom code |
| **AI/Native LLM** | AI Agent nodes, MCP support | Zapier MCP, AI actions | Maia AI, Make Skills for AI |
| **Error Handling** | Error workflows, retry, breakpoints | Auto-replay, error paths | Error handlers, exponential backoff, throw |
| **Visual Browser Control** | No (API-based) | No (API-based) | No (API-based) |
| **Local Execution** | Yes (self-hosted) | No | No |
| **Zero-Cost Viable** | Yes (Community Edition self-hosted) | No (cloud only) | No (cloud only) |

---

## 2. Architecture Observations

### n8n

n8n positions itself as "the platform for agents and workflows you can follow." Its architecture emphasizes:

- **Self-hosting first**: Can be deployed via Docker Compose, npm, one-line install script, or cloud providers (AWS, Azure, GCP, DigitalOcean, Hetzner, Heroku, OpenShift). Cloud option (n8n Cloud) also available.
- **Modular node system**: Workflows are built from nodes (triggers, actions, AI agents, code, HTTP requests). Each node is a discrete step.
- **Execution model**: Trigger-based workflow execution. Workflows run from start to finish; pricing is per workflow execution (not per step), which encourages building complex multi-step workflows without per-step penalties.
- **Agentic features**: Built-in AI Agent node, MCP client/server support, human-in-the-loop approvals, structured inputs/outputs for AI actions.
- **Cloud vs self-hosted**: The same core runs in both. Cloud is managed by n8n; self-hosted requires Docker or similar. Community Edition is free and self-hosted.

### Zapier

Zapier positions itself as "the platform for agents and workflows you can follow" with emphasis on "your agent builds it, Zapier keeps it running."

- **Cloud-only**: No self-hosting option. All execution runs on Zapier's infrastructure.
- **Trigger-action model**: Zaps start on an app event, schedule, or webhook. Each action execution counts as one "task."
- **Agent integration**: Zapier MCP allows AI agents (Claude, ChatGPT, etc.) to build and deploy Zaps. The agent describes the outcome; Zapier executes it on a schedule or event.
- **Pricing model**: Per task. Every action execution consumes one task. Free tier is 100 tasks/month.
- **Approvals & governance**: "Govern in one place" — control what AI can touch. Team/Enterprise plans add shared workspaces, SSO, custom data retention.

### Make.com

Make positions itself as "AI workflow automation software" with a visual builder.

- **Cloud-only**: No self-hosting option. All execution runs on Make's infrastructure.
- **Scenario-based model**: Workflows are called "scenarios." Each module action counts as one credit.
- **Visual builder**: Drag-and-drop interface with routers, filters, custom code (JavaScript/Python).
- **MakeOS**: Positioned as "the new era of agentic automation" with Make Grid (observability), Make MCP server, and AI agents.
- **Pricing model**: Per credit. Each module action = 1 credit. Free tier includes 1,000 credits/month with 15-minute minimum interval between runs.
- **Observability**: Make Grid provides live monitoring across the stack including third-party resources.

---

## 3. Feature Comparison

| Feature | n8n | Zapier | Make.com |
|---------|-----|--------|----------|
| Visual workflow builder | Yes | Yes (Canvas) | Yes |
| Self-hosted option | Yes (Docker, npm, cloud) | No | No |
| Cloud-hosted option | Yes (n8n Cloud) | Yes (only option) | Yes (only option) |
| Native app integrations | 500+ | 10,000+ | 3,500+ |
| Custom API/HTTP actions | Yes | Yes (Zapier SDK) | Yes (300+ REST API endpoints, custom apps) |
| Custom code (JS/Python) | Yes | Yes (Zapier SDK) | Yes |
| AI agent nodes | Yes | Yes (Zapier MCP, AI actions) | Yes (Make AI Agent, Maia) |
| MCP support | Yes (client, trigger, server) | Yes (Zapier MCP) | Yes (Make MCP server) |
| Human-in-the-loop approval | Yes | Yes | Yes |
| Error handling | Error workflows, retry | Auto-replay, error paths | Error handlers, exponential backoff |
| Retry mechanisms | Built-in retry | Auto-replay failed steps | Exponential backoff |
| Workflow history/logs | 1–365 days (plan-dependent) | Execution logs | Full-text execution log search (Pro+) |
| Multi-user collaboration | 1–200+ seats (plan-dependent) | 1–unlimited (plan-dependent) | Team plan available |
| Scheduling | Cron-like triggers | Schedule trigger | Scheduled scenarios (minute-level on Pro+) |
| Webhook triggers | Yes | Yes | Yes |
| API access | Yes (CLI, HTTP API) | Yes (Zapier SDK, Public API) | Yes (300+ REST API endpoints) |

---

## 4. Pricing Comparison

| Plan Tier | n8n | Zapier | Make.com |
|-----------|-----|--------|----------|
| **Free** | Community Edition (self-hosted, unlimited workflows) | 100 tasks/month | 1,000 credits/month |
| **Starter/Core** | €20/mo (2.5K executions) | $19.99/mo (750 tasks) | $9/mo (unlimited scenarios, ~10K credits) |
| **Mid-tier** | €50/mo (10K executions) | ~$49–$69/mo (2K–10K tasks) | $16/mo (~10K credits, priority execution) |
| **High-tier** | €667/mo (40K executions) | ~$149+/mo (50K+ tasks) | $29/mo (Teams, collaboration) |
| **Enterprise** | Custom (contact sales) | Custom (contact sales) | Custom (contact sales) |
| **Billing model** | Per workflow execution | Per task (action) | Per credit (module action) |
| **Self-hosted paid** | Business/Enterprise via license key | Not available | Not available |

**Key pricing insight**: n8n's "per workflow execution" model is significantly more generous than Zapier's "per task" model for complex multi-step workflows. A 10-step workflow costs 1 execution on n8n but 10 tasks on Zapier. Make's credit model is similar to Zapier's per-action model.

---

## 5. Architecture Observations for Final Form AI

### What Each Platform Solves

| Platform | Primary Problem Solved |
|----------|----------------------|
| **n8n** | Connecting apps and services via visual workflows, with self-hosting option for data sovereignty |
| **Zapier** | Dead-simple app-to-app automation for non-technical users, massive app ecosystem |
| **Make.com** | Visual, credit-based automation with strong observability and team collaboration |

### Limitations of Each

| Platform | Key Limitations for Final Form AI |
|----------|----------------------------------|
| **n8n** | Still primarily API-based; no native browser control/CDP; self-hosting requires Docker/Linux knowledge; pricing scales with execution count |
| **Zapier** | Cloud-only (no local execution), per-task pricing gets expensive quickly, no visual browser control, vendor lock-in |
| **Make.com** | Cloud-only (no local execution), per-credit pricing, no native browser control/CDP, vendor lock-in |

### Features Worth Learning From

| Feature | Why Valuable |
|---------|-------------|
| Visual workflow builder (all three) | Intuitive drag-and-drop for non-technical users. Final Form AI could offer a similar visual planner alongside direct script control. |
| Error handling and retries (all three) | Automatic retry with backoff, error paths, and human-in-the-loop approval are essential for reliable automation. |
| Execution history and replay (n8n, Zapier) | Being able to re-run a failed workflow from a specific step is valuable for debugging. |
| MCP integration (all three) | Model Context Protocol support allows AI agents to discover and use tools dynamically. |
| Approval gates (n8n, Make) | Human-in-the-loop checkpoints for sensitive actions. |

### Features Unnecessary for Final Form AI

| Feature | Why Avoid |
|---------|-----------|
| Per-task/per-credit pricing model | Conflicts with zero-cost philosophy; penalizes complex workflows |
| Enterprise SSO/SAML/LDAP | Enterprise bloat not needed for local-first personal system |
| Multi-user team workspaces | Final Form AI is personal/individual by design |
| Cloud-only execution | Violates local-first principle |
| 10,000+ app marketplace | Browser automation via CDP makes most app integrations unnecessary |
| Technical Account Managers, dedicated support | Enterprise sales overhead not needed |

---

## 6. Opportunities for Final Form AI

Based on this analysis, five clear opportunities exist:

### Opportunity 1: Local-First Execution (Zero-Cost Alternative)
All three competitors are cloud-first or cloud-only. Final Form AI can differentiate by running entirely on the user's local machine via agent-browser + CDP, eliminating cloud API costs and data privacy concerns. This is the core zero-cost differentiator.

### Opportunity 2: Direct Browser Control via CDP
None of the three competitors interact with a real Chrome browser via CDP. They all rely on API integrations. Final Form AI's ability to control a real browser window — including JS-rendered pages, bot-protected sites, and logged-in sessions — is a unique capability none of them offer.

### Opportunity 3: Vision-Language Model Integration
None of the competitors natively integrate a Vision-Language Model (Nemotron-3.5-Super-VL-120B) for direct page interpretation. Final Form AI can interpret screenshots, page layouts, and visual elements directly, making it more reliable on dynamic, bot-protected, or ARIA-poor pages.

### Opportunity 4: Zero-Cost Self-Hosting
n8n's Community Edition is the closest competitor in this regard, but still requires Docker/Linux knowledge and doesn't include browser automation. Final Form AI can offer a truly zero-cost, single-command setup on Windows/macOS/Linux with no infrastructure management.

### Opportunity 5: Modular, Domain-Skill Architecture
While competitors have marketplace integrations, Final Form AI's domain-skills protocol (`.clinerules/domain-skills/<host>/`) allows persistent, site-specific selector learning that improves over time — something none of the competitors offer natively.

---

## 7. Features to Avoid Implementing

| Feature | Reason to Avoid |
|---------|---------------|
| Per-task/per-credit pricing model | Conflicts with zero-cost philosophy; penalizes complex workflows |
| Enterprise SSO/SAML/LDAP | Enterprise bloat not needed for local-first personal system |
| Multi-user team workspaces | Final Form AI is personal/individual by design |
| Cloud-only execution | Violates the local-first, zero-cost philosophy |
| 10,000+ app marketplace | Browser automation via CDP makes most app integrations unnecessary; maintaining 10,000 integrations is engineering overhead with little benefit |

---

## 8. Conclusion

The existing automation platforms (n8n, Zapier, Make) are all **cloud-first, API-integration-based** systems. None offer:

1. **Local-first execution** on the user's own machine
2. **Direct Chrome browser control** via CDP
3. **Vision-Language Model** integration for direct page interpretation
4. **Zero-cost self-hosting** without infrastructure complexity

Final Form AI's combination of **agent-browser + NVIDIA NIM VL model + local-first execution + domain skills protocol** addresses gaps that none of the three competitors cover. The path forward is to lean into these differentiators rather than trying to compete on app integration count or enterprise features.

---

**Report generated:** 2026-12-05  
**Sources:** n8n.io, zapier.com, make.com (official websites and documentation)  
**Status:** Draft for review