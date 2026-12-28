import { useRef, useState } from 'react';
import { glow, rgba, smooth, TAU, useCanvasLoop, type Frame } from '@/features/rabbit-hole/stages/canvasKit';
import {
  AU_KM, C, MOON_KM, frequencyHz, lightTravelSeconds, photonEnergyEv, photonEnergyJ, wavelengthToRgb,
} from '@/features/rabbit-hole/stages/physics';
import { StageFrame, type Control } from '@/features/rabbit-hole/stages/StageFrame';

const SPEED_PX = 150;
const MOON_S = lightTravelSeconds(MOON_KM); // about 1.28 s

function drawLight(f: Frame, s: { zoom: number; nm: number }): void {
  const { ctx, w, h, t, pal, pointer } = f;
  const [r, g, b] = wavelengthToRgb(s.nm);
  const beam = [r, g, b] as const;
  const aBeam = 1 - smooth(0.22, 0.42, s.zoom);
  const aWave = smooth(0.2, 0.4, s.zoom) * (1 - smooth(0.6, 0.8, s.zoom));
  const aPhoton = smooth(0.58, 0.8, s.zoom);
  const mid = h * 0.5;
  const lamPx = 70 + ((s.nm - 380) / 370) * 110;
  ctx.font = '12px system-ui, sans-serif';

  if (aBeam > 0.01) {
    ctx.globalAlpha = aBeam;
    const pxPerS = (w * 0.55) / MOON_S;
    const x0 = 40; const xm = x0 + MOON_S * pxPerS;
    glow(ctx, x0, mid, 30, pal.accent, 0.7);
    ctx.fillStyle = rgba(pal.accent, 1); ctx.beginPath(); ctx.arc(x0, mid, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba(pal.muted, 1); ctx.beginPath(); ctx.arc(xm, mid, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba(pal.text, 0.9); ctx.textAlign = 'center';
    ctx.fillText('Earth', x0, mid + 32); ctx.fillText(`Moon · ${MOON_S.toFixed(2)} s`, xm, mid + 26);
    ctx.strokeStyle = rgba(beam, 0.15); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, mid); ctx.lineTo(w - 10, mid); ctx.stroke();
    const px = x0 + ((t % 2.6) * pxPerS);
    const grad = ctx.createLinearGradient(px - 90, 0, px, 0);
    grad.addColorStop(0, rgba(beam, 0)); grad.addColorStop(1, rgba(beam, 0.95));
    ctx.fillStyle = grad; ctx.fillRect(px - 90, mid - 3, 90, 6);
    glow(ctx, px, mid, 22, beam, 0.9);
    ctx.fillStyle = rgba(pal.text, 0.85); ctx.textAlign = 'right';
    ctx.fillText(`Real speed: this pulse takes ${MOON_S.toFixed(2)} s to reach the Moon.`, w - 12, 22);
    ctx.fillText(`The Sun is ${(lightTravelSeconds(AU_KM) / 60).toFixed(1)} minutes away at this speed →`, w - 12, h - 14);
    ctx.globalAlpha = 1;
  }

  if (aWave > 0.01) {
    ctx.globalAlpha = aWave;
    const A = h * 0.2;
    const phase = (x: number): number => (TAU * (x - SPEED_PX * t)) / lamPx;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = rgba(beam, 1);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 3) { const y = mid - A * Math.sin(phase(x)); if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.strokeStyle = rgba(pal.warm, 0.8);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 3) { const y = mid + A * 0.55 * Math.sin(phase(x)); if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = rgba(pal.text, 0.85); ctx.textAlign = 'left';
    ctx.fillText('Electric field (solid) and magnetic field (dashed, drawn at an angle)', 12, 22);
    if (pointer.inside) {
      const e = Math.sin(phase(pointer.x));
      ctx.strokeStyle = rgba(pal.text, 0.5); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pointer.x, 30); ctx.lineTo(pointer.x, h - 10); ctx.stroke();
      glow(ctx, pointer.x, mid - A * e, 12, pal.text, 0.9);
      ctx.textAlign = pointer.x > w - 160 ? 'right' : 'left';
      ctx.fillText(`E/E₀ = ${e >= 0 ? '+' : ''}${e.toFixed(2)} · c = ${C.toLocaleString()} m/s`, pointer.x + (pointer.x > w - 160 ? -8 : 8), h - 16);
    }
    ctx.globalAlpha = 1;
  }

  if (aPhoton > 0.01) {
    ctx.globalAlpha = aPhoton;
    const rows = [-0.25, -0.1, 0.05, 0.2, -0.02];
    const sigma = lamPx * 1.4;
    let hoverIdx = -1; let hoverD = 70;
    const centers = rows.map((row, i) => {
      const cx = ((i * 0.23 * (w + 240) + SPEED_PX * t) % (w + 240)) - 120;
      const cy = mid + row * h;
      if (pointer.inside) { const d = Math.hypot(pointer.x - cx, pointer.y - cy); if (d < hoverD) { hoverD = d; hoverIdx = i; } }
      return [cx, cy] as const;
    });
    centers.forEach(([cx, cy], i) => {
      const hot = i === hoverIdx;
      ctx.lineWidth = hot ? 3 : 2; ctx.strokeStyle = rgba(beam, hot ? 1 : 0.85);
      ctx.beginPath();
      for (let dx = -3.2 * sigma; dx <= 3.2 * sigma; dx += 2) {
        const env = Math.exp(-(dx * dx) / (2 * sigma * sigma));
        const y = cy - h * 0.07 * env * Math.sin((TAU * dx) / lamPx);
        if (dx === -3.2 * sigma) ctx.moveTo(cx + dx, y); else ctx.lineTo(cx + dx, y);
      }
      ctx.stroke();
      if (hot) {
        glow(ctx, cx, cy, 50, beam, 0.35);
        ctx.fillStyle = rgba(pal.text, 1); ctx.textAlign = 'center';
        ctx.fillText(`1 photon · ${photonEnergyEv(s.nm).toFixed(3)} eV · λ ${s.nm} nm`, cx, cy - h * 0.12);
      }
    });
    ctx.fillStyle = rgba(pal.text, 0.85); ctx.textAlign = 'left';
    ctx.fillText('Each packet is one photon. Hover one for its energy.', 12, 22);
    ctx.globalAlpha = 1;
  }
}

export default function LightStage() {
  const [v, setV] = useState({ zoom: 0, nm: 550 });
  const live = useRef(v);
  live.current = v;
  const { ref } = useCanvasLoop((f) => drawLight(f, live.current));
  const controls: Control[] = [
    { id: 'zoom', label: 'Zoom: beam → wave → photons', min: 0, max: 1, step: 0.005, value: v.zoom,
      format: (x) => (x < 0.34 ? 'beam' : x < 0.67 ? 'wave' : 'photons') },
    { id: 'nm', label: 'Wavelength', min: 380, max: 750, step: 1, value: v.nm, format: (x) => `${x} nm` },
  ];
  const readout = [
    `Speed of light in vacuum: ${C.toLocaleString()} m/s (exact, by definition of the metre).`,
    `Wavelength ${v.nm} nm → frequency ${(frequencyHz(v.nm) / 1e12).toFixed(1)} THz.`,
    `Energy per photon: ${photonEnergyEv(v.nm).toFixed(3)} eV (${photonEnergyJ(v.nm).toExponential(3)} J).`,
    `Light takes ${lightTravelSeconds(MOON_KM).toFixed(2)} s to reach the Moon and ${(lightTravelSeconds(AU_KM) / 60).toFixed(2)} min to reach us from the Sun.`,
  ];
  return (
    <StageFrame
      title="Light: a beam, a wave, a stream of photons"
      caption="Zoom in to see the same light at three scales. The pulse in the beam view moves at true speed; the wave and photon views are drawn schematically, with wavelengths stretched to fit the screen."
      controls={controls} values={v}
      onChange={(id, value) => setV((s) => ({ ...s, [id]: value }))}
      readout={readout}
    >
      <canvas ref={ref} role="img" aria-label="Animated light beam that zooms into a wave and then into photon wavepackets." className="absolute inset-0 h-full w-full" />
    </StageFrame>
  );
}