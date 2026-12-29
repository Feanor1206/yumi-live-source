'use client';

import { useTranslations } from 'next-intl';
import type { Status } from '@/features/admin/content';

export const statuses = ['draft', 'in_review', 'published', 'archived'] as const satisfies readonly Status[];
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export const field = (data: FormData, name: string) => String(data.get(name) ?? '').trim();
export const list = (data: FormData, name: string) => field(data, name).split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
export const lang = (data: FormData, name: string) => field(data, name) === 'bi' ? 'bi' as const : 'vi' as const;
export const localText = (data: FormData, name: string) => ({ vi: field(data, `${name}_vi`) || undefined, en: field(data, `${name}_en`) || undefined });

export function LocalizedFields({ name, label, value, large }: { name: string; label: string; value?: { vi?: string; en?: string }; large?: boolean }) {
  const t = useTranslations('common');
  return <fieldset className="admin-localized-fieldset"><legend className="small muted">{label}</legend>
    <div className="course-options">
      {(['vi', 'en'] as const).map((locale) => <label className="field" key={locale}>
        <span>{t(locale)}</span>
        {large ? <textarea className="control" name={`${name}_${locale}`} defaultValue={value?.[locale]} rows={3} />
          : <input className="control" name={`${name}_${locale}`} defaultValue={value?.[locale]} />}
      </label>)}
    </div>
  </fieldset>;
}

export function StatusSelect({ name = 'status', value, all, choices = statuses }: {
  name?: string; value?: Status; all?: boolean; choices?: readonly Status[];
}) {
  const t = useTranslations('admin');
  return <label className="field"><span>{t('status')}</span><select className="control" name={name} defaultValue={value ?? (all ? '' : 'draft')}>
    {all && <option value="">{t('all')}</option>}{choices.map((status) => <option value={status} key={status}>{t(status)}</option>)}
  </select></label>;
}

export function LanguageSelect({ name = 'lang', value, all, label }: { name?: string; value?: 'bi' | 'vi'; all?: boolean; label?: string }) {
  const t = useTranslations('common');
  const admin = useTranslations('admin');
  return <label className="field"><span>{label ?? admin('language')}</span><select className="control" name={name} defaultValue={value ?? (all ? '' : 'bi')}>
    {all && <option value="">{admin('all')}</option>}<option value="bi">{t('bi')}</option><option value="vi">{t('vi')}</option>
  </select></label>;
}
