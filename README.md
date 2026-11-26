# LAST SIGNAL: Escape the City

A phone-controlled browser arcade game where players escape a citywide lockdown carrying a mysterious package, using an Android-powered wireless driving dashboard and a laptop game screen.

Built for the **Base44 × Nitro by Overwolf $65K Web Game Contest**.

---

## Features

- **Dual-Screen Architecture**:
  - **Laptop Screen (`/game`)**: Top-down HTML5 Canvas 2D running at 60 FPS. Features camera-follow street grid, sleek courier car, dynamic headlight beams, brake lights, nitro exhaust flames, and real-time HUD telemetry.
  - **Android Dashboard (`/controller`)**: Mobile-optimized touch cockpit with virtual analog steering, gas/brake pedals, nitro boost, and haptic feedback.
- **Instant Pairing**:
  - Connects phone and laptop over peer-to-peer WebRTC DataChannels using ephemeral 4-character room codes or QR code scanning.
  - No mobile app downloads, no player accounts, no paywalls.
- **Fail-Safe Controls**: Full keyboard fallback on laptop (`WASD` or Arrow keys + `Shift/Space` for Nitro).
- **Zero-Billing & Ephemeral Data**: Pure P2P low-latency UDP streams with zero database credit consumption.

---

## Quick Start (Local Run)

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Development Server
```bash
npm run dev
```

### 3. Open Routes
- **Laptop Game Screen**: Navigate to `http://localhost:5173/game`
- **Android Phone Controller**: Scan the QR code displayed on the laptop, or open the game's `/controller` page and enter the room code. Any internet connection works (mobile data or any Wi-Fi) — see *Phone pairing* below.

---

## Testing & Quality Assurance

```bash
# Run unit tests
npm test

# Build production bundle
npm run build
```

---

## Architecture & Tooling

See [AI_TOOLS.md](AI_TOOLS.md) for transparent documentation of development tools and human project ownership.
See `base44/config.jsonc` for Base44 cloud deployment configuration.


## Phone pairing

The phone and laptop do **not** need to share Wi-Fi. Pairing goes through the internet:

1. Both devices load the game from the public Base44 URL (HTTPS).
2. The PeerJS signalling server introduces them; inputs then flow phone → laptop over WebRTC.
3. If the two networks block a direct link (common with mobile data vs campus Wi-Fi), a TURN relay carries the inputs. Configure a free relay (e.g. Metered) with `VITE_TURN_URLS`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` in `.env.local` (git-ignored) and in the Base44 build environment.

In local development (`npm run dev`), the QR code automatically uses the laptop's current network IP.

## Rescue Run and release checks (November 26, 2026)

Rescue Run is playable in all four cities. Stop beside survivors for 2 seconds,
carry up to three, and stop at the safe zone for 1.5 seconds to unload. Repeat
until everyone is rescued or lost. Vehicle destruction ends the run. Explorer
is the default; Guided supplies routes, while Survival hides assistance.
Zombie Outbreak remains Coming Soon. Restart with R or the results button.

Physical acceptance is still required: straight driving, comfortable 90-degree
turns, and accelerating while steering on Android. Automated checks are not a
substitute for this test. Do not release before acceptance and explicit owner
deployment approval.

Verification: 104 tests across 15 suites pass, and TypeScript/Vite builds pass.
Headless Edge loaded all three playable missions in all four cities. A scripted
Gold City run positioned the car at pickups and let the live frame loop complete
boarding, two unloads and the results screen; restart, switching to Crime,
rescue failure and wreck results also passed. Production game/controller/design
routes loaded without uncaught exceptions. This was not a physical driving test.
One short headless frame sample was approximately 60 FPS. The controller's JS
remains about 90 KB gzip (about 93 KB including CSS); the GameRoute chunk is
16.24 KB gzip, with shared rescue/engine/UI code 35.36 KB gzip.

## Base44 deployment readiness

The existing `base44/config.jsonc` builds this Vite SPA into `dist/index.html`.
Base44 serves SPA routes through that entry point, so `/game`, `/controller`
and `/design` use the existing client router. See the official
[site deployment reference](https://github.com/base44/skills/blob/main/skills/base44-cli/references/site-deploy.md).
Production QR links always use the page's own origin; development query/env
overrides cannot put LAN or localhost URLs into a hosted game's QR code.

This checkout has no `base44/.app.jsonc` link and no Base44 CLI on PATH.
The owner must identify the existing Base44 app/account before linking. Use
the existing app, not a new scaffold. After physical acceptance and explicit
public deployment approval, run these commands from the project root
(PowerShell uses `.cmd` to avoid its script execution policy):

```powershell
npx.cmd base44 login
npx.cmd base44 link
npm.cmd test
npm.cmd run build
npx.cmd base44 site deploy
```

`link` selects the existing app and writes the ignored local app link; see the
[official link reference](https://github.com/base44/skills/blob/main/skills/base44-cli/references/link.md).
`site deploy` uploads the built files and publishes immediately. No deployment
has been performed. This app does not call the Base44 SDK or require injected
Base44 API identifiers. No paid infrastructure is required by this code.

After publishing, verify the returned HTTPS Base44 URL in a logged-out browser:
reload `/game` and `/controller` directly, scan its QR code, pair Android over
Wi-Fi and then mobile data, and confirm inputs, reconnects and stale-input
neutralization. Hosted TLS, TURN reachability/quota and cross-network pairing
are not verified by a local build.

### TURN credentials

Every `VITE_*` value is public in the downloaded JavaScript, including
`VITE_TURN_USERNAME` and `VITE_TURN_CREDENTIAL`. Ignoring `.env.local` only
protects Git history. Never place a provider API/admin key in these variables.
Before release, verify the configured values are relay-only credentials meant
for browser use, with provider-side quota/expiry controls. If they are long-lived
or privileged, replace them through the provider before publishing. Short-lived
TURN credentials would need an appropriate server-side issuer; none is added in
this release. The current STUN/TURN configuration and controller packet format
are preserved. Relay behavior still needs a real cross-network test.

### Competition submission gates

The [official rules](https://nitropay.com/base44webgame/terms-and-conditions/)
require a new game built using Base44 during the submission period, free access
without login, and continued public availability. Hosting this repository alone
does not establish its Base44 creation history; confirm the existing project's
history before claiming eligibility. The rules also restrict violent content;
the owner should check the existing armed-checkpoint/pursuit content with the
organizer before claiming compliance. No gameplay/content redesign is included.
Submit a Base44 URL (not a custom domain) via the
[official contest page](https://nitropay.com/base44webgame/).
The deadline is December 3, 2026, 23:59 UTC (December 4, 00:59 in Lagos);
the project target remains November 29. Publication, hosted verification and
submission remain outstanding.
