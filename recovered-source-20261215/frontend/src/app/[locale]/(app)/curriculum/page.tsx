import { Conversation } from '@/components/curriculum/conversation';
import { TopicPractice } from '@/components/curriculum/topic-practice';
import { sampleUnits } from '@/features/curriculum/seed';
import { corpusPreviewForRequest } from '@/features/curriculum/preview-corpus-request';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';

export const dynamic = 'force-dynamic';

export default async function CurriculumPage({ params }: { params: Promise<{ locale: AppLocale }> }) {
  const [{ locale }, showCorpus] = await Promise.all([params, corpusPreviewForRequest()]);
  const vi = locale === 'vi';
  const units = sampleUnits();
  return <div className="stack-large">
    <div>
      <Link href="/learn" prefetch={false} className="text-link action-link">
        {vi ? 'Quay lại lộ trình' : 'Back to course'}
      </Link>
      <h1>{vi ? 'Luyện theo chủ đề' : 'Topic practice'}</h1>
    </div>
    {units.length > 0 && <>
      <p className="muted small">{vi
        ? 'Bài mẫu chưa được người bản ngữ kiểm chứng. Lượt thử không lưu tiến độ hay cộng XP.'
        : 'This sample has not been verified by native speakers. Practice does not save progress or award XP.'}</p>
      <Conversation units={units} locale={locale} />
      <section className="stack">
        <h2>{vi ? 'Luyện từ và câu' : 'Words and sentences'}</h2>
        <p>{vi
          ? 'Nhớ nghĩa trước khi lật thẻ. Cuối lượt, bạn sẽ dịch ngược những thẻ cần ôn và một thẻ mỗi chủ đề.'
          : 'Recall each meaning before revealing it. Then translate your marked cards and one card per topic in reverse.'}</p>
      </section>
    </>}
    <TopicPractice units={units} locale={locale} />
    {showCorpus && <section className="panel stack">
      <h2>{vi ? 'Tự luyện từ và câu' : 'Practise new words and sentences'}</h2>
      <p>{vi
        ? 'Duyệt kho theo chủ đề hoặc ngôn ngữ. Những mục này chưa được biên tập thành bài học.'
        : 'Browse by topic or language. These entries have not been edited into lessons.'}</p>
      <Link href="/corpus" prefetch={false} className="text-link action-link">
        {vi ? 'Mở kho từ và câu' : 'Open the word and sentence collection'}
      </Link>
    </section>}
  </div>;
}
