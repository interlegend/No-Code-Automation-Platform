# Cline Instance Comparison — Final Form AI

**Generated:** 2026-12-05  
**Purpose:** Document differences, capabilities, and configuration for both Cline instances.

---

## Instance Overview

| Property | **CLI Cline (This Session)** | **Telegram Cline** |
|----------|------------------------------|---------------------|
| **Process** | Interactive terminal session | Background daemon (WebSocket) |
| **Launch Command** | `cline` (in IDE/terminal) | `cline connect telegram -k <TOKEN> --allowed-user-id 7714508470 --cwd "..." --interactive` |
| **RPC Endpoint** | N/A (direct) | `ws://127.0.0.1:25463/hub` |
| **Trigger** | User types in terminal | Telegram message → @Cline07bot |
| **Model** | NVIDIA Nemotron-3-Ultra (via NIM) | Same |
| **Working Directory** | `C:\Users\sakth\OneDrive\Desktop\No-Code-Automation-Platform` | Same (via `--cwd`) |

---

## Tool Access Comparison

| Tool | CLI Cline | Telegram Cline | Notes |
|------|-----------|----------------|-------|
| **File Read/Write** | ✅ Native | ✅ Native | Same filesystem access |
| **Shell Commands** | ✅ `run_commands` | ✅ `run_commands` | PowerShell on Windows |
| **Browser Harness** | ✅ Direct CLI | ✅ **Via MCP** | MCP: `browser-use --cli-mcp` |
| **MCP Servers** | ✅ `.vscode/mcp.json` | ✅ Same config | Auto-loaded on restart |
| **Git** | ✅ Native | ✅ Native | |
| **Web Fetch** | ✅ Native | ✅ Native | |

### Browser Tools (via MCP `browser-use --cli-mcp`)

| Tool | Description | Available To Both |
|------|-------------|-------------------|
| `browser_navigate` | Navigate to URL | ✅ |
| `browser_click` | Click element | ✅ |
| `browser_type` | Type text | ✅ |
| `browser_extract` | Extract data | ✅ |
| `browser_screenshot` | Capture screenshot | ✅ |
| `browser_wait` | Wait for load/condition | ✅ |
| `browser_evaluate` | Execute JS | ✅ |
| `browser_tabs` | List/switch tabs | ✅ |

---

## Configuration Files

### 1. `.vscode/mcp.json` (Shared)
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
- Loaded by **both** instances (same `--cwd`)
- Telegram Cline **requires restart** to pick up changes

### 2. `.clinerules/` (Shared Knowledge Base)
| File | Purpose | Both Read? |
|------|---------|------------|
| `system.md` | Project vision, architecture, rules | ✅ Should |
| `browser-harness.md` | Browser automation reference | ✅ Should |
| `memory.md` | Persistent session log | ✅ Must (protocol) |
| `SHARED_MEMORY_PROTOCOL.md` | Memory sync rules | ✅ Must |
| `CLINE_INSTANCE_COMPARISON.md` | This file | ✅ Reference |
| `shell-rules.md` | PowerShell syntax rules | ✅ Should |
| `environment.md` | Verified env facts | ✅ Reference |

### 3. Telegram Cline Startup Config
The Telegram Cline is launched with:
```bash
cline connect telegram \
  -k <BOT_TOKEN> \
  --allowed-user-id 7714508470 \
  --cwd "C:\Users\sakth\OneDrive\Desktop\No-Code-Automation-Platform" \
  --interactive
```

**No separate config file** — it inherits Cline's global settings + project `--cwd`.
---

## Memory & Persistence


---

## Capability Matrix

| Capability | CLI Cline | Telegram Cline | Parity |
|------------|-----------|----------------|--------|
| **Reasoning (Nemotron)** | ✅ | ✅ | ✅ Identical |
| **Browser Automation** | ✅ Direct + MCP | ✅ MCP only | ✅ Equal via MCP |
| **Terminal Commands** | ✅ | ✅ | ✅ Identical |
| **File Operations** | ✅ | ✅ | ✅ Identical |
| **Memory Persistence** | ✅ Manual | ✅ Manual* | ⚠️ Protocol-dependent |
| **Multi-step Tasks** | ✅ | ✅ | ✅ Identical |
| **Error Recovery** | ✅ | ✅ | ✅ Identical |
| **Screenshot Capture** | ✅ Via MCP | ✅ Via MCP | ✅ Equal |
| **Logged-in Sessions** | ✅ Your Chrome | ✅ Your Chrome | ✅ Same profile |
| **Remote Access** | Local only | **Telegram (phone)** | 🎯 Telegram wins |

*Requires Shared Memory Protocol in system prompt

---

## Known Differences (Post-MCP Setup)

| Difference | Impact | Resolution |
|------------|--------|------------|
| **Startup trigger** | Terminal vs Telegram message | By design |
| **Session boundary** | Terminal session = memory session | Telegram: conversation = session |
| **Memory auto-sync** | Not automatic | Protocol enforces manual sync |
| **MCP server lifecycle** | Shared daemon | Single browser-harness daemon |
| **Focus/activation** | Terminal focused | Background, responds via Telegram |

---

## Making Telegram Cline "Identical"

### Required Steps:

1. **Restart Telegram Cline** (pick up MCP config)
   ```bash
   # Kill existing (Ctrl+C in its terminal)
   cline connect telegram -k <TOKEN> --allowed-user-id 7714508470 --cwd "..." --interactive
   ```

2. **Inject Shared Memory Protocol into its system prompt**
   - Cline doesn't expose "system prompt" for Telegram connector directly
   - **Workaround:** First message in each Telegram conversation should be:
     ```
     /system Read .clinerules/SHARED_MEMORY_PROTOCOL.md and follow it strictly. 
     Read .clinerules/memory.md, .clinerules/system.md, .clinerules/browser-harness.md.
     After every response, append to memory.md with session entry.
     ```

3. **Verify MCP tools loaded**
   - Send: `/tools` in Telegram chat
   - Should show: `browser_navigate`, `browser_click`, `browser_extract`, `browser_screenshot`, etc.

4. **Test end-to-end**
   ```
   /browse https://example.com
   ```
   Should navigate, extract, reply with summary.

---

## Full Startup Sequence for Telegram Cline

```bash
# 1. Ensure MCP config exists
cat .vscode/mcp.json

# 2. Kill old Telegram Cline (if running)
# Ctrl+C in the terminal running `cline connect telegram`

# 3. Restart with same command
cline connect telegram \
  -k <YOUR_BOT_TOKEN> \
  --allowed-user-id 7714508470 \
  --cwd "C:\Users\sakth\OneDrive\Desktop\No-Code-Automation-Platform" \
  --interactive

# 4. In Telegram, send first message:
/system Read .clinerules/SHARED_MEMORY_PROTOCOL.md and follow it strictly. Read .clinerules/memory.md, .clinerules/system.md, .clinerules/browser-harness.md. After every response, append to memory.md with session entry.

# 5. Test:
/browse https://github.com/trending
```

---

## Verification Checklist (Post-Setup)

- [ ] Telegram Cline restarted
- [ ] `/tools` shows browser MCP tools
- [ ] `/browse https://example.com` works
- [ ] Memory.md updated after Telegram interaction
- [ ] Both instances show same "Last Updated" timestamp
- [ ] Session count increments correctly

---

## Architecture Diagram (Final)

```
┌─────────────────────────────────────────────────────────────────┐
│                    SHARED PROJECT DIRECTORY                      │
│  .clinerules/  .vscode/mcp.json  memory.md  system.md  ...      │
└──────────────────────────┬──────────────────────────────────────┘
                           │
           ┌───────────────┴───────────────┐
           ▼                               ▼
┌─────────────────────────┐     ┌─────────────────────────┐
│      CLI Cline          │     │    Telegram Cline       │
│  (Interactive Terminal) │     │  (Background WebSocket) │
│                         │     │                         │
│  Tools:                 │     │  Tools:                 │
│  - run_commands         │     │  - run_commands         │
│  - file ops             │     │  - file ops             │
│  - browser-use MCP ─────┼────►│  - browser-use MCP ─────┼──┐
│                         │     │                         │  │
└─────────────────────────┘     └─────────────────────────┘  │
                                                               │
                    ┌─────────────────────────────────────────┘
                    ▼
         ┌────────────────────────┐
         │  browser-use MCP Server │
         │  (uvx browser-use      │
         │   --cli-mcp)           │
         │  - browser_navigate    │
         │  - browser_click       │
         │  - browser_extract     │
         │  - browser_screenshot  │
         │  - browser_tabs        │
         └───────────┬────────────┘
                     │
                     ▼
         ┌────────────────────────┐
         │ Browser Harness Daemon │
         │ (CDP → Chrome 158)     │
         └───────────┬────────────┘
                     │
                     ▼
         ┌────────────────────────┐
         │   Chrome 158 (Local)   │
         │  Your profile, logins  │
         └────────────────────────┘
```

---

## Summary

| ✅ **Achieved** | ⚠️ **Needs Action** |
|-----------------|---------------------|
| MCP server installed (`browser-use --cli-mcp`) | Restart Telegram Cline |
| MCP config in `.vscode/mcp.json` | Inject Shared Memory Protocol |
| Shared filesystem access | Verify `/tools` shows browser tools |
| Identical model (Nemotron) | Test end-to-end `/browse` |
| Same Chrome profile | Confirm memory.md sync |

**After restart + protocol injection:** Both instances are functionally identical — one talks via terminal, one via Telegram. 🎯
| Aspect | CLI Cline | Telegram Cline |
|--------|-----------|----------------|
| **Memory File** | `.clinerules/memory.md` | Same file |
| **Auto Read on Start** | ✅ Manual (I do it) | ❌ Needs protocol in prompt |
| **Auto Write on Response** | ✅ Manual (I do it) | ❌ Needs protocol in prompt |
| **Session Continuity** | Per terminal session | Per Telegram conversation |
| **Shared Protocol** | `SHARED_MEMORY_PROTOCOL.md` | Must be instructed to follow |

**Critical:** Memory sharing is **NOT automatic**. Both instances must explicitly follow the Shared Memory Protocol.