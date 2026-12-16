/** 3D leve em canvas 2D: rotação em Y e inclinação em X com perspectiva. Sem biblioteca, para não pesar o site. */
export type V3 = [number, number, number];
export type Cam = { a: number; b: number; ox: number; oy: number; k: number; d: number };
type Ctx = CanvasRenderingContext2D;

/** Gira em Y (a) e inclina em X (b), depois projeta com perspectiva. Devolve [x, y, profundidade]. */
export function proj(p: V3, c: Cam): V3 {
  const [x, y, z] = p;
  const x1 = x * Math.cos(c.a) - z * Math.sin(c.a), z1 = x * Math.sin(c.a) + z * Math.cos(c.a);
  // Câmera acima da cena olhando para baixo: o fundo sobe na tela e o que é alto fica mais perto
  const y2 = y * Math.cos(c.b) + z1 * Math.sin(c.b), z2 = z1 * Math.cos(c.b) - y * Math.sin(c.b);
  const s = c.d / (c.d + z2);
  return [c.ox + x1 * s * c.k, c.oy - y2 * s * c.k, z2];
}

export function poly(ctx: Ctx, pts: V3[], fill: string, stroke?: string) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
