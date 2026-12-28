import { Badge, type BadgeTone } from '@/design-system/primitives/Badge';
import type { Label } from '@/types/api';

// The honesty labels from docs/labeling-policy.md, defined ONCE.
// Anything estimated, AI-written or unconfirmed must use this component.
const LABELS: Record<Label, { text: string; tone: BadgeTone; hint: string }> = {
  approximate: { text: 'Approximate', tone: 'warning', hint: 'Estimated, not measured at your exact spot.' },
  ai_written: { text: 'AI-written summary', tone: 'accent', hint: 'Written by an AI. Check the linked source.' },
  unvetted: { text: 'Candidate, unvetted', tone: 'warning', hint: 'Not confirmed. Most signals like this turn out to be false positives.' },
  reviewed: { text: 'Reviewed against NASA/ESA sources', tone: 'success', hint: 'A person checked this against the cited sources.' },
};

export function ApproximateLabel({ label, className }: { label: Label; className?: string }) {
  const { text, tone, hint } = LABELS[label];
  return (
    <Badge tone={tone} title={hint} className={className}>
      {text}
    </Badge>
  );
}