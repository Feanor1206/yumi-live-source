'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { problemStatus } from '@/features/errors';
import { deviceTimeZone, useAuthenticate } from '@/features/auth/hooks';
import { Link, useRouter } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import { Button } from '@/components/ui/button';

const subscribeToHydration = () => () => {};

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const t = useTranslations('auth');
  const common = useTranslations('common');
  const locale: AppLocale = useLocale() === 'en' ? 'en' : 'vi';
  const router = useRouter();
  const auth = useAuthenticate();
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const registering = mode === 'register';
  const localDemo = !registering && interactive && process.env.NEXT_PUBLIC_API_MOCK === 'true'
    && ['127.0.0.1', 'localhost'].includes(window.location.hostname);
  const emailSchema = z.email(t('emailInvalid')).max(254, t('emailInvalid'));
  const schema = z.object({
    email: localDemo ? z.union([emailSchema, z.literal('user')], t('emailInvalid')) : emailSchema,
    password: z.string().min(registering ? 8 : 1, t(registering ? 'newPasswordInvalid' : 'passwordInvalid'))
      .max(128, t(registering ? 'newPasswordInvalid' : 'passwordInvalid')),
    display_name: registering ? z.string().trim().min(1, t('displayNameInvalid')).max(40, t('displayNameInvalid')) : z.string(),
  });
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: { email: '', password: '', display_name: '' },
  });

  const submit = handleSubmit(({ email, password, display_name }) => {
    auth.mutate(registering
      ? { mode: 'register', body: { email, password, display_name, ui_lang: locale, timezone: deviceTimeZone() } }
      : { mode: 'login', body: { email, password } }, {
      onSuccess: (user) => router.replace(user.active_course_id ? '/learn' : '/onboarding'),
    });
  });

  let errorMessage = common('error');
  const status = problemStatus(auth.error);
  if (status === 401) errorMessage = t('invalidCredentials');
  if (status === 409) errorMessage = t('conflict');
  if (status === 422) errorMessage = t('invalid');

  return (
    <section className="narrow panel stack-large" aria-labelledby="auth-heading">
      <h1 id="auth-heading">{t(mode)}</h1>
      <form className="stack" method="post" onSubmit={submit} noValidate>
        {registering && <label className="field">
          <span>{t('displayName')}</span>
          <input className="control" autoComplete="name" {...register('display_name')} aria-invalid={!!errors.display_name} aria-describedby={errors.display_name ? 'name-error' : undefined} />
          {errors.display_name && <span className="field-error" id="name-error">{errors.display_name.message}</span>}
        </label>}
        <label className="field">
          <span>{localDemo ? (locale === 'vi' ? 'Email hoặc tên đăng nhập' : 'Email or username') : t('email')}</span>
          <input className="control" type={localDemo ? 'text' : 'email'} autoComplete={localDemo ? 'username' : 'email'} {...register('email')} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined} />
          {errors.email && <span className="field-error" id="email-error">{errors.email.message}</span>}
        </label>
        <label className="field">
          <span>{t('password')}</span>
          <input className="control" type="password" autoComplete={registering ? 'new-password' : 'current-password'} {...register('password')} aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} />
          {errors.password && <span className="field-error" id="password-error">{errors.password.message}</span>}
        </label>
        {auth.isError && <p role="alert" className="alert">{errorMessage}</p>}
        <Button type="submit" disabled={!interactive || auth.isPending}>{auth.isPending ? t('working') : t(mode)}</Button>
      </form>
      <p className="small muted">{t(registering ? 'loginHint' : 'signupHint')}{' '}
        <Link className="text-link" href={registering ? '/login' : '/register'}>{t(registering ? 'login' : 'register')}</Link>
      </p>
    </section>
  );
}
