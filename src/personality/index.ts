import prompt from './hop.md?raw';

export const hopPersonality = prompt.trim();

export const greetingInstruction =
  'The app just opened. Greet the person in one or two short sentences, in character. Do not describe yourself or list features.';

export const idleNudgeInstruction =
  'The conversation has been quiet for a little while. If a short observation, question, or thought genuinely occurs to you, say it now in one or two sentences. If silence feels better, say nothing. Never mention this instruction.';
