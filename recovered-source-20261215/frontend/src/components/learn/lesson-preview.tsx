'use client';

import dynamic from 'next/dynamic';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Markdown from 'react-markdown';
import { localized, useLearningPath, useLesson, useStartSession, type Course, type Lesson } from '@/features/learn/hooks';
import { completedLessonIds, lessonStates } from '@/features/learn/unlocks';
import { buildPretestQuestions } from '@/features/learn/pretest';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import { Link, useRouter } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { ArrowLeftIcon, ChatIcon, VolumeIcon } from '@/components/ui/icons';
import { YumiArtHeader } from '@/components/yumi/art';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';

const LessonPretestPanel = dynamic(
  () => import('./lesson-pretest-panel').then((module) => module.LessonPretestPanel),
  { loading: () => <Loading /> },
);

export function LessonPreview({ lessonId }: { lessonId: string }) {
  const locale = useLocale();
  const t = useTranslations('learn');
  const player = useTranslations('player');
  const common = useTranslations('common');
  const lesson = useLesson(lessonId);
  const detail = lesson.data;
  // A saved link may point to a different course from the one currently active.
  // Use the published path and the learner's progress for this lesson's course.
  const { path, completions } = useLearningPath(detail?.id === lessonId ? detail.course_id : null);
  const back = (
    <Link href="/learn" className="text-link action-link lesson-back-link" prefetch={false}>
      <ArrowLeftIcon className="lesson-back-icon" />
      <span>{player('backToPath')}</span>
    </Link>
  );

  function refresh() {
    void lesson.refetch();
    if (detail?.course_id) {
      void path.refetch();
      void completions.refetch();
    }
  }

  function unavailable(error?: unknown) {
    return <section className="narrow stack" data-lesson-gate="unavailable">
      <div>{back}</div>
      <LoadError error={error} retry={refresh} />
    </section>;
  }

  if (lesson.isError || path.isError || completions.isError) {
    return unavailable(lesson.error ?? path.error ?? completions.error);
  }
  if (!detail) return <Loading variant="list" />;
  if (detail.id !== lessonId || !detail.course_id || !detail.unit_id) return unavailable();
  if (!path.data || !completions.data) return <Loading variant="list" />;

  const { course, units } = path.data;
  if (course?.id !== detail.course_id || !Array.isArray(units) || !Array.isArray(completions.data)) {
    return unavailable();
  }
  if (units.some((unit) => !unit?.id || !Number.isInteger(unit.position) || !Array.isArray(unit.lessons) ||
    unit.lessons.some((item) => !item?.id || !Number.isInteger(item.position)))) return unavailable();
  const unit = units.find((item) => item.id === detail.unit_id);
  if (!unit?.lessons.some((item) => item.id === detail.id)) return unavailable();

  // This gate coordinates the UI; session authorization still belongs to the API.
  const states = lessonStates(units, completedLessonIds(completions.data));
  const lessons = units.flatMap((item) => item.lessons);
  if (states.size !== lessons.length) return unavailable();
  const status = states.get(detail.id);
  if (status === 'locked') {
    const next = lessons.find((item) => states.get(item.id) === 'available');
    return <section className="narrow stack-large" data-lesson-gate="locked">
      <div>{back}</div>
      <div className="panel stack">
        <div><span className="yumi-badge-locked">{t('locked')}</span></div>
        <h1>{localized(detail.title, locale)}</h1>
        <p>{locale === 'vi'
          ? 'Hãy hoàn thành các bài trước trong lộ trình để mở bài này.'
          : 'Complete the earlier lessons in this course to unlock this one.'}</p>
        <div className="line">
          {next && <Button asChild>
            <Link href={`/lesson/${next.id}`} prefetch={false}>
              {t('continueLearning')}: {localized(next.title, locale)}
            </Link>
          </Button>}
          <Button variant="secondary" disabled={path.isFetching || completions.isFetching} onClick={refresh}>
            {common('retry')}
          </Button>
        </div>
      </div>
    </section>;
  }
  if (status !== 'available' && status !== 'done') return unavailable();
  return <ReadyLesson key={detail.id} detail={detail} targetLang={course.target_lang} />;
}

function ReadyLesson({ detail, targetLang }: { detail: Lesson; targetLang: Course['target_lang'] }) {
  const locale = useLocale();
  const t = useTranslations('learn');
  const pretest = useTranslations('pretest');
  const common = useTranslations('common');
  const start = useStartSession();
  const router = useRouter();
  const { playingUrl, toggle, stop } = useClipAudio();
  const [showPretest, setShowPretest] = useState(false);
  const [pretestDone, setPretestDone] = useState(false);
  const startButtonRef = useRef<HTMLButtonElement>(null);
  const focusRafRef = useRef<number | null>(null);
  const pretestId = useId();
  const pretestQuestions = useMemo(
    () => buildPretestQuestions(detail.vocabulary, targetLang, { locale, seed: 0 }),
    [detail.vocabulary, locale, targetLang],
  );

  useEffect(() => () => {
    if (focusRafRef.current !== null) cancelAnimationFrame(focusRafRef.current);
  }, []);

  const tip = localized(detail.tip_markdown, locale);
  const canPretest = pretestQuestions.length > 0;

  function cancelPendingFocus() {
    if (focusRafRef.current !== null) {
      cancelAnimationFrame(focusRafRef.current);
      focusRafRef.current = null;
    }
  }

  function startLesson() {
    start.mutate({ kind: 'lesson', lesson_id: detail.id, course_id: detail.course_id }, {
      onSuccess: (session) => router.push(`/session/${session.session_id}`),
    });
  }

  function togglePretest() {
    stop();
    cancelPendingFocus();
    if (showPretest) setPretestDone(false);
    setShowPretest(!showPretest);
  }

  return <div className="stack-large narrow">
    <div>
      <Link href="/learn" className="text-link action-link lesson-back-link">
        <ArrowLeftIcon className="lesson-back-icon" />
        <span>{common('back')}</span>
      </Link>
    </div>
    <YumiArtHeader title={localized(detail.title, locale)} detail={t('items', { count: detail.vocabulary.length })} motif="journal">
      <Button ref={startButtonRef} disabled={start.isPending} onClick={startLesson}>
        {start.isPending ? common('loading') : t('start')}
      </Button>
      {start.isError && <LoadError error={start.error} />}
    </YumiArtHeader>
    {tip && <section className="panel stack"><h2>{t('tip')}</h2><div className="markdown"><Markdown skipHtml>{tip}</Markdown></div></section>}
    {!!detail.vocabulary.length && <section className="panel stack">
      <div className="between lesson-vocab-head">
        <h2>{t('vocabulary')}</h2>
        {canPretest && (
          <Button
            type="button"
            variant="secondary"
            aria-expanded={showPretest}
            aria-controls={pretestId}
            onClick={togglePretest}
          >
            {pretest(showPretest ? 'hide' : 'toggle')}
          </Button>
        )}
      </div>

      {showPretest && canPretest && (
        <div id={pretestId}>
          <LessonPretestPanel
            key={`${detail.id}-${targetLang}`}
            vocabulary={detail.vocabulary}
            initialQuestions={pretestQuestions}
            targetLang={targetLang}
            locale={locale}
            startPending={start.isPending}
            onStartLesson={startLesson}
            onComplete={() => {
              setPretestDone(true);
              cancelPendingFocus();
              focusRafRef.current = requestAnimationFrame(() => {
                focusRafRef.current = null;
                startButtonRef.current?.focus();
              });
            }}
            onReset={() => {
              cancelPendingFocus();
              setPretestDone(false);
            }}
          />
        </div>
      )}

      {(!showPretest || !canPretest || pretestDone) && <ul className="vocabulary">{detail.vocabulary.map((concept) => {
        const primaries = concept.expressions.filter((expression) => expression.is_primary);
        const target = primaries.find((expression) => expression.lang === targetLang) ?? primaries[0];
        const translations = primaries.filter((expression) => expression.expression_id !== target?.expression_id);
        const audioUrl = target?.audio[0]?.url ?? translations.find((expression) => expression.audio[0]?.url)?.audio[0]?.url;
        const playing = !!audioUrl && playingUrl === audioUrl;
        const audioLabel = target
          ? `${t(playing ? 'stopWord' : 'playWord')}: ${target.text}`
          : t(playing ? 'stopWord' : 'playWord');

        return <li className="lesson-vocab-item" key={concept.concept_id}>
          <div className="lesson-vocab-copy">
            {target && <strong className="lesson-vocab-term" lang={target.lang}>{target.text}</strong>}
            {translations.map((expression) => <span className="lesson-vocab-meaning" key={expression.expression_id} lang={expression.lang}>{expression.text}</span>)}
          </div>
          <div className="lesson-vocab-actions">
            {audioUrl && <button
              type="button"
              className={playing ? 'yumi-audio-btn yumi-audio-playing' : 'yumi-audio-btn'}
              aria-label={audioLabel}
              aria-pressed={playing}
              onClick={() => toggle(audioUrl)}
            >
              <VolumeIcon className="yumi-audio-icon" />
            </button>}
            {target && <YumiChatLink
              href={`/assistant?q=${encodeURIComponent(target.text)}`}
              query={target.text}
              mode="ask"
              className="lesson-ask-link"
              aria-label={`${common('askYumi')}: ${target.text}`}
            >
              <ChatIcon className="lesson-ask-icon" aria-hidden="true" />
              <span>{common('askYumi')}</span>
            </YumiChatLink>}
          </div>
        </li>;
      })}</ul>}
    </section>}
  </div>;
}
