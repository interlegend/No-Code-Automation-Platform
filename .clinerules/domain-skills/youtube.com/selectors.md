# YouTube Domain Skills

## Selectors (JS-based — more reliable than AX tree)
- Search box: `ytd-searchbox input`
- Search button: `button[aria-label="Search"]`
- Video links: `ytd-video-renderer a#video-title`
- Like button: `button[aria-label^="Like"]`
- Dislike button: `button[aria-label^="Dislike"]`
- Subscribe button: `button[aria-label^="Subscribe"]`

## Workflow
1. `new_tab("https://youtube.com/results?search_query=QUERY")`
2. `wait_for_load()` + `wait 3000ms`
3. `fill search_box with query` → `press Enter`
4. `wait 4000ms`
5. `click first video link` (`a#video-title`)
6. `wait_for_load()` → `wait 5000ms`
7. `click like button` (`button[aria-label^="Like"]`)
8. Verify: `aria-pressed === "true"`

## Notes
- YouTube lazy-loads content; always wait after navigation before querying elements
- Search box may show autocomplete dropdown; wait for it to close before proceeding
- Like button aria-label changes to "Dislike this video" after clicking