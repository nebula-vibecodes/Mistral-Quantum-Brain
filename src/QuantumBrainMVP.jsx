import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Line, Html, Sphere } from '@react-three/drei';
import * as THREE from 'three';
import initialData from './brain_state.json';
import {
  APP_NAME,
  ROOM_HELP,
  agentStatusLabel,
  branchButtonLabel,
  branchValue,
  connectionLabel,
  friendlyArtifactTitle,
  roomNeedsChoice,
  roomStatusLabel,
} from './simpleCopy';
import {
  browserAiStatusCopy,
  buildBrainContext,
  createBrainSession,
  probeBrowserAi,
  promptBrainSession,
} from './browserAi';

const CORE_ROOM_ID = 'room_core';
const WELCOME_KEY = 'workflow-map-welcome-dismissed';

function WelcomeCard({ onDismiss }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-200 space-y-2">
      <p className="font-semibold text-white">New here? Start in 30 seconds</p>
      <ol className="list-decimal list-inside space-y-1 text-slate-300 text-xs leading-relaxed">
        <li>Pick an area below, or click a shape in the map.</li>
        <li>Read what is saved there and which helpers are active.</li>
        <li>Type a plain request at the bottom and hit Send.</li>
      </ol>
      <p className="text-xs text-slate-400">Drag the map to rotate. No code or setup required.</p>
      <button
        type="button"
        onClick={onDismiss}
        className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
      >
        Got it — hide this
      </button>
    </div>
  );
}

function RoomPicker({ rooms, selectedRoomId, onSelect }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-400">Jump to an area</p>
      <div className="flex flex-col gap-1.5">
        {rooms.map((room) => {
          const selected = room.id === selectedRoomId;
          const choice = roomNeedsChoice(room);
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => onSelect(room.id)}
              className={`text-left rounded-lg px-3 py-2 text-sm border transition ${
                selected
                  ? 'bg-cyan-950/50 border-cyan-700 text-white'
                  : 'bg-slate-900/40 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <span className="font-medium">{room.label}</span>
              {choice && (
                <span className="ml-2 text-[11px] text-amber-300 font-normal">Needs your choice</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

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
          className={`cursor-pointer px-2 py-1 rounded text-[11px] whitespace-nowrap border ${
            isSelected
              ? 'bg-cyan-100 text-slate-950 border-cyan-200 font-bold'
              : 'bg-slate-950/85 text-cyan-100 border-cyan-800'
          }`}
        >
          {room.shortLabel || room.label}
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
          className={`cursor-pointer px-2 py-1 rounded text-[11px] whitespace-nowrap border ${
            isSelected
              ? 'bg-white text-black border-white font-bold'
              : 'bg-slate-950/75 text-slate-300 border-slate-700'
          }`}
        >
          {room.shortLabel || room.label}
          {roomNeedsChoice(room) && (
            <span className="ml-1 text-amber-300 text-[10px]">· choice</span>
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
        <div className="bg-black/85 text-[10px] text-cyan-100 px-2 py-0.5 rounded-md border border-slate-700 whitespace-nowrap">
          {agent.name}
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
  const [showWelcome, setShowWelcome] = useState(
    () => typeof window !== 'undefined' && !window.localStorage.getItem(WELCOME_KEY)
  );
  const [browserAiStatus, setBrowserAiStatus] = useState('unsupported');
  const [aiDownloadPct, setAiDownloadPct] = useState(null);
  const [localAiBusy, setLocalAiBusy] = useState(false);
  const [localAiError, setLocalAiError] = useState('');
  const wsRef = useRef(null);
  const browserSessionRef = useRef(null);

  const dismissWelcome = () => {
    window.localStorage.setItem(WELCOME_KEY, '1');
    setShowWelcome(false);
  };

  const connection = connectionLabel(wsConnected);
  const browserAi = browserAiStatusCopy(browserAiStatus);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await probeBrowserAi();
      if (!cancelled) setBrowserAiStatus(status);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
                    title: 'Injected_Directive.md',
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

  const appendLocalSuggestion = (roomId, question, answer) => {
    setBrainState((prev) => ({
      ...prev,
      rooms: prev.rooms.map((room) =>
        room.id === roomId
          ? {
              ...room,
              artifacts: [
                ...room.artifacts,
                {
                  id: `art_${Date.now()}`,
                  title: 'Local_AI_Suggestion.md',
                  summary: question ? `Q: ${question}\n\n${answer}` : answer,
                },
              ],
            }
          : room
      ),
      agents: prev.agents.map((agent) =>
        agent.current_room === roomId
          ? { ...agent, thought: 'Shared a suggestion from this device.' }
          : agent
      ),
    }));
  };

  const handleLocalAsk = async () => {
    const question = promptInput.trim() || 'What should I focus on next in this area?';
    if (!browserAi.canAsk || localAiBusy) return;

    setLocalAiBusy(true);
    setLocalAiError('');
    setAiDownloadPct(null);

    try {
      if (!browserSessionRef.current) {
        browserSessionRef.current = await createBrainSession((loaded) => {
          setAiDownloadPct(Math.round(loaded * 100));
        });
        const status = await probeBrowserAi();
        setBrowserAiStatus(status);
      }

      const contextText = buildBrainContext(brainState, selectedRoomId);
      const answer = await promptBrainSession(browserSessionRef.current, contextText, question);
      appendLocalSuggestion(selectedRoomId, question, answer.trim());
      setPromptInput('');
    } catch (err) {
      setLocalAiError(
        err instanceof Error ? err.message : 'Could not run on-device AI. Try Save note instead.'
      );
      browserSessionRef.current = null;
    } finally {
      setLocalAiBusy(false);
      setAiDownloadPct(null);
    }
  };

  const handleCollapseRoom = (branchKey) => {
    const room = brainState.rooms.find((r) => r.id === selectedRoomId);
    const branchEntry = room?.branches?.find((b) => branchValue(b) === branchKey);
    const choiceLabel = branchEntry ? branchButtonLabel(branchEntry) : branchKey;

    if (wsConnected && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'COLLAPSE_ROOM',
          room_id: selectedRoomId,
          branch: branchKey,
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
              branches: [],
              artifacts: [
                ...r.artifacts,
                {
                  id: `art_${Date.now()}`,
                  title: 'Collapsed_Decision.md',
                  summary: `You chose: ${choiceLabel}`,
                },
              ],
            }
          : r
      ),
    }));
  };

  return (
    <div className="flex h-screen w-screen bg-[#01040c] text-slate-100 font-sans overflow-hidden">
      <div className="flex-1 relative">
        <div className="absolute top-4 left-4 z-10 max-w-xs bg-slate-950/90 border border-slate-800 px-3 py-2 rounded-lg text-xs text-slate-200">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                wsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span className="font-medium">{connection.title}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 leading-snug">{connection.detail}</p>
        </div>

        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center text-[11px] text-slate-500 bg-slate-950/60 px-3 py-1 rounded-full border border-slate-800/80">
          Click a bubble to see what is inside · drag to rotate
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

      <div className="w-[22rem] sm:w-96 bg-slate-950 border-l border-slate-800 flex flex-col p-5 overflow-y-auto gap-5">
        <header>
          <h1 className="text-lg font-semibold text-white">{APP_NAME}</h1>
          <p className="text-xs text-slate-400 mt-0.5">See where your AI helpers are focusing.</p>
        </header>

        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            browserAi.canAsk
              ? 'border-violet-800/60 bg-violet-950/30 text-violet-100'
              : 'border-slate-800 bg-slate-900/40 text-slate-400'
          }`}
        >
          <p className="font-medium">{browserAi.title}</p>
          <p className="mt-1 leading-snug text-[11px] opacity-90">{browserAi.detail}</p>
          {aiDownloadPct != null && (
            <p className="mt-1 text-[11px]">Downloading model… {aiDownloadPct}%</p>
          )}
        </div>

        {showWelcome && <WelcomeCard onDismiss={dismissWelcome} />}

        <RoomPicker rooms={brainState.rooms} selectedRoomId={selectedRoomId} onSelect={setSelectedRoomId} />

        {selectedRoom ? (
          <div className="space-y-5 border-t border-slate-800 pt-5">
            <div>
              <h2 className="text-xl font-semibold text-white">{selectedRoom.label}</h2>
              {selectedRoom.subtitle && (
                <p className="text-sm text-slate-400 mt-0.5">{selectedRoom.subtitle}</p>
              )}
              <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                {ROOM_HELP[selectedRoom.id] ?? 'Notes and activity for this part of your workflow.'}
              </p>
              <span
                className={`inline-block mt-3 text-xs px-2.5 py-1 rounded-full ${
                  roomNeedsChoice(selectedRoom)
                    ? 'bg-amber-950/60 text-amber-200 border border-amber-800/50'
                    : 'bg-slate-900 text-slate-300 border border-slate-800'
                }`}
              >
                {roomStatusLabel(selectedRoom)}
              </span>
            </div>

            {roomNeedsChoice(selectedRoom) && (
              <div className="p-4 rounded-xl bg-amber-950/25 border border-amber-800/40 space-y-3">
                <p className="text-sm font-medium text-amber-100">Two options are open. Pick one:</p>
                <div className="flex flex-col gap-2">
                  {selectedRoom.branches?.map((branch) => {
                    const key = branchValue(branch);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleCollapseRoom(key)}
                        className="text-left text-sm bg-slate-900/80 hover:bg-slate-800 text-white px-3 py-2.5 rounded-lg border border-slate-700 transition"
                      >
                        {branchButtonLabel(branch)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-sm font-medium text-slate-200 mb-2">
                Helpers here ({agentsInRoom.length})
              </h3>
              {agentsInRoom.length === 0 ? (
                <p className="text-sm text-slate-500">Nobody here right now.</p>
              ) : (
                <div className="space-y-2">
                  {agentsInRoom.map((agent) => (
                    <div key={agent.id} className="p-3 rounded-lg bg-slate-900/50 border border-slate-800 text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-cyan-200">{agent.name}</span>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {agentStatusLabel(agent.status)}
                        </span>
                      </div>
                      <p className="text-slate-400 mt-1 text-xs leading-relaxed">{agent.thought}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-medium text-slate-200 mb-2">
                Saved here ({selectedRoom.artifacts.length})
              </h3>
              <div className="space-y-2">
                {selectedRoom.artifacts.map((art) => (
                  <div key={art.id} className="p-3 rounded-lg bg-slate-900/50 border border-slate-800">
                    <div className="text-sm font-medium text-amber-200/90">
                      {friendlyArtifactTitle(art.title)}
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">{art.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleInjectPrompt} className="mt-auto pt-4 border-t border-slate-800">
          <label className="block text-sm font-medium text-slate-200 mb-1">
            Ask something for this area
          </label>
          <p className="text-[11px] text-slate-500 mb-2 leading-snug">
            Write like you would to a coworker. Example: &ldquo;Summarize my notes&rdquo; or &ldquo;Pick the
            simpler option.&rdquo;
          </p>
          <div className="flex flex-col gap-2">
            <input
              type="text"
              value={promptInput}
              onChange={(event) => setPromptInput(event.target.value)}
              placeholder="What should happen next?"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-600"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition"
              >
                Save note
              </button>
              <button
                type="button"
                disabled={!browserAi.canAsk || localAiBusy}
                onClick={handleLocalAsk}
                className="bg-violet-700 hover:bg-violet-600 disabled:opacity-40 disabled:hover:bg-violet-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition"
              >
                {localAiBusy ? 'Thinking on device…' : 'Ask on this device'}
              </button>
            </div>
            {localAiError && (
              <p className="text-[11px] text-rose-300 leading-snug">{localAiError}</p>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
