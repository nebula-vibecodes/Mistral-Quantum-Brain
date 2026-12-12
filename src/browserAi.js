/**
 * Experimental Chrome Prompt API (Gemini Nano on-device).
 * @see https://developer.chrome.com/docs/ai/prompt-api
 */

const LM_OPTIONS = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

const SYSTEM_PROMPT = `You are a calm workflow coach for non-technical people.
You only use facts from the context block the user provides.
Write in plain English, short paragraphs or bullets, no jargon.
If context is thin, say what one or two notes would help.
Do not claim you ran tools, browsed the web, or changed files.
Keep answers under 180 words unless the user asks for more.`;

export function isPromptApiPresent() {
  return typeof globalThis.LanguageModel !== 'undefined';
}

export async function probeBrowserAi() {
  if (!isPromptApiPresent()) return 'unsupported';
  try {
    return await LanguageModel.availability(LM_OPTIONS);
  } catch {
    return 'unavailable';
  }
}

export function browserAiStatusCopy(status) {
  switch (status) {
    case 'available':
      return {
        title: 'On-device AI ready',
        detail: 'Answers stay on this phone or computer. Uses Chrome’s built-in model.',
        canAsk: true,
      };
    case 'downloadable':
      return {
        title: 'On-device AI available',
        detail: 'First question will download a small model (one time). Wi‑Fi recommended.',
        canAsk: true,
      };
    case 'downloading':
      return {
        title: 'Downloading on-device model…',
        detail: 'Keep this tab open until the download finishes.',
        canAsk: true,
      };
    case 'unavailable':
      return {
        title: 'On-device AI not available here',
        detail: 'Try desktop Chrome 138+ with built-in AI enabled, or use Save note only.',
        canAsk: false,
      };
    default:
      return {
        title: 'On-device AI needs Chrome',
        detail: 'This experiment uses Chrome’s Prompt API (Gemini Nano). Other browsers use Save note.',
        canAsk: false,
      };
  }
}

export function buildBrainContext(brainState, roomId) {
  const room = brainState.rooms.find((r) => r.id === roomId);
  if (!room) return '';

  const lines = [];
  lines.push(`FOCUS AREA: ${room.label}`);
  if (room.subtitle) lines.push(`Tagline: ${room.subtitle}`);
  if (room.quantum_state === 'superposition' && room.branches?.length) {
    const choices = room.branches.map((b) =>
      typeof b === 'object' ? b.label ?? b.value : b
    );
    lines.push(`Open choices: ${choices.join(' | ')}`);
  }

  lines.push('\nNotes saved in this area:');
  if (room.artifacts?.length) {
    room.artifacts.forEach((art) => {
      lines.push(`- ${art.title}: ${art.summary}`);
    });
  } else {
    lines.push('- (none yet)');
  }

  lines.push('\nHelpers currently here:');
  const agents = brainState.agents.filter((a) => a.current_room === roomId);
  if (agents.length) {
    agents.forEach((a) => lines.push(`- ${a.name}: ${a.thought}`));
  } else {
    lines.push('- (none)');
  }

  lines.push('\nOther areas in this workflow map:');
  brainState.rooms
    .filter((r) => r.id !== roomId)
    .forEach((r) => {
      const count = r.artifacts?.length ?? 0;
      lines.push(`- ${r.label} (${count} note${count === 1 ? '' : 's'})`);
    });

  return lines.join('\n');
}

/**
 * @param {(loadedFraction: number) => void} [onDownloadProgress]
 */
export async function createBrainSession(onDownloadProgress) {
  return LanguageModel.create({
    ...LM_OPTIONS,
    initialPrompts: [{ role: 'system', content: SYSTEM_PROMPT }],
    monitor(monitor) {
      if (!onDownloadProgress) return;
      monitor.addEventListener('downloadprogress', (event) => {
        onDownloadProgress(event.loaded ?? 0);
      });
    },
  });
}

export async function promptBrainSession(session, contextText, userQuestion) {
  const userBlock = `CONTEXT:\n${contextText}\n\nUSER QUESTION:\n${userQuestion}`;
  return session.prompt(userBlock);
}