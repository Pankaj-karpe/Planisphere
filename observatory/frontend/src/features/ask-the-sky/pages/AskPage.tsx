import { useState } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { AskTheSkyView } from '@/features/ask-the-sky/AskTheSkyView';
import { SpaceBackdrop } from '@/features/ask-the-sky/SpaceBackdrop';

export default function AskPage() {
  const [labels, setLabels] = useState(false); // planet labels + click-to-inspect: off by default

  return (
    <div className="fixed inset-x-0 bottom-0 top-[calc(3.5rem+env(safe-area-inset-top))] z-10 overflow-hidden bg-[#05060b]">
      <SpaceBackdrop labels={labels} />

      {/* Readability scrims: dark behind the chat, fading toward the sun */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(7,9,14,0.72)_0%,rgba(7,9,14,0.72)_45%,rgba(7,9,14,0)_80%)] md:hidden"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(to_left,rgba(7,9,14,0.72)_0%,rgba(7,9,14,0.72)_38%,rgba(7,9,14,0)_72%)] md:block"
      />

      <div className="pointer-events-none relative z-10 flex h-full justify-end p-2 sm:p-3 md:p-4">
        <div className="pointer-events-none flex h-full w-full max-w-xl flex-col justify-end">
          <AskTheSkyView variant="page" />
        </div>
      </div>

      <Button
        size="sm"
        variant="secondary"
        aria-pressed={labels}
        onClick={() => setLabels((v) => !v)}
        className="absolute left-3 top-3 z-20 bg-[#0b0e17]/70 backdrop-blur-md"
      >
        {labels ? 'Hide planet labels' : 'Planet labels'}
      </Button>
    </div>
  );
}