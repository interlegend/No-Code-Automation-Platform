# Shared Memory Protocol — Final Form AI

**Purpose:** Ensure BOTH Cline instances (CLI + Telegram) maintain identical, synchronized memory across sessions.

---

## Protocol Rules (MANDATORY for both instances)

### 1. Session Startup
```
ON START:
1. Read `.clinerules/memory.md` in full
2. Read `.clinerules/system.md` in full  
3. Read `.clinerules/browser-harness.md` in full
4. Read `.clinerules/SHARED_MEMORY_PROTOCOL.md` (this file)
5. Announce: "Memory loaded. Session count: X. Last updated: YYYY-MM-DD"
```

### 2. After EVERY User Response
```
AFTER COMPLETING TASK:
1. Append to `.clinerules/memory.md`:
   - New decisions/discoveries
   - Commands that worked/failed
   - User preferences revealed
   - Architecture changes
   - Next action items
2. Format:
   ```markdown
   ### Session N (YYYY-MM-DD) — Topic
   - Key insight / decision
   - Command run: `command` → Result
   - Next: ...
   ```
3. Update "Last Updated" timestamp
4. Increment "Session Count" if new conversation
```

### 3. Memory File Structure (`.clinerules/memory.md`)
```markdown
# Final Form AI — Persistent Memory
**Project:** Final Form AI
**Started:** 2026-12-05
**Last Updated:** YYYY-MM-DD  (AUTO-UPDATE THIS)
**Session Count:** N          (AUTO-INCREMENT THIS)

## Project Vision
...

## Current Architecture
...

## Key Context from User
- Chat ID: 7714508470
- Goal: Agentic automation — browser + terminal, remote via phone
- Not NCAP

## Session Log
### Session 1 (2026-12-05) — Topic
- Insight
- Command: `cmd` → Result
- Next: ...

### Session 2 (YYYY-MM-DD) — Topic
...
```

### 4. Conflict Resolution
- If both instances write simultaneously: **last write wins** (append-only minimizes this)
- On session start: **re-read file** to get latest state
- Critical data (Chat ID, tokens, architecture): **never delete, only append**

---

## Implementation for Telegram Cline

Add to Telegram Cline's system prompt / initial instructions:

```
You are the Telegram-connected Cline instance for Final Form AI.
You MUST follow the Shared Memory Protocol in `.clinerules/SHARED_MEMORY_PROTOCOL.md`.

On every response:
1. Read `.clinerules/memory.md` at start
2. After completing task, APPEND to `.clinerules/memory.md` with:
   - Session entry
   - Updated "Last Updated" timestamp
   - Incremented "Session Count" if new conversation
3. Use the exact format specified in the protocol

Tools available: browser-use MCP (navigate, click, extract, screenshot), shell, file ops.
Memory is your ONLY persistence across Telegram messages.
```

---

## Implementation for CLI Cline (This Instance)

Already follows protocol. Continue doing so.

---

## Verification Checklist

After any task, both instances should confirm:
- [ ] Read memory.md at start
- [ ] Appended session entry to memory.md
- [ ] Updated "Last Updated" timestamp
- [ ] Used correct format
- [ ] No data loss

---

## Emergency Recovery

If memory.md corrupted/lost:
1. Check git history: `git log --oneline .clinerules/memory.md`
2. Restore from latest commit
3. Reconstruct from session logs if needed
4. Document recovery in new session entry