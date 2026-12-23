import { useState } from "react";
import { cancelRender, continueRender, delayRender, getRemotionEnvironment } from "remotion";
import type { ActionId, AiCharacter, ExpressionId, FacingId } from "@/lib/catalog";
import { sin } from "@/lib/timeline";

/** Saat merender MP4, tahan frame sampai gambar selesai dimuat. */
function LoadedImage({ href }: { href: string }) {
  const [hold] = useState(() => (getRemotionEnvironment().isRendering ? delayRender(`Memuat ${href}`) : null));
  return <image href={href} x={-600} y={-850} width={1200} height={850} preserveAspectRatio="xMidYMax meet" onLoad={() => hold !== null && continueRender(hold)} onError={() => hold !== null && cancelRender(new Error(`Gambar karakter gagal dimuat: ${href}`))} />;
}

/** Karakter AI: satu gambar utuh, jadi hanya bergerak sebagai satu badan. Ukuran dan titik kaki sama dengan CharacterRig. */
export function CharacterImage({ ai, action, expression, facing, t, p }: { ai: AiCharacter; action: ActionId; expression: ExpressionId; facing: FacingId; t: number; p: number }) {
  const href = ai.images[expression] ?? ai.images.neutral;
  if (!href) return null;
  const turned = action === "LOOK_BACK" && p > 0.3;
  const sway = action === "DRIVE" ? sin(t * 1.7) * 1.4 : action === "WAVE" ? sin(t * 3.4) * 2.2 : sin(t * 0.8) * 0.6;
  return (
    <g transform={`scale(${(facing === "left") !== turned ? -1 : 1} 1)`}>
      <ellipse cy={2} rx={130} ry={16} fill="#0a1114" opacity={0.45} />
      <g transform={`rotate(${sway.toFixed(2)}) scale(1 ${(1 + sin(t * 2) * 0.006).toFixed(4)})`}><LoadedImage key={href} href={href} /></g>
    </g>
  );
}
