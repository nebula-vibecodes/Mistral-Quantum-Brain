import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Line, Html, Sphere } from '@react-three/drei';
import * as THREE from 'three';
import initialData from './brain_state.json';

const CORE_ROOM_ID = 'room_core';

function foldedSphereGeometry(radius, detail, bias) {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geometry.attributes.position;
  const vertex = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 1) {
    vertex.fromBufferAttribute(pos, i);
    const normal = vertex.clone().normalize();
    const fold =
      Math.sin(normal.y * 8.2 + normal.x * 3.4 + bias) * 0.065 +
      Math.sin(normal.z * 6.1 - normal.y * 2.4) * 0.042 +
      Math.cos(normal.x * 11.0 + normal.z * 1.7) * (normal.x > -0.12 ? 0.03 : 0.05);
    vertex.addScaledVector(normal, fold * radius);
    pos.setXYZ(i, vertex.x, vertex.y * 0.9, vertex.z * 1.06);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function tractPoints(startArr, endArr, seed) {
  const start = new THREE.Vector3(...startArr);
  const end = new THREE.Vector3(...endArr);
  const mid = start.clone().lerp(end, 0.52);
  const axis = end.clone().sub(start);
  const lateral = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0));
  if (lateral.lengthSq() < 0.0001) lateral.set(1, 0, 0);
  lateral.normalize();
  const bow = 0.42 + (seed % 3) * 0.16;
  mid.addScaledVector(lateral, (seed % 2 === 0 ? 1 : -1) * bow);
  mid.y += 0.22 + (seed % 4) * 0.09;
  return new THREE.QuadraticBezierCurve3(start, mid, end).getPoints(28);
}

function BrainScaffold() {
  const leftShell = useMemo(() => foldedSphereGeometry(1.72, 3, 0.4), []);
  const rightShell = useMemo(() => foldedSphereGeometry(1.8, 3, 1.7), []);

  return (
    <group>
      <mesh geometry={leftShell} position={[-0.62, 0.06, -0.02]} raycast={() => null}>
        <meshBasicMaterial color="#083344" wireframe transparent opacity={0.34} />
      </mesh>
      <mesh geometry={rightShell} position={[0.68, -0.02, 0.06]} rotation={[0.05, -0.12, 0.04]} raycast={() => null}>
        <meshBasicMaterial color="#0e4a5c" wireframe transparent opacity={0.3} />
      </mesh>

      {[-0.06, 0.04].map((x) => (
        <mesh key={x} position={[x, -0.95, -0.2]} rotation={[0.55, 0, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.012, 0.02, 0.55, 6]} />
          <meshBasicMaterial color="#155e75" transparent opacity={0.8} />
        </mesh>
      ))}
    </group>
  );
}

function PortLed({ position }) {
  const ref = useRef();
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame((state) => {
    if (!ref.current) return;
    const on = Math.sin(state.clock.elapsedTime * 3.2 + phase) > -0.2;
    ref.current.material.color.set(on ? '#a5f3fc' : '#155e75');
  });

  return (
    <mesh ref={ref} position={position}>
      <sphereGeometry args={[0.032, 8, 8]} />
      <meshBasicMaterial color="#a5f3fc" />
    </mesh>
  );
}

function CortexRouter({ room, isSelected, onSelect }) {
  const shell = useMemo(() => foldedSphereGeometry(1.12, 4, 0.15), []);
  const chassis = useRef();
  const ports = useMemo(() => {
    const lights = [];
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        lights.push([-0.3 + column * 0.2, 0.22 - row * 0.22, 0.05]);
      }
    }
    return lights;
  }, []);

  useFrame((_, delta) => {
    if (chassis.current) chassis.current.rotation.y += delta * 0.35;
  });

  const select = (event) => {
    event.stopPropagation();
    onSelect(room);
  };

  return (
    <group position={room.position}>
      <mesh geometry={shell} onClick={select}>
        <meshBasicMaterial color={isSelected ? '#e0f2fe' : '#22d3ee'} wireframe />
      </mesh>

      <mesh rotation={[Math.PI / 2, 0.15, 0.08]} raycast={() => null}>
        <torusGeometry args={[1.46, 0.012, 8, 72]} />
        <meshBasicMaterial color="#22d3ee" />
      </mesh>
      <mesh rotation={[Math.PI / 2.35, 0.55, 0.2]} raycast={() => null}>
        <torusGeometry args={[1.32, 0.008, 8, 64]} />
        <meshBasicMaterial color="#f472b6" />
      </mesh>

      <group ref={chassis}>
        {Array.from({ length: 4 }, (_, i) => {
          const angle = (i / 4) * Math.PI * 2;
          return (
            <mesh
              key={angle}
              position={[Math.cos(angle) * 0.34, 0, Math.sin(angle) * 0.34]}
              rotation={[0, -angle, 0]}
              raycast={() => null}
            >
              <boxGeometry args={[0.035, 0.22, 0.1]} />
              <meshBasicMaterial color={i % 2 === 0 ? '#67e8f9' : '#e879f9'} />
            </mesh>
          );
        })}
        <mesh raycast={() => null}>
          <octahedronGeometry args={[0.09, 0]} />
          <meshBasicMaterial color="#ecfeff" />
        </mesh>
      </group>

      <group position={[0.05, 0.02, 1.28]} onClick={select}>
        <mesh>
          <boxGeometry args={[0.92, 0.66, 0.05]} />
          <meshBasicMaterial color="#020617" />
        </mesh>
        <mesh position={[0, 0.34, 0]} raycast={() => null}>
          <boxGeometry args={[0.96, 0.02, 0.02]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>
        <mesh position={[0, -0.34, 0]} raycast={() => null}>
          <boxGeometry args={[0.96, 0.02, 0.02]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>
        {ports.map((position) => (
          <PortLed key={position.join(',')} position={position} />
        ))}
      </group>

      <pointLight color="#22d3ee" intensity={1.6} distance={5} />
      <Html position={[0, 1.55, 0.2]} center>
        <button
          type="button"
          onClick={() => onSelect(room)}
          className={`cursor-pointer px-2 py-1 rounded text-xs font-mono whitespace-nowrap border ${
            isSelected
              ? 'bg-cyan-100 text-slate-950 border-cyan-200 font-bold'
              : 'bg-slate-950/85 text-cyan-100 border-cyan-800'
          }`}
        >
          {room.label}
        </button>
      </Html>
    </group>
  );
}

function VagueRoom({ room, isSelected, onSelect }) {
  const meshRef = useRef();
  const ghostRef = useRef();

  useFrame((state, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.12;
    if (ghostRef.current && room.quantum_state === 'superposition') {
      ghostRef.current.rotation.y -= delta * 0.22;
      ghostRef.current.position.x = Math.sin(state.clock.elapsedTime * 2) * 0.18;
    }
  });

  return (
    <group position={room.position}>
      <mesh
        ref={meshRef}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(room);
        }}
      >
        <icosahedronGeometry args={[0.72, 0]} />
        <meshStandardMaterial
          color={isSelected ? '#ffffff' : room.color}
          wireframe
          emissive={room.color}
          emissiveIntensity={isSelected ? 1.4 : 0.45}
        />
      </mesh>
      {room.quantum_state === 'superposition' && (
        <mesh ref={ghostRef}>
          <icosahedronGeometry args={[0.82, 0]} />
          <meshStandardMaterial color="#fb7185" wireframe transparent opacity={0.4} />
        </mesh>
      )}
      <Html position={[0, 0.82, 0]} center>
        <button
          type="button"
          onClick={() => onSelect(room)}
          className={`cursor-pointer px-2 py-1 rounded text-[10px] font-mono whitespace-nowrap border ${
            isSelected
              ? 'bg-white text-black border-white font-bold'
              : 'bg-slate-950/75 text-slate-300 border-slate-700'
          }`}
        >
          {room.label}
          {room.quantum_state === 'superposition' && (
            <span className="ml-1.5 text-rose-400">[SUPERPOSITION]</span>
          )}
        </button>
      </Html>
    </group>
  );
}

function NeuralTract({ start, end, color, activity, seed, hot }) {
  const points = useMemo(() => tractPoints(start, end, seed), [start, end, seed]);
  const lineRef = useRef();
  const packet = useRef();
  const travel = useRef(seed * 0.17);

  useFrame((_, delta) => {
    if (lineRef.current?.material) {
      lineRef.current.material.dashOffset -= delta * (0.6 + activity);
    }
    travel.current = (travel.current + delta * (0.12 + activity * 0.28)) % 1;
    if (packet.current) {
      const index = Math.min(points.length - 1, Math.floor(travel.current * (points.length - 1)));
      packet.current.position.copy(points[index]);
    }
  });

  return (
    <group>
      <Line
        ref={lineRef}
        points={points}
        color={color}
        lineWidth={hot ? 2.4 : 1 + activity}
        transparent
        opacity={hot ? 0.85 : 0.38}
        dashed
        dashScale={12}
        dashSize={0.35}
        gapSize={0.22}
      />
      <mesh ref={packet}>
        <sphereGeometry args={[0.055, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

function AgentOrb({ agent, rooms, index }) {
  const orbRef = useRef();
  const targetRoom = rooms.find((room) => room.id === agent.current_room);
  const orbit = targetRoom?.id === CORE_ROOM_ID ? 0.42 : 0.34;

  useFrame((state, delta) => {
    if (!orbRef.current || !targetRoom) return;
    const angle = state.clock.elapsedTime * 1.2 + index * 2.1;
    const offset = new THREE.Vector3(
      Math.cos(angle) * orbit,
      Math.sin(angle * 0.8) * orbit * 0.45,
      Math.sin(angle) * orbit
    );
    if (targetRoom.id === CORE_ROOM_ID) offset.y += 0.85;
    const destination = new THREE.Vector3(...targetRoom.position).add(offset);
    orbRef.current.position.lerp(destination, delta * 3);
  });

  return (
    <group ref={orbRef}>
      <Sphere args={[0.09, 12, 12]}>
        <meshStandardMaterial color={agent.color} emissive={agent.color} emissiveIntensity={2.4} />
      </Sphere>
      <Html position={[0, 0.36, 0]} center>
        <div className="bg-black/80 text-[10px] font-mono text-cyan-200 px-1.5 py-0.5 rounded border border-cyan-900 whitespace-nowrap">
          {agent.name}: {agent.status}
        </div>
      </Html>
    </group>
  );
}

function SignalDust() {
  const positions = useMemo(() => {
    const count = 280;
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const radius = 5.5 + Math.random() * 5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      array[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      array[i * 3 + 1] = radius * Math.cos(phi) * 0.72;
      array[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    return array;
  }, []);

  return (
    <points raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#67e8f9" size={0.018} transparent opacity={0.4} sizeAttenuation depthWrite={false} />
    </points>
  );
}

export default function QuantumBrainMVP() {
  const [brainState, setBrainState] = useState(initialData);
  const [selectedRoomId, setSelectedRoomId] = useState(CORE_ROOM_ID);
  const [promptInput, setPromptInput] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef(null);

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
        if (msg.type === 'STATE_UPDATE') setBrainState(msg.payload);
      };
    };

    connect();

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      if (ws) ws.close();
    };
  }, []);

  const selectedRoom = brainState.rooms.find((room) => room.id === selectedRoomId);
  const agentsInRoom = brainState.agents.filter((agent) => agent.current_room === selectedRoomId);

  const handleInjectPrompt = (event) => {
    event.preventDefault();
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
      setBrainState((prev) => ({
        ...prev,
        rooms: prev.rooms.map((room) =>
          room.id === selectedRoomId
            ? {
                ...room,
                artifacts: [
                  ...room.artifacts,
                  {
                    id: `art_${Date.now()}`,
                    title: 'User_Directive.txt',
                    summary: promptInput,
                  },
                ],
              }
            : room
        ),
      }));
    }
    setPromptInput('');
  };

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
      rooms: prev.rooms.map((room) =>
        room.id === selectedRoomId
          ? {
              ...room,
              quantum_state: 'collapsed',
              artifacts: [
                ...room.artifacts,
                {
                  id: `art_${Date.now()}`,
                  title: 'Collapsed_Decision.md',
                  summary: `Selected state: ${branchName}`,
                },
              ],
            }
          : room
      ),
    }));
  };

  return (
    <div className="flex h-screen w-screen bg-[#01040c] text-slate-100 font-sans overflow-hidden">
      <div className="flex-1 relative">
        <div className="absolute top-4 left-4 z-10 flex items-center gap-3 bg-slate-950/90 border border-cyan-900 px-3 py-2 rounded-lg text-xs font-mono">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              wsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <span>
            {wsConnected ? 'TELEMETRY: LIVE (WS)' : 'TELEMETRY: LOCAL MOCK'}
          </span>
        </div>

        <Canvas camera={{ position: [4.4, 1.35, 9.8], fov: 36 }}>
          <color attach="background" args={['#01040c']} />
          <fog attach="fog" args={['#01040c', 9, 22]} />
          <ambientLight intensity={0.25} />
          <pointLight position={[6, 5, 6]} intensity={1.2} color="#e0f2fe" />
          <pointLight position={[-4, -2, -3]} intensity={0.8} color="#e879f9" />

          <SignalDust />
          <BrainScaffold />

          {brainState.synapses.map((synapse, index) => {
            const source = brainState.rooms.find((room) => room.id === synapse.source);
            const target = brainState.rooms.find((room) => room.id === synapse.target);
            if (!source || !target) return null;
            const hot = source.id === selectedRoomId || target.id === selectedRoomId;
            return (
              <NeuralTract
                key={synapse.id}
                start={source.position}
                end={target.position}
                color={target.color}
                activity={synapse.activity}
                seed={index + 1}
                hot={hot}
              />
            );
          })}

          {brainState.rooms.map((room) =>
            room.id === CORE_ROOM_ID ? (
              <CortexRouter
                key={room.id}
                room={room}
                isSelected={room.id === selectedRoomId}
                onSelect={(next) => setSelectedRoomId(next.id)}
              />
            ) : (
              <VagueRoom
                key={room.id}
                room={room}
                isSelected={room.id === selectedRoomId}
                onSelect={(next) => setSelectedRoomId(next.id)}
              />
            )
          )}

          {brainState.agents.map((agent, index) => (
            <AgentOrb key={agent.id} agent={agent} rooms={brainState.rooms} index={index} />
          ))}

          <OrbitControls enableDamping dampingFactor={0.05} target={[0.1, 0.1, 0]} />
        </Canvas>
      </div>

      <div className="w-96 bg-slate-950 border-l border-cyan-950 flex flex-col justify-between p-5 overflow-y-auto">
        {selectedRoom ? (
          <div className="space-y-6">
            <div>
              <div className="text-xs font-mono text-cyan-700 uppercase tracking-wider">
                Room Inspector
              </div>
              <h2 className="text-xl font-bold text-white mt-1">{selectedRoom.label}</h2>
              {selectedRoom.anatomy && (
                <p className="text-xs text-slate-400 mt-1">{selectedRoom.anatomy}</p>
              )}
              <span className="inline-block mt-2 text-xs font-mono px-2 py-0.5 rounded bg-slate-900 text-cyan-300 border border-cyan-900">
                State: {selectedRoom.quantum_state}
              </span>
            </div>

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

            <div>
              <h3 className="text-xs font-mono text-slate-400 uppercase mb-2">
                Active Agents ({agentsInRoom.length})
              </h3>
              {agentsInRoom.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No agents in this room.</p>
              ) : (
                <div className="space-y-2">
                  {agentsInRoom.map((agent) => (
                    <div key={agent.id} className="p-2.5 rounded bg-slate-950 border border-slate-800 text-xs">
                      <div className="font-bold text-cyan-300">{agent.name}</div>
                      <div className="text-slate-400 mt-1">{agent.thought}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-mono text-slate-400 uppercase mb-2">
                Context Artifacts ({selectedRoom.artifacts.length})
              </h3>
              <div className="space-y-2">
                {selectedRoom.artifacts.map((art) => (
                  <div key={art.id} className="p-3 rounded bg-slate-950 border border-slate-800">
                    <div className="text-xs font-mono font-semibold text-amber-300">{art.title}</div>
                    <p className="text-xs text-slate-300 mt-1">{art.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleInjectPrompt} className="pt-4 border-t border-slate-800">
          <label className="block text-xs font-mono text-slate-400 mb-2">
            INJECT CONTEXT / DIRECTIVE TO ROOM
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={promptInput}
              onChange={(event) => setPromptInput(event.target.value)}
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
