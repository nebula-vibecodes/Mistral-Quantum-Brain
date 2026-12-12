/** Plain-language labels for non-technical users. Room `id` keys stay stable for the server. */

export const APP_NAME = 'Workflow Map';

export const ROOM_HELP = {
  room_core:
    'This is home base. Your AI helpers meet here to decide what to work on next and where to send it.',
  room_sandbox:
    'A safe place to try ideas. When two approaches are still open, pick the one you want to keep.',
  room_memory:
    'Background information lives here: goals, notes, and anything the helpers should remember.',
  room_parietal:
    'The overview slot—how tasks connect, what matters most, and what to focus on right now.',
  room_occipital:
    'New stuff lands here: questions, requests, and input waiting to be sorted.',
  room_cerebellum:
    'Polish and small fixes—tweaks after something runs so the workflow stays smooth.',
};

export function roomNeedsChoice(room) {
  return room?.quantum_state === 'superposition';
}

export function roomStatusLabel(room) {
  if (!room) return '';
  return roomNeedsChoice(room) ? 'Needs your choice' : 'Ready';
}

export function connectionLabel(live) {
  return live
    ? { title: 'Live updates on', detail: 'Changes stay in sync while this page is open.' }
    : { title: 'Working offline', detail: 'Everything still works; changes save in this browser tab.' };
}

const AGENT_LABELS = {
  routing: 'Organizing',
  branching: 'Comparing options',
  idle: 'Standing by',
};

export function agentStatusLabel(status) {
  return AGENT_LABELS[status] ?? 'Working';
}

export function friendlyArtifactTitle(title) {
  if (!title) return 'Note';
  const map = {
    'System_Prompt.md': 'How helpers should behave',
    'Task_Queue.json': 'Up next',
    'Project_Spec.md': 'Project overview',
    'Draft_Server.py': 'Draft work in progress',
    'Attention_Map.json': 'Current focus',
    'Ingress_Buffer.log': 'New items waiting',
    'Motor_Corrections.md': 'Recent tweaks',
    'User_Directive.txt': 'Your message',
    'Injected_Directive.md': 'Your message',
    'Collapsed_Decision.md': 'Choice you made',
    'Local_AI_Suggestion.md': 'Suggestion from this device',
  };
  return map[title] ?? title.replace(/_/g, ' ').replace(/\.(md|json|txt|py|log)$/i, '');
}

export function branchButtonLabel(branch) {
  if (typeof branch === 'object' && branch?.label) return branch.label;
  return String(branch);
}

export function branchValue(branch) {
  if (typeof branch === 'object' && branch?.value != null) return branch.value;
  return String(branch);
}