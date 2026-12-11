import { canvasTexture, rand } from './kit.js';

export function fujiLivery() {
  const draw = (ctx, w, h, side) => {
    ctx.scale(w / 1000, h / 400);
    ctx.fillStyle = '#fff7f6';
    ctx.fillRect(0, 0, 1000, 400);
    const rows = side ? [0, 200] : [0];
    for (const y of rows) {
      const height = side ? 200 : 400;
      ctx.save();
      ctx.translate(0, y);
      ctx.fillStyle = '#142654';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(580, 0);
      ctx.quadraticCurveTo(475, height / 2, 545, height);
      ctx.lineTo(0, height);
      ctx.fill();
      ctx.fillStyle = '#4b6b99';
      ctx.beginPath();
      ctx.moveTo(100, height * 0.85);
      ctx.lineTo(285, height * 0.12);
      ctx.lineTo(348, height * 0.12);
      ctx.lineTo(491, height * 0.85);
      ctx.fill();
      ctx.fillStyle = '#effaff';
      ctx.beginPath();
      ctx.moveTo(226, height * 0.35);
      ctx.lineTo(285, height * 0.12);
      ctx.lineTo(348, height * 0.12);
      ctx.lineTo(395, height * 0.37);
      ctx.lineTo(345, height * 0.3);
      ctx.lineTo(316, height * 0.39);
      ctx.lineTo(281, height * 0.28);
      ctx.fill();
      const rng = rand(37);
      for (const flank of [0.22, 0.78]) {
        ctx.strokeStyle = '#634551';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(985, height * flank);
        ctx.quadraticCurveTo(795, height * (1 - flank), 505, height * flank);
        ctx.stroke();
        for (let i = 0; i < 26; i++) {
          const x = 515 + rng() * 455;
          const py = height * (flank + (rng() - 0.5) * 0.42);
          const r = 5 + rng() * 10;
          ctx.fillStyle = i % 3 ? '#ea8eab' : '#f6bbcc';
          for (let k = 0; k < 5; k++) {
            const a = k * Math.PI * 2 / 5;
            ctx.beginPath();
            ctx.ellipse(x + Math.cos(a) * r, py + Math.sin(a) * r, r * 0.76, r * 0.55, a, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      if (!side) {
        ctx.fillStyle = '#142654';
        ctx.font = 'bold 72px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('37', 820, 225);
      }
      ctx.restore();
    }
  };
  return {
    side: canvasTexture(1024, 384, (ctx, w, h) => draw(ctx, w, h, true)),
    top: canvasTexture(1024, 320, (ctx, w, h) => draw(ctx, w, h, false)),
  };
}
