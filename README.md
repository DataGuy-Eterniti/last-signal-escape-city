<div align="center">
  <img src="docs/readme/cover.jpg" alt="LAST SIGNAL: Escape the City — Gold Noir cover artwork" width="500" />
  <h1>LAST SIGNAL: Escape the City</h1>
  <p><strong>Your phone. Your controller. Your escape.</strong></p>
  <p>A dual-screen browser arcade driving game built for the Base44 × Nitro by Overwolf $65K Web Game Contest.</p>
  <p>
    <a href="https://last-signal-drive.base44.app/"><img src="https://img.shields.io/badge/PLAY_LIVE-FFC34D?style=for-the-badge&logo=googlechrome&logoColor=18120C" alt="Play live" /></a>
    <a href="https://nitropay.com/base44webgame/"><img src="https://img.shields.io/badge/Base44_%C3%97_Nitro-Contest-FF713B?style=for-the-badge" alt="Base44 × Nitro contest" /></a>
    <img src="https://img.shields.io/badge/Release-Gold_Noir_3.0-603E1E?style=for-the-badge" alt="Gold Noir 3.0" />
  </p>
  <p>
    <img src="https://img.shields.io/badge/Tests-108%2F108-22A06B?style=flat-square" alt="108 of 108 automated tests passed" />
    <img src="https://img.shields.io/badge/Physical_QA-10%2F10_owner_reported-22A06B?style=flat-square" alt="10 of 10 physical acceptance checks passed, owner-reported" />
    <img src="https://img.shields.io/badge/Cities-4-FFC34D?style=flat-square" alt="Four cities" />
    <img src="https://img.shields.io/badge/Missions-3-FFC34D?style=flat-square" alt="Three missions" />
    <img src="https://img.shields.io/badge/Access-Free_No_Login-2266CC?style=flat-square" alt="Free, no login" />
  </p>
</div>

---

## Table of Contents

- [Project Overview](#project-overview)
- [Live Demo](#live-demo)
- [Game Features](#game-features)
- [Missions and Cities](#missions-and-cities)
- [Gameplay Showcase](#gameplay-showcase)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Getting Started](#getting-started)
- [Testing and Validation](#testing-and-validation)
- [Deployment and Security](#deployment-and-security)
- [Competition and Development Journey](#competition-and-development-journey)
- [Author](#author)

## Project Overview

**LAST SIGNAL** is an original browser-based arcade driving game that turns a smartphone into a wireless controller. Players navigate urban streets, transport critical packages, evade pursuits and rescue stranded survivors using a laptop game screen and a mobile touch dashboard.

The project explores a practical human–computer interaction challenge: can everyday devices deliver a console-inspired gaming experience without dedicated hardware, downloads or player accounts?

Developed as part of my AI engineering journey, LAST SIGNAL combines AI-assisted software development, real-time networking, game physics, responsive UI design, automated validation and cloud deployment.

## Live Demo

| Experience | Link |
| --- | --- |
| Official game | [Play LAST SIGNAL](https://last-signal-drive.base44.app/) |
| Desktop gameplay | [Open game](https://last-signal-drive.base44.app/game) |
| Smartphone controller | [Open controller](https://last-signal-drive.base44.app/controller) |

**How to play:** Open the game on a computer, choose a mission and city, scan the pairing QR code with your phone, and drive. Keyboard controls are also available. The controller can connect across different internet networks, subject to network and relay availability.

## Game Features

| Feature | Description |
| --- | --- |
| Dual-screen gameplay | Laptop game screen and mobile touch cockpit |
| Wireless controller | WebRTC DataChannels, QR pairing and four-character room codes |
| Responsive driving | Analog steering, acceleration, braking, nitro, vehicle lighting and HUD telemetry |
| Keyboard fallback | WASD or arrow keys; Shift or Space for nitro |
| Gold Noir interface | Black, amber and metallic-gold visual identity |
| Mission-based gameplay | Three playable objectives across four cities |
| Navigation modes | Guided, Explorer (default) and Survival |
| Accessibility | Browser-based, free to play, no mandatory registration or downloads |

## Missions and Cities

| Mission | Objective |
| --- | --- |
| Courier Escape | Deliver the package to the extraction point while protecting the vehicle and cargo. |
| Crime City Pursuit | Reach extraction with the vehicle and cargo intact while evading rising police heat and EMP tracers. |
| Rescue Run | Pick up stranded survivors, transport them to a safe zone and complete rescue objectives. |
| Zombie Outbreak | Coming soon — not included in the current playable release. |

Explore **Lagos Island (Nigeria)**, **New York Midtown (USA)**, **Chicago Loop (USA)** and **Gold City (original fictional environment)**.

In Rescue Run, stop beside survivors for two seconds to board them, carry up to three, and stop at the safe zone for 1.5 seconds to unload. Restart with `R` or the results-screen button.

## Gameplay Showcase

<div align="center">
  <img src="docs/readme/homepage.jpg" alt="Actual LAST SIGNAL Gold Noir homepage" width="95%" />
  <p><em>Gold Noir landing experience</em></p>
  <img src="docs/readme/cities.jpg" alt="Actual city selection interface with four playable cities" width="95%" />
  <p><em>Four playable city environments</em></p>
  <img src="docs/readme/gameplay.jpg" alt="Actual LAST SIGNAL top-down driving gameplay" width="95%" />
  <p><em>Authentic gameplay captured from the live game</em></p>
</div>

## System Architecture

```mermaid
flowchart LR
    P[Android browser<br/>Touch controller] <-->|Signalling| S[PeerJS signalling]
    S <-->|Signalling| G[Desktop browser<br/>Canvas 2D game]
    P <-->|Direct WebRTC DataChannel| G
    P -.->|Relay fallback| T[Metered TURN]
    T -.-> G
    B[Base44 hosting] --> P
    B --> G
    P --> I[Base44 ice-servers function]
    G --> I
    I --> M[Metered credential API]
    M --> I
    I --> G
    I --> P
    G --> E[Driving engine and mission state]
```

PeerJS handles signalling; WebRTC carries controller inputs directly when possible and via TURN when required. Both the game and controller fetch ICE configuration through a Base44 backend function, with a STUN fallback. The game engine renders locally in the browser rather than streaming video to the phone.

## Technology Stack

<p>
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/HTML5_Canvas-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5 Canvas" />
  <img src="https://img.shields.io/badge/WebRTC-333333?style=for-the-badge&logo=webrtc&logoColor=white" alt="WebRTC" />
  <img src="https://img.shields.io/badge/PeerJS-355C7D?style=for-the-badge" alt="PeerJS" />
  <img src="https://img.shields.io/badge/Base44-FF713B?style=for-the-badge" alt="Base44" />
  <img src="https://img.shields.io/badge/Vitest-729B1B?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
</p>

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Game engine | HTML5 Canvas 2D, custom driving and mission logic |
| Networking | WebRTC DataChannels, PeerJS, STUN/TURN |
| Cloud infrastructure | Base44 hosting and backend functions, Metered TURN |
| Quality assurance | Vitest, TypeScript checks, production build, physical testing |
| Version control | Git and GitHub |

## Getting Started

### Prerequisites

Node.js and npm compatible with the repository's package configuration.

```bash
git clone https://github.com/DataGuy-Eterniti/last-signal-escape-city.git
cd last-signal-escape-city
npm install
npm run dev
```

Open `http://localhost:5173/game`. For local phone testing, use the development QR link or a reachable development-server address. A private LAN address is not accessible from an unrelated network. Use the hosted HTTPS game for cross-network testing.

### Tests and production build

```bash
npm test
npm run build
```

## Testing and Validation

Release validation (December 2, 2026):

| Check | Reported result |
| --- | --- |
| Automated tests | 108 passed across 16 suites, including TURN endpoint security tests |
| TypeScript and Vite build | Passed |
| Deployed frontend assets | All nine JavaScript/CSS assets match the verified local build |
| Public HTTPS game and controller routes | HTTP 200 |
| ICE configuration endpoint | HTTP 200; JSON response with five ICE servers and `ephemeral: false` |
| Physical acceptance | 10/10 checks passed, owner-reported |
| Android Wi-Fi and mobile-data pairing | Passed, owner-reported |
| Straight driving and 90° turns | Passed, owner-reported |
| Three missions, rescue boarding/unloading and restart | Passed, owner-reported |

Automated tests and the production build were rerun against release commit `53d1ff6` for this documentation update. Physical checks are preserved from the owner's supplied README package and were not repeated during this update. These results describe the tested release, not a continuous-integration guarantee for subsequent changes. The owner-reported mobile-data test establishes successful cross-network pairing, not proof of which ICE candidate type was selected. Performance varies with devices and network conditions.

## Deployment and Security

The game is publicly deployed on Base44 at the URL above. `base44/config.jsonc` defines the Vite SPA hosting configuration, and the production QR code uses the hosted page origin. The production ICE endpoint is implemented in `base44/functions/ice-servers/entry.ts`.

To redeploy, authenticate and link the existing Base44 application using the official CLI; do not create a replacement app. Run tests and the production build before publishing. See the [Base44 CLI deployment reference](https://github.com/base44/skills/blob/main/skills/base44-cli/references/site-deploy.md).

**Credential handling:** Store Metered API credentials only as backend secrets (`METERED_API_KEY`, `METERED_APP_DOMAIN`; optional `METERED_SECRET_KEY` for the short-lived credential path). Do not expose provider API or admin keys through `VITE_*` variables. Any development-only relay settings belong in an ignored `.env.development.local` file, never in production build inputs. The verified production bundle contains no configured static TURN secrets.

**Remaining security limitation:** The deployed endpoint reported `ephemeral: false` during this check, consistent with the reusable-credential path used when only the API key is configured. When `METERED_SECRET_KEY` is configured, the checked-in endpoint requests one-hour credentials and fails closed if issuance fails; it does not fall back to the static API key on that failure. Actual one-hour expiry in production and provider-side spending/bandwidth controls still need confirmation. Request rate limits are not relay bandwidth caps. TURN usage may incur charges; free access for players does not imply zero infrastructure cost.

## Competition and Development Journey

Built for the **Base44 × Nitro by Overwolf $65K Web Game Contest (2026)**. The project used Base44's AI builder, official developer tooling and backend/hosting infrastructure alongside external AI-assisted development tools. The owner reports that the organizers clarified this workflow is permitted when Base44 is genuinely part of development, subject to all other contest requirements. This is not a guarantee of judging eligibility or award selection.

See [AI_TOOLS.md](AI_TOOLS.md) for transparent documentation of AI-assisted development and human project ownership, and the [official contest rules](https://nitropay.com/base44webgame/terms-and-conditions/) for eligibility and availability requirements.

## Author

**Elijah Adeniji** — exploring the intersection of biochemistry, artificial intelligence, computational biology and software engineering.

This project is one step in my AI engineering journey: building functional systems beyond my immediate scientific domain, learning through experimentation and translating ideas into accessible digital experiences.

[![GitHub](https://img.shields.io/badge/GitHub-DataGuy--Eterniti-181717?style=for-the-badge&logo=github)](https://github.com/DataGuy-Eterniti)

---

<div align="center">
  <strong>Connect. Drive. Escape.</strong><br />
  <a href="https://last-signal-drive.base44.app/">Play LAST SIGNAL</a>
</div>
