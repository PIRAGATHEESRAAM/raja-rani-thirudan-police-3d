# Raja Rani Thirudan Police 3D

Real-time 3D multiplayer mobile party game inspired by the classic South Indian paper-chit game (**seatukulukki**).

## Project Structure

```
/shared   Shared TypeScript types, Socket.io events, constants, and extensible roles.config.ts
/server   Authoritative Node.js + Express + Socket.io multiplayer server
/client   React + TypeScript + Three.js (R3F/Drei) + Rapier3D + Tailwind + Capacitor Android
```

## Quick Start (Windows PowerShell)

```powershell
# Install all workspace dependencies
npm.cmd install

# Build shared + server + client
npm.cmd run build

# Run both server (port 3001) and client (port 5173)
npm.cmd run dev
```

## Android Studio (Capacitor)

```powershell
npm.cmd run build:client
cd client
npx.cmd cap add android   # first time only
npx.cmd cap sync android
npx.cmd cap open android
```

## Build Phases
- **Phase 1:** Workspace scaffold, `/shared` contracts & `roles.config.ts`, `/server` authoritative state machine, `/client` Vite + R3F + Rapier3D + Capacitor Android config.
- **Phase 2:** 3D Avatar Creator, Lobby UI (Create/Join/QR/Bot Fill), and perspective-synced 3D tabletop seating.
- **Phase 3:** 3D cupped hands, hold-to-shake accelerometer physics, chit scatter sync, multi-tap 3D unfolding.
- **Phase 4:** Investigation animations & emotes, Police Aim & Shoot showdown, "INNOCENT!" + Thief transformation/escape, notebook scoreboard, SFX & haptics.
