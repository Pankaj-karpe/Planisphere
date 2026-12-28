import { useMemo, useRef, useState } from 'react';
import { useCanvasLoop } from '@/features/rabbit-hole/stages/canvasKit';
import { MODES, type Params, type ProcMode, type StateBox } from '@/features/rabbit-hole/stages/proceduralModes';
import { StageFrame } from '@/features/rabbit-hole/stages/StageFrame';

export function ProceduralStage({ mode, slug, title }: { mode: ProcMode; slug: string; title: string }) {
  const def = MODES[mode];
  const controls = useMemo(() => def.controls(slug), [def, slug]);
  const [vals, setVals] = useState<Params>(() => Object.fromEntries(controls.map((c) => [c.id, c.value])));
  const live = useRef(vals);
  live.current = vals;
  const box = useRef<StateBox>({ current: null });
  const { ref } = useCanvasLoop((f) => def.draw(f, live.current, box.current, slug));
  return (
    <StageFrame
      title={`Interactive: ${title}`}
      caption={def.caption}
      controls={controls}
      values={vals}
      onChange={(id, value) => setVals((s) => ({ ...s, [id]: value }))}
      readout={def.readout(vals, slug)}
    >
      <canvas ref={ref} role="img" aria-label={`Interactive illustration: ${title}`} className="absolute inset-0 h-full w-full" />
    </StageFrame>
  );
}