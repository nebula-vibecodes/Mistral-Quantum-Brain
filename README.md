# Quantum Brain — Mind Palace MVP

React Three Fiber visualization of a multi-agent "mind palace": quantum rooms,
synaptic pathways, agent orbs, a 2D inspector HUD, and a Python WebSocket
telemetry server for live state sync.

## Structure

```
src/QuantumBrainMVP.jsx   Main component (3D viewport + inspector HUD)
src/brain_state.json      Initial scene state (rooms, synapses, agents)
server/telemetry_server.py  FastAPI WebSocket telemetry server
```

## Experimental: Chrome on-device AI

In **Workflow Map**, the sidebar can use Chrome’s [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) (Gemini Nano) when available. **Ask on this device** bundles the selected area’s saved notes and sends your question locally; the answer is stored under **Suggestion from this device**.

Requirements (experimental, changing frequently):

- Desktop **Chrome 138+** with built-in AI / Prompt API enabled for your profile
- A user gesture (button tap) to start the model download on first use
- Enough disk space for the on-device model

Other browsers still work with **Save note** only. Nothing is sent to your Python telemetry server for on-device answers.

## Run

Frontend:

```bash
npm install
npm run dev
```

Telemetry backend (optional — the app falls back to local mock mode):

```bash
pip install -r server/requirements.txt
python server/telemetry_server.py
```

When the server is running on `ws://localhost:8000/ws`, the badge in the
viewport switches to `TELEMETRY: LIVE (WS)` and all state mutations are
applied server-side and broadcast to every connected client. Without it,
mutations are applied locally.

The server also runs a telemetry simulation: every 4 seconds a random agent
is moved to a random room and given a new thought, broadcast to all clients.
Injecting a prompt additionally dispatches `Architect-01` to the target room
with a `Processing: ...` thought.

## WebSocket protocol

Client → server:

| Message         | Fields                          | Effect                                  |
| --------------- | ------------------------------- | --------------------------------------- |
| `INJECT_PROMPT` | `room_id`, `prompt`             | Appends `Injected_Directive.md`, dispatches `Architect-01` to the room |
| `COLLAPSE_ROOM` | `room_id`, `branch`             | Collapses room to `collapsed`, logs decision |

Server → client:

| Message        | Fields    | Effect                          |
| -------------- | --------- | ------------------------------- |
| `STATE_UPDATE` | `payload` | Replaces full brain state       |

## Interactions

- Click a room (mesh or label) to select it in the inspector.
- Select a room in superposition to expose branch-collapse buttons.
- Use the prompt form at the bottom of the inspector to inject a directive
  into the selected room.
