import asyncio
import json
import random
import time
from pathlib import Path

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI(title="Quantum Brain Telemetry")

STATE_PATH = Path(__file__).resolve().parent.parent / "src" / "brain_state.json"
brain_state = json.loads(STATE_PATH.read_text())
ROOM_IDS = [r["id"] for r in brain_state["rooms"]]
clients: set[WebSocket] = set()

THOUGHTS = [
    "Cross-referencing vector embeddings...",
    "Evaluating branch token overhead...",
    "Writing context artifact to room vault...",
    "Requesting peer review across synapse...",
]


def artifact_id() -> str:
    return f"art_{int(time.time() * 1000)}"


def apply_inject_prompt(room_id: str, prompt: str) -> None:
    for room in brain_state["rooms"]:
        if room["id"] == room_id:
            room["artifacts"].append(
                {
                    "id": artifact_id(),
                    "title": "Injected_Directive.md",
                    "summary": prompt,
                }
            )
            break

    if brain_state["agents"]:
        brain_state["agents"][0]["current_room"] = room_id
        brain_state["agents"][0]["thought"] = f"Processing: {prompt[:30]}..."


def apply_collapse_room(room_id: str, branch: str) -> None:
    for room in brain_state["rooms"]:
        if room["id"] == room_id:
            room["quantum_state"] = "collapsed"
            room["branches"] = []
            room["artifacts"].append(
                {
                    "id": artifact_id(),
                    "title": "Collapsed_Decision.md",
                    "summary": f"Selected state: {branch}",
                }
            )
            return


async def broadcast(message: dict) -> None:
    dead = []
    data = json.dumps(message)
    for client in clients:
        try:
            await client.send_text(data)
        except Exception:
            dead.append(client)
    for client in dead:
        clients.discard(client)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await websocket.accept()
    clients.add(websocket)
    await websocket.send_json({"type": "STATE_UPDATE", "payload": brain_state})

    async def emit_telemetry():
        while True:
            await asyncio.sleep(4)
            agent = random.choice(brain_state["agents"])
            agent["current_room"] = random.choice(ROOM_IDS)
            agent["thought"] = random.choice(THOUGHTS)
            await broadcast({"type": "STATE_UPDATE", "payload": brain_state})

    telemetry_task = asyncio.create_task(emit_telemetry())

    try:
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            msg_type = msg.get("type")

            if msg_type == "INJECT_PROMPT":
                apply_inject_prompt(msg["room_id"], msg["prompt"])
            elif msg_type == "COLLAPSE_ROOM":
                apply_collapse_room(msg["room_id"], msg["branch"])
            else:
                continue

            await broadcast({"type": "STATE_UPDATE", "payload": brain_state})
    except WebSocketDisconnect:
        pass
    finally:
        clients.discard(websocket)
        telemetry_task.cancel()


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "clients": len(clients)}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
