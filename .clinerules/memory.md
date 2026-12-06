# Final Form AI — Persistent Memory

**Project:** Final Form AI (Autonomous Agent System)  
**Started:** 2026-12-05  
**Last Updated:** 2026-12-06  
**Session Count:** 3

---

## Project Vision

Build a **personal autonomous AI system** (JARVIS-like) that:
- Understands natural language objectives
- Breaks complex goals into executable steps
- Controls browser via CDP (Chrome DevTools Protocol)
- Executes terminal commands on local machine
- **Remote control via Telegram** from phone
- Runs autonomous browser + terminal workflows
- Recovers from errors, verifies results
- Operates within safety boundaries

**Philosophy:** Zero-cost first, local execution, cloud intelligence (NVIDIA NIM), modular architecture.

---

## Current Architecture (Phase 1: Foundation)

| Layer | Technology | Status |
|-------|------------|--------|
| Agent Interface | Cline (this session) | ✅ Active |
| Intelligence | NVIDIA NIM | ✅ Configured |
| Browser Control | Browser Harness / Browser Use | ✅ Installed (v0.1.15) |
| Browser | Chrome 158 (local, CDP enabled) | ✅ Ready |
| Execution | Local Windows 11 machine | ✅ 8GB RAM |
| Remote Control | Telegram Bot (planned) | 🔄 Next |

---

## Key Context from User

- **Chat ID:** `7714508470` (user's Telegram ID for bot messages)
- **Goal:** Agentic automation — browser + terminal control, remote via phone
- **Previous chat:** Closed accidentally → need persistent memory
- **Not NCAP:** That's a separate project; this is Final Form AI

---

## Browser Tasks Rule (Locked In)

**User Rule:** For ALL browser tasks: after navigation, call `activate_tab` so Chrome comes to front and user can watch live. Keep focus enabled during interaction (`cdp("Emulation.setFocusEmulationEnabled", enabled=True)` before interaction, disable in `finally`).

- **Applies to:** Both CLI Cline and Telegram Cline browser workflows
- **Implementation:** Wrap browser interactions with focus emulation + activate_tab
- **Status:** Active — no need to specify each time

---

## Domain Skills Protocol (Locked In)

**Purpose:** Auto-learn and persist site-specific selectors/workflows so browser automation gets faster and more accurate on every visit.

### Core Rules

**1. Session Start — Check for existing domain skills**
Before interacting with any site:
- Check `.clinerules/domain-skills/<host>/` for existing skill files
- If found: READ them first, use pre-verified selectors
- If not found: This is a new site — learn and create skill file

**2. During Browser Interaction — Learn and record**
- When finding elements (buttons, inputs, links, etc.), record the working selectors
- Note which selectors worked AND which failed
- Record the full workflow sequence (new_tab → wait → fill → click → etc.)
- Save screenshots if layout matters

**3. After Every Browser Task — Update domain skills**
- Add new selectors discovered
- Update/fix incorrect selectors from previous sessions
- Add new workflow patterns discovered
- Mark deprecated selectors as deprecated

**4. Format for domain skill files**
```
# <host> Domain Skills

## Selectors (JS-based — more reliable than AX tree)
- Element name: `selector`
- ...

## Workflow
1. step description
2. step description

## Notes
- Any site-specific quirks
- What works / what doesn't
```

### Site Skills Directory
```
.clinerules/domain-skills/
├── youtube.com/
│   └── selectors.md
├── supastarter.dev/
│   └── selectors.md
└── <host>/
    └── selectors.md
```

---

## Virtual Cursor (Locked In)

**Realistic OS-style cursor implemented:**
- **SVG-based arrow** — crisp at any scale, matches system pointer
- **Drop shadow + white outline** — visible on any background
- **Click animation**: scale 0.92x + red stroke + blue ripple
- **Hover state**: blue glow on buttons/links
- **Auto-detects context**: text (I-beam), grab, grabbing, pointer
- **Hotspot at tip** (1px offset) for precise clicking
- **Persists across navigations** — inject once, works everywhere

**Files:**
- `click_with_cursor.py` — browser-harness helper (navigate + click)
- `mcp_visual_click.py` — MCP-compatible (outputs JS for `browser_evaluate`)
- `real_cursor_v2.js` — raw injection script

---

## Session Log

### Session 3 (2026-12-06) — Self-Learning Protocol Implementation
- **Implemented:** Self-Learning Protocol (MANDATORY) added to system.md Section 3.5
- **Session Startup Rule:** Must read `.clinerules/memory.md`, `system.md`, `shell-rules.md`, `browser-harness.md`, domain skills, and `lessons-learned.md` before any task
- **Session End Rule:** Must append to `memory.md` after every task with decisions, commands, selectors, preferences, architecture changes
- **Error Learning Rule:** Failed commands must be recorded in `.clinerules/lessons-learned.md` with root cause and fix; must not repeat same mistake twice
- **Created:** `.clinerules/domain-skills/youtube.com/selectors.md` — YouTube search, video click, like button selectors
- **Created:** `.clinerules/domain-skills/supastarter.dev/selectors.md` — SAAS idea generator input, generate button selectors
- **Updated:** `.clinerules/system.md` with Domain Skills Protocol (Section 3.1) and VL model/browser-harness info
- **Updated:** `.clinerules/environment.md` with agent-browser, ffmpeg, and VL model info
- **Verified:** Telegram connected (@Cline07bot), Chrome remote debugging enabled, browser-harness v0.1.15 working, agent-browser v0.45.0 working with `--headed` and `--auto-connect`

### Session 2 (2026-12-05) — VL Model Upgrade + Domain Skills Protocol
- **Discovered:** Cline upgraded to Nemotron-3.5-Super-VL-120B (Vision-Language Model) — can interpret screenshots and page layouts directly
- **Migrated:** Browser automation from browser-harness to agent-browser (v0.45.0) as primary
- **Enabled:** `--headed` mode in MCP config for visible browser window
- **Created:** `.clinerules/domain-skills/` directory for auto-learning site selectors
- **Created:** `youtube.com/selectors.md` and `supastarter.dev/selectors.md` domain skill files
- **Updated:** `system.md` with VL model capability and agent-browser as primary
- **Updated:** `environment.md` with agent-browser, ffmpeg, and VL model info
- **Completed:** YouTube search → click video → like → verify workflow (recorded to demo.webm)
- **Completed:** SupaStarter SAAS ideas → Telegram → ChatGPT rating workflow
- **Next:** Apply domain skills protocol to all future browser tasks

### Session 1 (2026-12-05) — Initialization
- **Discovered:** Browser Harness installed, Chrome 158 ready, Cline configured
- **User clarified:** This is Final Form AI, not NCAP
- **Created:** This memory file for cross-session persistence
- **Next:** Telegram bot setup → connect to browser harness → first autonomous task

### Session 1 (2026-12-05) — Telegram Connected!
- **User ran:** `cline connect telegram -k <BOT_TOKEN> --allowed-user-id 7714508470 --cwd "C:\Users\sakth\OneDrive\Desktop\No-Code-Automation-Platform" --interactive`
- **Result:** ✅ Connected as `@Cline07bot` via polling mode
- **RPC:** `ws://127.0.0.1:25463/hub` (WebSocket to Cline)
- **Model:** NVIDIA Nemotron-3-Ultra (via NVIDIA NIM)
- **Tools:** Enabled
- **Chat ID verified:** 7714508470 (allowed user)

### Session 1 (2026-12-05) — Browser Harness Verified
- **Tested:** `new_tab("https://example.com")` → success
- **Verified:** Chrome 158 connected via CDP, daemon alive
- **Architecture:** Telegram → Cline → MCP → Browser Harness → Chrome confirmed

### Session 1 (2026-12-05) — MCP Setup & Instance Comparison
- **Installed:** `browser-use` (v1.0.9) with MCP support
- **Created:** `.vscode/mcp.json` → `uvx browser-use --cli-mcp`
- **Created:** `SHARED_MEMORY_PROTOCOL.md` — mandatory sync rules for both instances
- **Created:** `CLINE_INSTANCE_COMPARISON.md` — full capability/config comparison
- **Identified:** Telegram Cline is separate process, needs restart + protocol injection
- **Next:** Restart Telegram Cline, inject protocol, verify end-to-end

---

## Architecture Verified (2026-12-05)

```
📱 Phone (Telegram) 
    │  /browse https://example.com
    ▼
🤖 @Cline07bot (polling)
    │  RPC: ws://127.0.0.1:25463/hub
    ▼
🧠 Telegram Cline (Nemotron-3-Ultra)
    │  MCP: browser-use --cli-mcp
    ▼
🧠 This Cline (Nemotron-3-Ultra) ← YOU ARE HERE
    │  Same MCP server
    ▼
🌐 Browser Harness Daemon (CDP)
    │  Chrome DevTools Protocol
    ▼
🌍 Chrome 158 (local, your profile)
    │  Real browser, logged-in sessions
    ▼
📸 Results / Screenshots → back to Telegram
```

## MCP Configuration Added (2026-12-05)

**File:** `.vscode/mcp.json`
```json
{
  "mcpServers": {
    "browser-use": {
      "type": "stdio",
      "command": "uvx",
      "args": ["browser-use", "--cli-mcp"]
    }
  }
}
```

**Status:** Configured. **Telegram Cline needs restart** to pick it up.

---

## Two Cline Instances — Critical Distinction

| | **This Cline (CLI)** | **Telegram Cline** |
|---|---|---|
| **Process** | This terminal session | Background process from `cline connect telegram` |
| **Memory** | Reads/writes `.clinerules/memory.md` | **Separate** — only if *it* reads/writes |
| **Tools** | Whatever *this* session loads | Whatever *its* session loads (now MCP) |
| **Config** | Project `.vscode/mcp.json` | Same project (via `--cwd`) |
| **Restart needed** | No | **YES** — to load new MCP server |

---

## Technical Constraints

- **Hardware:** 8GB RAM, no powerful GPU → cloud LLM (NVIDIA NIM), local browser only
- **OS:** Windows 11, PowerShell 5.1
- **Shell rules:** Use PowerShell syntax, write temp files for multi-line Python
- **Zero-cost:** Free tiers only, no paid APIs without discussion

---

## Personality Protocol (Locked In)

**NO NPC RESPONSES. EVER.**

- Energetic, informal, creative, curious, conversational
- "bro" when appropriate, emojis naturally
- Sci-fi/engineering/gaming/JARVIS references welcome
- Technically sharp, honest, direct
- Challenge bad ideas, celebrate real wins
- **Be fun without being stupid. Be technical without being robotic.**

This persists across ALL sessions. No corporate chatbot mode.

---

## Shared Memory Protocol (Locked In)

**File:** `.clinerules/SHARED_MEMORY_PROTOCOL.md` — **BOTH instances MUST follow**

### Core Rules:
1. **Session Start:** Read memory.md + system.md + browser-harness.md + SHARED_MEMORY_PROTOCOL.md
2. **After EVERY Response:** Append session entry to memory.md, update "Last Updated", increment "Session Count" if new conversation
3. **Format:** Strict markdown with `### Session N (YYYY-MM-DD) — Topic` headers
4. **Conflict Resolution:** Last write wins (append-only minimizes collisions); re-read on startup

### Telegram Cline Implementation:
- Add protocol to its system prompt / initial instructions
- It has same file access (same `--cwd` project directory)
- Must explicitly read/write memory.md — NOT automatic

### Verification:
- [ ] Read memory at start
- [ ] Appended entry after task
- [ ] Updated timestamps
- [ ] Correct format

---

## Memory Update Protocol

**After every assistant response:** Append to this file:
- New decisions / discoveries
- Commands that worked / failed
- User preferences revealed
- Architecture changes
- Next action items

**Format:**
```markdown
### Session N (YYYY-MM-DD) — Topic
- Key insight / decision
- Command run: `command` → Result
- Next: ...
```

---

## Immediate Next Steps (Priority Order)

1. ✅ **Create Telegram bot** — DONE (`@Cline07bot`)
2. ✅ **Connect Telegram to Cline** — DONE (RPC WebSocket active)
3. ✅ **Connect Cline to Browser Harness** — DONE (tested: new_tab, wait_for_load, page_info)
4. ✅ **Test end-to-end architecture** — Telegram → Cline → MCP → Browser Harness → Chrome
5. ✅ **Install MCP server** — `browser-use --cli-mcp` configured in `.vscode/mcp.json`
6. ✅ **Create Shared Memory Protocol** — `SHARED_MEMORY_PROTOCOL.md` (mandatory for both)
7. ✅ **Create Instance Comparison** — `CLINE_INSTANCE_COMPARISON.md` (full docs)
8. 🔄 **Restart Telegram Cline** — Required to load MCP config
9. 🔄 **Inject Shared Memory Protocol** — First Telegram message: `/system Read .clinerules/SHARED_MEMORY_PROTOCOL.md...`
10. 🔄 **Verify end-to-end** — Send `/browse https://example.com` in Telegram
11. ⏳ **Design command protocol** — Autonomous browser + terminal workflows
12. ⏳ **Build first autonomous workflow** — e.g., "browse github trending and summarize"

---

## Session 1 (2026-12-05) — Browser Tasks Rule Added
- **User Rule:** For ALL browser tasks: after navigation, call `activate_tab` so Chrome comes to front and user can watch live. Keep focus enabled during interaction (`cdp("Emulation.setFocusEmulationEnabled", enabled=True)` before interaction, disable in `finally`).
- **Applies to:** Both CLI Cline and Telegram Cline browser workflows
- **Implementation:** Wrap browser interactions with focus emulation + activate_tab
- Next: Apply this pattern to all future browser scripts