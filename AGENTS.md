# RavanCheck workspace instructions

- Follow `MASTER_SPEC.md` and `CODEX_GOAL.md` as the current authorized scope.
- Communicate with the owner only in Persian (fa-IR); keep source identifiers and technical documentation in English.
- Preserve the approved RTL frontend and existing user work. Work only inside this workspace.
- Do not inspect, implement, or connect the separate analysis engine. Do not implement scoring, diagnoses, clinical recommendations, or fake reports.
- Keep assessment sources and patient files private. Use synthetic patient data only; never publish or bundle source JSON.
- Treat Django permissions as authoritative; default-deny uncertain clinic capabilities. Do not connect live SMS/payment, deploy, publish real content, or use production secrets.
- Read `frontend/AGENTS.md` before changing frontend code and retain its design, route, and fixture-isolation rules.
- Update `docs/current-task.md`, `docs/implementation-progress.md`, and `docs/test-results.md` at verified milestones.
