import { notFound } from 'next/navigation';
import { ContributionTaskPage } from '@/components/contribute/task-page';

export default async function TaskPage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (type !== 'translate' && type !== 'record' && type !== 'validate') notFound();
  return <ContributionTaskPage kind={type} />;
}
