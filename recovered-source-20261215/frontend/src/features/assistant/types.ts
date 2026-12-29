export const maxQuestionLength = 300;

export type AssistantMode = 'ask' | 'coach' | 'quiz';
export type YumiPose = 'wave' | 'listen' | 'curious' | 'proud';

export type AssistantSource = {
  id: string;
  title: string;
  href: string;
  external?: boolean;
};

export type LinkedConceptPart = {
  id: string;
  bi: string;
  vi: string;
  en?: string;
  pos?: string;
};

export type DictionaryMatch = {
  id: string;
  bi: string;
  vi: string;
  en?: string;
  kind?: 'word' | 'phrase' | 'sentence';
  pos?: string;
  biVariants?: string[];
  viVariants?: string[];
  biAudioUrl?: string;
  viAudioUrl?: string;
  linkedParts?: LinkedConceptPart[];
};

export type CompoundPartMatch = {
  word: string;
  meaning: string;
};

export type CompoundMatch = {
  word: string;
  meaning: string;
  meaningVi: string;
  meaningEn: string;
  parts: CompoundPartMatch[];
  explanation: string;
  source: `23-${number}`;
  sourceUrl: string;
};

export type AssistantReply =
  | { status: 'invalid' | 'no-match' | 'unavailable' }
  | { status: 'guide'; mode: 'keyword' | 'model'; answer: string; sources: AssistantSource[] }
  | { status: 'dictionary'; mode: 'keyword'; matches: DictionaryMatch[]; sources: AssistantSource[] }
  | { status: 'compound'; mode: 'keyword'; match: CompoundMatch; sources: AssistantSource[] };
