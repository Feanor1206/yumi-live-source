import { AppProviders } from '@/components/app-providers';
import { SiteHeader } from '@/components/site-header';
import { YumiScene } from '@/components/yumi/art';
import { AuthForm } from './auth-form';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  return (
    <>
      <SiteHeader actions={false} />
      <main id="main-content" tabIndex={-1} className="wrap auth-layout">
        <YumiScene motif="welcome" className="auth-art" eager />
        <AppProviders><AuthForm mode={mode} /></AppProviders>
      </main>
    </>
  );
}
