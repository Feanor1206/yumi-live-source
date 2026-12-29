import type { ReactNode } from 'react';
import { AppProviders } from '@/components/app-providers';
import { AppShell } from '@/components/auth/app-shell';
import { GameNavigation } from '@/components/play/game-navigation';
import './play.css';

export default function PlayLayout({ children }: { children: ReactNode }) {
  return <AppProviders><AppShell allowGuests>
    <div className="game-hub">
      <GameNavigation />
      {children}
    </div>
  </AppShell></AppProviders>;
}
