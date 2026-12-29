import '../session.css';
import { LessonPlayer } from '@/components/learn/lesson-player';

export default async function SessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  return <LessonPlayer sessionId={(await params).sessionId} />;
}
