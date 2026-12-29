import type { ReactNode } from 'react';

export function VoiceIntro({ title, intro, art, children }: {
  title: string; intro?: string; art?: ReactNode; children?: ReactNode;
}) {
  return <header className={art ? 'voice-intro' : 'voice-heading'}>
    <div className="voice-intro-copy">
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
      {children}
    </div>
    {art}
  </header>;
}
