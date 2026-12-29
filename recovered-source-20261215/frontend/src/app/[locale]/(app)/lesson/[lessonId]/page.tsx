import '../lesson-preview.css';
import { LessonPreview } from '@/components/learn/lesson-preview';

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  return <LessonPreview lessonId={(await params).lessonId} />;
}
