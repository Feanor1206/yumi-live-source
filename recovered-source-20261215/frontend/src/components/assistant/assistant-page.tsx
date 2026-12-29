'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { YumiArtHeader, type YumiPose } from '@/components/yumi/art';
import type { AssistantMode } from '@/features/assistant/types';
import type { AppLocale } from '@/i18n/routing';
import { AssistantWorkspace } from './assistant-workspace';

export function AssistantPage({ locale, initialQuery = '', initialMode = 'ask' }: {
  locale: AppLocale;
  initialQuery?: string;
  initialMode?: AssistantMode;
}) {
  const t = useTranslations('assistant');
  const [beat, setBeat] = useState<number | undefined>(undefined);
  const [activePose, setActivePose] = useState<YumiPose | undefined>(undefined);

  return <section className="stack-large">
    <YumiArtHeader title={t('title')} detail={t('intro')} motif="journal" beat={beat} poseOverride={activePose} />
    <AssistantWorkspace
      locale={locale}
      initialQuery={initialQuery}
      initialMode={initialMode}
      onBeat={setBeat}
      onPoseChange={setActivePose}
    />
  </section>;
}
