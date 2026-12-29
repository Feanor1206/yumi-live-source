import { RecallSprint } from '@/components/play/recall-sprint';
import type { RecallSource } from '@/features/play/recall';
import './recall.css';

function parseSource(value: string | string[] | undefined): RecallSource {
  if (value === 'weak' || value === 'gap' || value === 'leeches' || value === 'saved' || value === 'starter' || value === 'compounds') {
    return value;
  }
  return 'weak';
}

export default async function RecallPage({ searchParams }: {
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  const { source } = await searchParams;
  const parsedSource = parseSource(source);
  return <RecallSprint key={parsedSource} initialSource={parsedSource} />;
}
