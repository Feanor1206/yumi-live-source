import { MemoryGame } from '@/components/play/memory-game';
import { getMemoryStarterPairs } from '@/features/content/samples';

export default function PlayPage() {
  return <MemoryGame starter={getMemoryStarterPairs()} />;
}
