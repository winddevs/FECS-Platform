# BiBae Design System / Agent Skill

Contemporary Editorial Luxury — 70% COS / 30% TOTEME. Version 1.0.0.

- `SKILL.md`: entry point for coding/design agents supporting skill directories.
- `references/design-style.md`: full human-readable design rules.
- `references/implementation-qa.md`: engineering and acceptance checks.
- `tokens/design-tokens.json`: portable token source (custom JSON with DTCG-style $value/$type fields; no importer required).
- `tokens/bibae-tokens.css`: CSS reference adapter generated from tokens.
- `style-preview.html`: offline visual reference; no network or production data needed.

## Use

Copy the entire `bibae-design-system/` folder into the skill directory configured by your agent (for example `.agents/skills/` if supported; verify your harness convention). For agents without skill discovery, attach or point to `SKILL.md` and its references. Do not copy just SKILL.md if relative references are needed. Tell agent: “Apply bibae-design-system to the requested storefront scope. Audit existing tokens and components before coding; preserve CMS/Medusa contracts and report QA.”

For designers, open `style-preview.html` and read `references/design-style.md`. For engineers, map semantic tokens into existing theme; do not load the CSS globally without regression checks. JSON and CSS are reference proposals, not verified against a source repository or Figma library.
