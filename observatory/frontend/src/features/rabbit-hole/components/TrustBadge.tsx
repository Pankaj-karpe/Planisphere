import { ApproximateLabel } from '@/design-system/patterns/ApproximateLabel';
import { Badge } from '@/design-system/primitives/Badge';
import type { Label } from '@/types/api';

/** AI-written until a person has reviewed it. */
export function TrustBadge({ labels, hasContent = true }: { labels: readonly Label[]; hasContent?: boolean }) {
  if (!hasContent) return <Badge tone="neutral">No page yet</Badge>;
  return <ApproximateLabel label={labels.includes('reviewed') ? 'reviewed' : 'ai_written'} />;
}