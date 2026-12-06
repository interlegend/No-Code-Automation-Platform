# SupaStarter Domain Skills

## Selectors
- Theme selector: `combobox[name="search_query"]` — text input for industry/type
- Generate button: `button[aria-label="Generate SaaS ideas"]` or button with text "GENERATE SAAS IDEAS"
- Idea cards: sections with headings containing idea names
- Like/vote buttons: `button[aria-label^="Upvote this SaaS idea"]`

## Workflow
1. `new_tab("https://supastarter.dev/saas-ideas")`
2. `wait_for_load()` + `wait 5000ms`
3. `fill search_box with industry query`
4. `click "GENERATE SAAS IDEAS" button`
5. `wait_for_load()` + `wait 10000ms` (generation takes time)
6. Read generated ideas from headings/links