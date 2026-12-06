# Shell Rules for This Machine

**Environment:** PowerShell 5.1 on Windows 11  
**Date Established:** 2026-12-05

----

## Core Rules

### 1. Use PowerShell Syntax Only
- **Do NOT use bash heredocs** (`<<'PY'`, `<<EOF`, etc.) — they fail in PowerShell.
- **Do NOT use bash-only redirection** (`>`, `>>`, `|`, `&`) without proper PowerShell escaping.
- Use PowerShell-native constructs: `@"..."@` for here-strings, `Write-Output`, `Out-File`, `Set-Content`.

### 2. Multi-Line Python: Write a Temp File, Then Run It
```powershell
# Correct pattern
$code = @"
new_tab("https://example.com")
wait_for_load()
print(page_info())
"@
Set-Content -Path temp_script.py -Value $code -Encoding UTF8
uvx --from browser-harness python temp_script.py
Remove-Item temp_script.py
```
- Never pipe heredocs into commands (`... | browser-harness`).
- Use `uvx --from browser-harness python <file.py>` for scripts that import helpers.

### 3. Test the Simplest Command First
- Before any multi-part command, run `--help` or `--version` to verify the tool works.
- Example: `browser-harness --version` before `browser-harness skill`.

### 4. Read the Tool's Docs Before Running
- Check `install.md` or `README` for the exact command syntax.
- Quote the exact command you plan to run in your reasoning.

### 5. Failure Protocol: One Error, One Hypothesis, One Retry
- If a command fails: **read the full error once**.
- State the likely cause in **one sentence**.
- Try **ONE corrected command**.
- **Do not try more than 2 variations without asking the user.**

### 6. Record Lessons Learned
- After a fix that works, append one line to `.clinerules/lessons-learned.md`:
  ```
  YYYY-MM-DD | Error: <error summary> | Cause: <one-sentence cause> | Fix: <working command>
  ```

---

## Quick Reference: PowerShell vs. Bash

| Task | Bash (WRONG here) | PowerShell (CORRECT) |
|------|-------------------|----------------------|
| Here-string | `<<'PY' ... PY` | `@" ... "@` |
| Write file | `echo "x" > file` | `Set-Content file "x"` |
| Append file | `echo "x" >> file` | `Add-Content file "x"` |
| Multi-line var | N/A | `$var = @"..."@` |
| Run Python script | `python script.py` | `uvx --from browser-harness python script.py` |

---

## Enforced By
This file is read at session start. Violations = avoidable errors.