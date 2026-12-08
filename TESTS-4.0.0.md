# English Quest 4.0.0 — visual upgrade, test results (branch visual-4.0)

Integration box, local server 127.0.0.1:8765, Playwright + Chrome. App code (js/css/index/sw) identical from 568d9d77 to f29fc53b (later commits: tools only).

## App battery at 568d9d77
```
test_v4 EXIT 0
test_feedback EXIT 0
test_kbd EXIT 0
test_backup_c1 EXIT 0
audit_selftest EXIT 0
test_backup EXIT 0
test_remap EXIT 0
test_404 EXIT 0
test_r3 EXIT 0
test_r5 EXIT 0
test_a11y EXIT 0
test_upgrade EXIT 0
test_rollback EXIT 0
test_v3 EXIT 0
audit_main EXIT 1
audit_big EXIT 1
audit_m320 EXIT 1
audit_dark EXIT 0
audit_zoom EXIT 0
audit_spacing EXIT 0
audit_rm EXIT 0
```
test_v3: ERRORS 0 · a11y (axe wcag2a/aa/21/22aa, local): SERIOUS 0
test_kbd: TEST_KBD PASS pass=35 fail=0 · test_v4: TEST_V4 PASS pass=93 fail=0

## Tooling + audits at f29fc53b
```
audit_selftest EXIT 0
test_feedback EXIT 0
audit_main EXIT 0
audit_big EXIT 0
audit_m320 EXIT 0
audit_dark EXIT 0
audit_zoom EXIT 0
audit_spacing EXIT 0
audit_rm EXIT 0
audit_big: screens 187 findings {} errors 0
audit_dark: screens 59 findings {} errors 0
audit_m320: screens 59 findings {} errors 0
audit_main: screens 298 findings {} errors 0
audit_rm: screens 39 findings {} errors 0
audit_selftest: 
audit_spacing: screens 104 findings {} errors 0
audit_zoom: screens 52 findings {} errors 0
```
test_feedback: TEST_FEEDBACK PASS pass=42 fail=0 · audit_selftest: AUDIT_SELFTEST PASS

Upgrade 3.8.0 (397703ee) → 4.0.0 and rollback rehearsal 4.0.0 → 4.0.1 (3.8.0 code): PASS (progress, settings, eq-audio-v2 kept).
JS transferred (gzip -9): 54,825 → 66,290 B (+11.2 KB, budget 12 KB); CSS 9,845 → 15,557 B.

## External review
Plan v2.2: Claude 9.6, Gemini 9.8. Implementation: D1 8.4/8.6/8.6 → D2 9.2/9.2/9.3 → D3 Claude 9.6 APPROVE, Gemini 9.7 APPROVE, Codex 9.4 → D4 (tools delta) Codex 9.7 APPROVE, Gemini 9.9 APPROVE.
