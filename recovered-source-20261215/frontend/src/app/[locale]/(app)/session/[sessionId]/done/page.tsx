import { SessionResult } from '@/components/learn/session-result';

export default async function SessionResultPage({ params }: { params: Promise<{ sessionId: string }> }) {
  return <SessionResult sessionId={(await params).sessionId} />;
}
