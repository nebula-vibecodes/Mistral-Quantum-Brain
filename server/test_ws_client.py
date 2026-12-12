import asyncio
import json
import websockets

THOUGHTS = {
    "Cross-referencing vector embeddings...",
    "Evaluating branch token overhead...",
    "Writing context artifact to room vault...",
    "Requesting peer review across synapse...",
}


async def recv_state(ws, timeout=5):
    msg = json.loads(await asyncio.wait_for(ws.recv(), timeout))
    assert msg["type"] == "STATE_UPDATE", msg
    return msg["payload"]


async def recv_until(ws, predicate, timeout=15):
    async def inner():
        while True:
            payload = await recv_state(ws)
            if predicate(payload):
                return payload

    return await asyncio.wait_for(inner(), timeout)


async def main():
    async with websockets.connect("ws://127.0.0.1:8000/ws") as a, \
               websockets.connect("ws://127.0.0.1:8000/ws") as b:
        for ws in (a, b):
            init = await recv_state(ws)
            assert len(init["rooms"]) == 3
        print("initial STATE_UPDATE ok for both clients")

        await a.send(json.dumps({"type": "INJECT_PROMPT", "room_id": "room_core", "prompt": "audit schema edge cases"}))
        payload = await recv_until(
            b,
            lambda p: any(art["summary"] == "audit schema edge cases" for r in p["rooms"] for art in r["artifacts"]),
        )
        core = next(r for r in payload["rooms"] if r["id"] == "room_core")
        injected = core["artifacts"][-1]
        assert injected["title"] == "Injected_Directive.md"
        architect = payload["agents"][0]
        assert architect["current_room"] == "room_core"
        assert architect["thought"].startswith("Processing: audit schema edge cases")
        print("INJECT_PROMPT ok: artifact appended, Architect-01 dispatched, broadcast received")

        payload = await recv_until(
            b,
            lambda p: any(ag["thought"] in THOUGHTS for ag in p["agents"]),
            timeout=12,
        )
        print("TELEMETRY ok: simulated agent movement/thought broadcast received")

        await b.send(json.dumps({"type": "COLLAPSE_ROOM", "room_id": "room_sandbox", "branch": "Branch A: REST API"}))
        payload = await recv_until(
            a,
            lambda p: next(r for r in p["rooms"] if r["id"] == "room_sandbox")["quantum_state"] == "collapsed",
        )
        sandbox = next(r for r in payload["rooms"] if r["id"] == "room_sandbox")
        assert sandbox["artifacts"][-1]["summary"] == "Selected state: Branch A: REST API"
        print("COLLAPSE_ROOM ok: sandbox collapsed with decision artifact")


asyncio.run(main())
print("WS SMOKE TEST PASSED")
