# AI Tools Documentation — LAST SIGNAL: Escape the City

In compliance with the project owner policy, transparent development guidelines, and contest ethics, this document records the usage of AI tooling throughout the development of **LAST SIGNAL: Escape the City**.

## Project Ownership & Authorship
- **Sole Project Owner & Human Author**: Adeniji Elijah Adetomiwa (`adenijielijah2003@gmail.com`)
- **Git Author & Commits**: All commits are made solely under the human owner's identity. No bots, service accounts, or AI identities are listed as Git contributors, authors, or `Co-authored-by` trailer entities.

## Design Attribution
- **Visual Design System**: Gold Noir design system art-directed by the project owner (reference screenshot and motion video supplied by the owner) and produced with Claude (Anthropic) — see AI Tools Utilized below.
  - Palette: Dark espresso background, `#603E1E` brown, `#F1D8A8` pale gold, `#FFC34D` glowing gold.
  - Typography: Cormorant Garamond (display) and Inter (sans).
  - Components: Folded-metal courier vehicle, procedural Gold Noir city blocks with offscreen sprite caching, speed gauge HUD, glass cards, and pure CSS cross-fade / staggered reveal animations.

## AI Tools Utilized

### 1. OpenAI ChatGPT
- **Role**: High-level planning, conceptual architecture review, contest strategy, narrative framing, and game design soundboarding.
- **Scope**: Advisory and design verification; does not directly commit to version control.

### 2. Google Antigravity
- **Role**: AI coding assistant and implementation agent.
- **Scope**: Code scaffolding, refactoring, test execution, Base44 CLI workflow coordination, and technical verification under the direct guidance and explicit review of the human project owner. Implemented speed-sensitive steering curves, cornering tire scrub, caster road-alignment, and controller thumb-arc brake isolation on `fix/driving-steering-and-turns`. Validated full test suites (98 tests passing) and production build. Note: Physical driving acceptance (straight driving and 90° intersection turns) remains tracked as unresolved pending owner physical retest. Safe integration of all completed branches into `main`.

### 3. Anthropic Claude
- **Role**: UI/UX and product design, game-systems design, and code generation.
- **Scope**: Produced the Gold Noir redesign of all screens and motion, the city-block renderer, the city modes (New York, Lagos Island, Chicago, Gold City), solid obstacles and collisions, traffic, armed checkpoint officers, per-object colour variation, and performance tuning. For Gold Noir 2.0 (to the owner's design brief): the 360° phone controller (Classic/Advanced modes, D-pad, left-handed layout), mission selection, Crime City and Zombie Outbreak HUDs, mission results, the icon set and the `/design` review sheet; the road-visibility pass (lane markings, junction and solid-object contrast, route guidance ribbon, look-ahead camera); and the Gold Noir 3.0 Rescue Run design (survivor markers, boarding and safe-zone visuals, rescue HUD, navigation levels, results and the rescue rules model). Code is delivered to the project owner, who reviews, tests and commits it under their own identity. Claude is a tool only and is not listed as a Git contributor, author or `Co-authored-by` entity.

### 4. OpenAI Codex
- **Role**: Implementation and verification tool directed by the project owner.
- **Scope**: Connected the existing Rescue Run model, canvas helpers, HUD and results to live gameplay; corrected compact extraction guidance and production controller URLs; added regression coverage and reviewed Base44 deployment readiness. Physical Android acceptance and hosted verification remain owner checks. Codex is not a human contributor, Git author, committer or co-author.

### 5. Base44 AI Builder
- **Role**: Platform application scaffolding and initial Base44 project generation tool.
- **Scope**: Initialized the Base44 app (`6b0fb7d46c549d4ad76a0464`, `last-signal-drive`) with `public_without_login` configuration, generated initial landing/controller/game prototypes and evaluated a `PairingRoom` realtime actor seam before integration with the owner's tested Gold Noir Canvas 2D + WebRTC build. Base44 AI Builder is a tool only and is not listed as a Git contributor, author, or `Co-authored-by` entity.

## Policy & Attribution Rules
- All code generated or suggested by AI tools undergoes review, testing, and validation by the project owner.
- Third-party copyrighted game characters, audio tracks, and art assets are strictly prohibited.
- Game rendering utilizes procedural Canvas 2D math and browser Web Audio API synthesis to ensure clean licensing and zero unauthorized copyright dependencies.
