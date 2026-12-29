'use client';

import { useLocale, useTranslations } from 'next-intl';
import Markdown from 'react-markdown';
import { useConsentDocument, useSaveConsent, type ContributorProfile } from '@/features/contribute/hooks';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';

const genders = ['female', 'male', 'other', 'prefer_not_to_say'] as const;
const ageRanges = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'] as const;

export function profileFields(form: HTMLFormElement): ContributorProfile {
  const data = new FormData(form);
  const l1_language = (['bi', 'vi', 'other'] as const).find((option) => option === data.get('l1_language'));
  const l1_other = l1_language === 'other' ? String(data.get('l1_other') ?? '').trim() || undefined : undefined;
  return {
    l1_language,
    l1_other,
    home_island: String(data.get('home_island') ?? '').trim() || undefined,
    age_range: ageRanges.find((option) => option === data.get('age_range')),
    gender: genders.find((option) => option === data.get('gender')),
  };
}

export function ProfileFields({ initial }: { initial: ContributorProfile }) {
  const t = useTranslations('contribution');
  const common = useTranslations('common');
  return <fieldset className="contribute-profile-fieldset">
    <legend className="contribute-profile-legend">{t('profileOptional')}</legend>
    <div className="contribute-profile-grid">
      <label className="field"><span>{t('firstLanguage')}</span><select className="control" name="l1_language" defaultValue={initial.l1_language ?? ''}>
        <option value="">{t('optional')}</option><option value="bi">{common('bi')}</option><option value="vi">{common('vi')}</option><option value="other">{t('other')}</option>
      </select></label>
      <label className="field"><span>{t('otherLanguage')}</span><input className="control" name="l1_other" maxLength={60} defaultValue={initial.l1_other} /></label>
      <label className="field"><span>{t('island')}</span><input className="control" name="home_island" maxLength={60} defaultValue={initial.home_island} /></label>
      <label className="field"><span>{t('ageRange')}</span><select className="control" name="age_range" defaultValue={initial.age_range ?? ''}>
        <option value="">{t('optional')}</option>{ageRanges.map((range) => <option value={range} key={range}>{range}</option>)}
      </select></label>
      <label className="field"><span>{t('gender')}</span><select className="control" name="gender" defaultValue={initial.gender ?? ''}>
        <option value="">{t('optional')}</option>{genders.map((option) => <option value={option} key={option}>{t(option)}</option>)}
      </select></label>
    </div>
  </fieldset>;
}

export function ConsentForm({ profile }: { profile: ContributorProfile }) {
  const locale = useLocale();
  const t = useTranslations('contribution');
  const common = useTranslations('common');
  const document = useConsentDocument(true);
  const save = useSaveConsent();
  if (document.isError) return <LoadError retry={() => void document.refetch()} />;
  if (!document.data) return <Loading />;
  const consent = document.data;

  return <section className="panel stack-large"><h2>{t('consent')}</h2>
    <div className="markdown"><Markdown skipHtml>{consent.text_markdown[locale === 'en' ? 'en' : 'vi']}</Markdown></div>
    <p className="muted small">{t('licenses', { text: consent.licenses.text, audio: consent.licenses.audio })}</p>
    <form className="stack" onSubmit={(event) => { event.preventDefault(); save.mutate({ version: consent.version, profile: profileFields(event.currentTarget) }); }}>
      <ProfileFields initial={profile} />
      <label className="line"><input type="checkbox" name="accept" required />{t('acceptConsent')}</label>
      {save.isError && <LoadError />}
      <div><Button type="submit" disabled={save.isPending}>{save.isPending ? common('saving') : t('join')}</Button></div>
    </form>
  </section>;
}
