# AGENTS.md

Context for AI coding agents (Cursor, and any tool that reads AGENTS.md) working in this repository.

## Project overview

Quantum Brain is a "mind palace" visualizer: a React Three Fiber 3D scene of quantum rooms, synaptic pathways, and agent orbs, paired with a 2D inspector HUD, driven by a Python WebSocket telemetry backend.

Two processes, one repo:

- **Frontend** (repo root): Vite + React 18 + Tailwind 3 + three.js via `@react-three/fiber` and `@react-three/drei`
- **Backend** (`server/`): FastAPI WebSocket server on `ws://127.0.0.1:8000/ws`

The frontend degrades gracefully: with no backend it runs in `TELEMETRY: LOCAL MOCK` mode with identical UI behavior.

## Commands

```bash
npm install                              # install frontend deps
npm run dev                              # frontend on http://localhost:5173
npm run build                            # production build — must pass before committing frontend changes
pip install -r server/requirements.txt   # backend deps
python server/telemetry_server.py        # backend on 127.0.0.1:8000
python server/test_ws_client.py          # protocol smoke test (server must be running)
```

## Architecture

`src/QuantumBrainMVP.jsx` is the entire frontend:

- `QuantumRoom` — icosahedron wireframe per room; superposition rooms get a red ghost mesh and `[SUPERPOSITION]` label; click to select
- `AgentOrb` — emissive sphere that lerps toward an orbit offset inside its `current_room`
- Default export `QuantumBrainMVP` — `<Canvas>` (synapse `Line`s, rooms, agents, `OrbitControls`) plus the 2D inspector HUD (room details, collapse buttons, agents, artifacts, prompt injection form)

State flow: `src/brain_state.json` seeds initial state. Once the WebSocket connects, server `STATE_UPDATE` payloads replace state wholesale and become the source of truth. Mutations are sent to the server, applied there, and broadcast to all clients. When offline, the same mutations are applied locally instead.

`server/telemetry_server.py`: loads `src/brain_state.json` via a `__file__`-relative path; keeps in-memory state; each connection spawns a telemetry task that moves a random agent and assigns a random thought every 4 seconds; broadcasts `STATE_UPDATE` to every connected socket with dead-socket pruning.

## WebSocket protocol

Client → server:

| Message         | Fields               | Effect                                                              |
| --------------- | -------------------- | ------------------------------------------------------------------- |
| `INJECT_PROMPT` | `room_id`, `prompt`  | Appends `Injected_Directive.md` artifact, dispatches `Architect-01` to the room |
| `COLLAPSE_ROOM` | `room_id`, `branch`  | Sets `quantum_state: "collapsed"`, empties `branches`, appends `Collapsed_Decision.md` |

Server → client:

| Message        | Fields    | Effect                    |
| -------------- | --------- | ------------------------- |
| `STATE_UPDATE` | `payload` | Replaces full brain state |

There are no acks; clients just consume the latest `STATE_UPDATE`. Unknown message types are ignored server-side.

## Data model (`src/brain_state.json`)

- `rooms[]`: `id` (`room_*`), `label`, `position` (`[x, y, z]`), `color` (hex), `quantum_state` (`collapsed` | `superposition`), `branches` (only for superposition; emptied on collapse), `artifacts[]` (`id` = `art_<epoch-ms>`, `title`, `summary`)
- `synapses[]`: `id` (`syn_*`), `source`/`target` room ids (must exist), `activity` (0–1; drives line width/opacity)
- `agents[]`: `id` (`agent_*`), `name`, `color`, `current_room` (room id), `status`, `thought`

## Conventions

- Tailwind utility classes only; no CSS modules, no styled-components. HUD labels use `font-mono text-xs`; palette is slate backgrounds, cyan accents, rose for superposition, amber for artifacts
- Agent/room colors come from `brain_state.json` — never hardcode colors in components
- IDs: `room_*`, `agent_*`, `syn_*`, artifacts `art_` + epoch milliseconds. React keys require uniqueness — never use `random.randint(100, 999)` style ids
- New WebSocket message types must be handled in the server loop, and any state they change must be visible in the inspector HUD
- Python side: stdlib + FastAPI only; no type checker is configured; keep handlers small

## Gotchas

- React StrictMode double-mounts effects. The WS effect uses a `disposed` flag plus retry-timer cleanup and auto-reconnects every 3 s — preserve that pattern when touching connection code
- Exactly one WebSocket per app instance; `wsRef.current` must point at the live socket or inject/collapse silently fall back to local mode
- The server binds `127.0.0.1` deliberately — do not change to `0.0.0.0`
- Each connection runs its own telemetry task, so simulated mutation frequency scales with client count
- `COLLAPSE_ROOM` empties `branches`; the ghost mesh and collapse buttons disappear automatically — no extra UI state needed

## Before committing

1. `npm run build` passes (frontend changes)
2. `python3 -m py_compile server/*.py` passes (backend changes)
3. If WS behavior changed: start the server and run `python server/test_ws_client.py` for the live round trip
