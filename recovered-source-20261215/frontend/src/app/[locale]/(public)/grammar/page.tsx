import { AppProviders } from '@/components/app-providers';
import { AppShell } from '@/components/auth/app-shell';
import { GrammarGuidePage } from '@/components/learn/grammar-guide-page';
import './grammar.css';

export default function GrammarPage() {
  return (
    <AppProviders>
      <AppShell allowGuests>
        <GrammarGuidePage />
      </AppShell>
    </AppProviders>
  );
}
