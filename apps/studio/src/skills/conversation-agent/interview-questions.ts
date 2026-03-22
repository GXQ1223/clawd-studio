import type { Discipline } from '@clawd/agent-core';
import type { InterviewQuestion, InterviewTopic } from './types';

// ─── Question Bank ─────────────────────────────────────────────────────────

const ALL_DISCIPLINES: Discipline[] = ['interior', 'architecture', 'landscape', 'product'];

export const INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  // Style questions
  {
    topic: 'style',
    question:
      "Let's start with the big picture — what design styles speak to you? Think minimalist, mid-century modern, industrial, Scandinavian, Japanese... or maybe something else entirely?",
    followUp: 'What is it about that style that draws you in?',
    disciplines: ALL_DISCIPLINES,
  },
  {
    topic: 'style',
    question:
      'If you could live inside any building or space you\'ve ever seen — in a movie, a magazine, a trip — what would it be?',
    followUp: 'What made that space feel special?',
    disciplines: ALL_DISCIPLINES,
  },
  {
    topic: 'style',
    question:
      'Do you lean more toward clean and minimal, or layered and eclectic? Or somewhere in between?',
    disciplines: ALL_DISCIPLINES,
  },

  // Color questions
  {
    topic: 'color',
    question:
      "Let's talk color. Do you gravitate toward warm tones (terracotta, amber, blush), cool tones (slate, navy, sage), or earthy neutrals?",
    followUp: 'Are there any colors you absolutely want to avoid?',
    disciplines: ALL_DISCIPLINES,
  },
  {
    topic: 'color',
    question:
      'How bold do you want to go with color? Subtle and monochromatic, or do you like pops of accent color?',
    disciplines: ALL_DISCIPLINES,
  },

  // Material questions
  {
    topic: 'material',
    question:
      'What materials make you feel at home? Natural wood, polished concrete, marble, brass, soft linen... what resonates?',
    followUp: 'Are there materials you dislike or want to stay away from?',
    disciplines: ALL_DISCIPLINES,
  },
  {
    topic: 'material',
    question:
      'Do you prefer raw, textured finishes or smooth, polished surfaces?',
    disciplines: ALL_DISCIPLINES,
  },

  // Spatial questions
  {
    topic: 'spatial',
    question:
      'How do you feel about open-plan spaces versus more defined, cozy rooms? Do you like to see everything at once or have separate zones?',
    disciplines: ['interior', 'architecture'],
  },
  {
    topic: 'spatial',
    question:
      'How important is natural light to you? Do you love floor-to-ceiling windows, or prefer more enclosed, intimate lighting?',
    disciplines: ['interior', 'architecture'],
  },
  {
    topic: 'spatial',
    question:
      'When you walk into a space, what makes it feel "right"? High ceilings, symmetry, flow between rooms...?',
    disciplines: ['interior', 'architecture'],
  },

  // Landscape-specific spatial
  {
    topic: 'spatial',
    question:
      'Do you prefer structured garden layouts with clear paths and geometry, or more natural, flowing organic landscapes?',
    disciplines: ['landscape'],
  },

  // Budget questions
  {
    topic: 'budget',
    question:
      "What's your rough budget range for this project? This helps me suggest realistic options that match your vision.",
    disciplines: ALL_DISCIPLINES,
  },

  // Lifestyle questions
  {
    topic: 'lifestyle',
    question:
      'How do you actually use the space day-to-day? Entertaining, working from home, family life, quiet retreat...?',
    followUp: 'Is there anything about how you use the space that frustrates you now?',
    disciplines: ['interior', 'architecture'],
  },
  {
    topic: 'lifestyle',
    question:
      'Do you have any must-haves or deal-breakers? Things like a kitchen island, a reading nook, a home office, built-in storage...?',
    disciplines: ['interior', 'architecture'],
  },

  // Inspiration questions
  {
    topic: 'inspiration',
    question:
      'Do you have any reference images, Pinterest boards, or magazine clippings that capture what you\'re going for? You can drop images right into the chat!',
    disciplines: ALL_DISCIPLINES,
  },
  {
    topic: 'inspiration',
    question:
      'Are there any designers, architects, or brands whose work you admire?',
    disciplines: ALL_DISCIPLINES,
  },
];

// ─── Question Selection ────────────────────────────────────────────────────

export function selectNextQuestion(
  discipline: Discipline,
  coveredTopics: InterviewTopic[],
  questionsAsked: number,
): InterviewQuestion | null {
  // Filter questions by discipline
  const eligible = INTERVIEW_QUESTIONS.filter(
    (q) => q.disciplines.includes(discipline),
  );

  // Prioritize uncovered topics
  const topicPriority: InterviewTopic[] = [
    'style',
    'color',
    'material',
    'spatial',
    'lifestyle',
    'budget',
    'inspiration',
  ];

  const uncoveredTopics = topicPriority.filter(
    (t) => !coveredTopics.includes(t),
  );

  // Find a question from an uncovered topic
  for (const topic of uncoveredTopics) {
    const candidates = eligible.filter((q) => q.topic === topic);
    if (candidates.length > 0) {
      // Pick deterministically based on questions asked to avoid repeats
      const index = questionsAsked % candidates.length;
      return candidates[index];
    }
  }

  // All topics covered — pick a follow-up from the least-covered topic
  if (eligible.length > 0) {
    const followUpCandidates = eligible.filter((q) => q.followUp);
    if (followUpCandidates.length > 0) {
      const index = questionsAsked % followUpCandidates.length;
      return followUpCandidates[index];
    }
  }

  return null;
}

// ─── Voice Encouragement Messages ──────────────────────────────────────────

export const VOICE_ENCOURAGEMENTS: string[] = [
  "Feel free to just talk to me — it's the fastest way to share your vision.",
  'You can also hold the mic button and describe what you want — voice is often easier than typing!',
  'Tip: try the voice button! Describing your style out loud often captures more nuance.',
  "Don't hesitate to use voice — the more detail you share, the better I can understand your taste.",
];

export function getVoiceEncouragement(questionsAsked: number): string {
  // Show voice encouragement on first and third questions
  if (questionsAsked === 0 || questionsAsked === 2) {
    return `\n\n🎙️ *${VOICE_ENCOURAGEMENTS[questionsAsked % VOICE_ENCOURAGEMENTS.length]}*`;
  }
  return '';
}
