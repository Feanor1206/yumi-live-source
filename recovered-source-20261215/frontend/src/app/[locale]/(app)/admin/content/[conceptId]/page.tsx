import { ConceptPage } from '@/components/admin/concept-detail-page';

export default async function ConceptEditor({ params }: { params: Promise<{ conceptId: string }> }) {
  return <ConceptPage id={(await params).conceptId} />;
}
