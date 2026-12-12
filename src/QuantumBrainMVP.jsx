import React, { useState, useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Line, Html, Sphere } from '@react-three/drei';
import * as THREE from 'three';
import initialData from './brain_state.json';

// --- 3D Component: Quantum Room ---
function QuantumRoom({ room, isSelected, onSelect }) {
  const meshRef = useRef();
  const ghostRef = useRef();

  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.15;
    }
    if (ghostRef.current && room.quantum_state === 'superposition') {
      ghostRef.current.rotation.y -= delta * 0.25;
      ghostRef.current.position.x = Math.sin(state.clock.elapsedTime * 2) * 0.35;
    }
  });

  return (
    <group position={room.position}>
      {/* Primary Room Wireframe */}
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(room);
        }}
      >
        <icosahedronGeometry args={[1.2, 1]} />
        <meshStandardMaterial
          color={isSelected ? '#ffffff' : room.color}
          wireframe
          emissive={room.color}
          emissiveIntensity={isSelected ? 1.5 : 0.6}
        />
      </mesh>

      {/* Superposition Ghost Mesh (renders only when branched) */}
      {room.quantum_state === 'superposition' && (
        <mesh ref={ghostRef}>
          <icosahedronGeometry args={[1.28, 1]} />
          <meshStandardMaterial
            color="#f43f5e"
            wireframe
            transparent
            opacity={0.45}
          />
        </mesh>
      )}

      {/* Floating Room Label */}
      <Html distanceFactor={12} position={[0, 1.6, 0]} center>
        <div
          onClick={() => onSelect(room)}
          className={`cursor-pointer px-2 py-1 rounded text-xs font-mono whitespace-nowrap border ${
            isSelected
              ? 'bg-white text-black border-white font-bold'
              : 'bg-slate-900/80 text-slate-200 border-slate-700'
          }`}
        >
          {room.label}
          {room.quantum_state === 'superposition' && (
            <span className="ml-1.5 text-rose-400">[SUPERPOSITION]</span>
          )}
        </div>
      </Html>
    </group>
  );
}

// --- 3D Component: Moving Agent Orb ---
function AgentOrb({ agent, rooms, index }) {
  const orbRef = useRef();
  const targetRoom = rooms.find((r) => r.id === agent.current_room);

  useFrame((state, delta) => {
    if (!orbRef.current || !targetRoom) return;

    // Orbit slightly inside the target room so multiple agents don't overlap
    const angle = state.clock.elapsedTime * 1.5 + index * 2;
    const offset = new THREE.Vector3(
      Math.cos(angle) * 0.5,
      Math.sin(angle * 0.8) * 0.3,
      Math.sin(angle) * 0.5
    );
    const destination = new THREE.Vector3(...targetRoom.position).add(offset);

    // Smoothly interpolate position when moving between rooms
    orbRef.current.position.lerp(destination, delta * 3);
  });

  return (
    <group ref={orbRef}>
      <Sphere args={[0.22, 16, 16]}>
        <meshStandardMaterial
          color={agent.color}
          emissive={agent.color}
          emissiveIntensity={2}
        />
      </Sphere>
      <Html distanceFactor={10} position={[0, 0.4, 0]} center>
        <div className="bg-black/80 text-[10px] font-mono text-cyan-300 px-1.5 py-0.5 rounded border border-cyan-800 whitespace-nowrap">
          {agent.name}: {agent.status}
        </div>
      </Html>
    </group>
  );
}

// --- Main Application ---
export default function QuantumBrainMVP() {
  const [brainState, setBrainState] = useState(initialData);
  const [selectedRoomId, setSelectedRoomId] = useState('room_core');
  const [promptInput, setPromptInput] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef(null);

  // Step 3: Connect to Local Python WebSocket Telemetry (falls back gracefully if offline)
  useEffect(() => {
    let ws;
    let retryTimer;
    let disposed = false;

    const connect = () => {
      ws = new WebSocket('ws://localhost:8000/ws');
      wsRef.current = ws;
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) retryTimer = setTimeout(connect, 3000);
      };
      ws.onerror = () => ws.close();
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'STATE_UPDATE') {
          setBrainState(msg.payload);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      if (ws) ws.close();
    };
  }, []);

  const selectedRoom = brainState.rooms.find((r) => r.id === selectedRoomId);
  const agentsInRoom = brainState.agents.filter((a) => a.current_room === selectedRoomId);

  // Inject prompt into selected room (sends to backend or simulates locally)
  const handleInjectPrompt = (e) => {
    e.preventDefault();
    if (!promptInput.trim()) return;

    if (wsConnected && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'INJECT_PROMPT',
          room_id: selectedRoomId,
          prompt: promptInput,
        })
      );
    } else {
      // Local offline simulation fallback
      setBrainState((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) =>
          r.id === selectedRoomId
            ? {
                ...r,
                artifacts: [
                  ...r.artifacts,
                  {
                    id: `art_${Date.now()}`,
                    title: 'User_Directive.txt',
                    summary: promptInput,
                  },
                ],
              }
            : r
        ),
      }));
    }
    setPromptInput('');
  };

  // Collapse superposition state locally or via WS
  const handleCollapseRoom = (branchName) => {
    if (wsConnected && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'COLLAPSE_ROOM',
          room_id: selectedRoomId,
          branch: branchName,
        })
      );
      return;
    }

    setBrainState((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) =>
        r.id === selectedRoomId
          ? {
              ...r,
              quantum_state: 'collapsed',
              artifacts: [
                ...r.artifacts,
                {
                  id: `art_${Date.now()}`,
                  title: 'Collapsed_Decision.md',
                  summary: `Selected state: ${branchName}`,
                },
              ],
            }
          : r
      ),
    }));
  };

  return (
    <div className="flex h-screen w-screen bg-slate-950 text-slate-100 font-sans overflow-hidden">
      {/* 3D Viewport */}
      <div className="flex-1 relative">
        <div className="absolute top-4 left-4 z-10 flex items-center gap-3 bg-slate-900/90 border border-slate-800 px-3 py-2 rounded-lg text-xs font-mono">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              wsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <span>
            {wsConnected ? 'TELEMETRY: LIVE (WS)' : 'TELEMETRY: LOCAL MOCK'}
          </span>
        </div>

        <Canvas camera={{ position: [0, 2, 11], fov: 50 }}>
          <color attach="background" args={['#020617']} />
          <ambientLight intensity={0.5} />
          <pointLight position={[10, 10, 10]} intensity={1.5} />

          {/* Synaptic Pathways */}
          {brainState.synapses.map((syn) => {
            const start = brainState.rooms.find((r) => r.id === syn.source)?.position;
            const end = brainState.rooms.find((r) => r.id === syn.target)?.position;
            if (!start || !end) return null;
            return (
              <Line
                key={syn.id}
                points={[start, end]}
                color="#38bdf8"
                lineWidth={syn.activity * 2.5}
                transparent
                opacity={0.4}
              />
            );
          })}

          {/* Rooms */}
          {brainState.rooms.map((room) => (
            <QuantumRoom
              key={room.id}
              room={room}
              isSelected={room.id === selectedRoomId}
              onSelect={(r) => setSelectedRoomId(r.id)}
            />
          ))}

          {/* Agents */}
          {brainState.agents.map((agent, idx) => (
            <AgentOrb
              key={agent.id}
              agent={agent}
              rooms={brainState.rooms}
              index={idx}
            />
          ))}

          <OrbitControls enableDamping dampingFactor={0.05} />
        </Canvas>
      </div>

      {/* Step 4: 2D Inspector HUD */}
      <div className="w-96 bg-slate-900 border-l border-slate-800 flex flex-col justify-between p-5 overflow-y-auto">
        {selectedRoom ? (
          <div className="space-y-6">
            <div>
              <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                Room Inspector
              </div>
              <h2 className="text-xl font-bold text-white mt-1">
                {selectedRoom.label}
              </h2>
              <span className="inline-block mt-1 text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400">
                State: {selectedRoom.quantum_state}
              </span>
            </div>

            {/* Quantum Collapse Controls (if in Superposition) */}
            {selectedRoom.quantum_state === 'superposition' && (
              <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-800/60 space-y-2">
                <div className="text-xs font-mono text-rose-300 font-semibold">
                  SUPERPOSITION DETECTED — COLLAPSE STATE:
                </div>
                <div className="flex flex-col gap-2">
                  {selectedRoom.branches?.map((branch) => (
                    <button
                      key={branch}
                      onClick={() => handleCollapseRoom(branch)}
                      className="text-left text-xs bg-rose-900/50 hover:bg-rose-800 text-white px-3 py-2 rounded border border-rose-700 transition"
                    >
                      Commit {branch}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Active Agents in Room */}
            <div>
              <h3 className="text-xs font-mono text-slate-400 uppercase mb-2">
                Active Agents ({agentsInRoom.length})
              </h3>
              {agentsInRoom.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No agents in this room.</p>
              ) : (
                <div className="space-y-2">
                  {agentsInRoom.map((agent) => (
                    <div
                      key={agent.id}
                      className="p-2.5 rounded bg-slate-950 border border-slate-800 text-xs"
                    >
                      <div className="font-bold text-cyan-300">{agent.name}</div>
                      <div className="text-slate-400 mt-1">{agent.thought}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Stored Context Artifacts */}
            <div>
              <h3 className="text-xs font-mono text-slate-400 uppercase mb-2">
                Context Artifacts ({selectedRoom.artifacts.length})
              </h3>
              <div className="space-y-2">
                {selectedRoom.artifacts.map((art) => (
                  <div
                    key={art.id}
                    className="p-3 rounded bg-slate-950 border border-slate-800"
                  >
                    <div className="text-xs font-mono font-semibold text-amber-300">
                      {art.title}
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{art.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* Prompt Injection Form */}
        <form onSubmit={handleInjectPrompt} className="pt-4 border-t border-slate-800">
          <label className="block text-xs font-mono text-slate-400 mb-2">
            INJECT CONTEXT / DIRECTIVE TO ROOM
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="e.g., Audit schema edge cases..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold px-3 py-2 rounded transition"
            >
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
