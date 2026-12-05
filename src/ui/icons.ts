/** Ticket thumbnails, drawn in code so the build carries no image assets. */
import type { FoodId } from '../food/foods';

const cache = new Map<FoodId, string>();

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function grillLines(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n = 4): void {
  ctx.strokeStyle = 'rgba(35,18,10,0.55)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < n; i++) {
    const px = x + 3 + ((w - 6) / (n - 1)) * i;
    ctx.beginPath();
    ctx.moveTo(px - 2, y + 2);
    ctx.lineTo(px + 2, y + h - 2);
    ctx.stroke();
  }
}

export function foodIcon(id: FoodId): string {
  const hit = cache.get(id);
  if (hit) return hit;

  const size = 72;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.translate(size / 2, size / 2);

  const shadow = (blur: number) => {
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = blur;
    ctx.shadowOffsetY = 2;
  };

  switch (id) {
    case 'patty': {
      shadow(6);
      ctx.fillStyle = '#8a4b2b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#a5603a';
      ctx.beginPath();
      ctx.ellipse(0, -1, 21, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      grillLines(ctx, -20, -18, 40, 36);
      break;
    }
    case 'steak': {
      shadow(6);
      ctx.fillStyle = '#7a3524';
      ctx.beginPath();
      ctx.ellipse(0, 0, 27, 18, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#b1543f';
      ctx.beginPath();
      ctx.ellipse(0, -1, 24, 15, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,220,200,0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.quadraticCurveTo(-2, 2, 14, -4);
      ctx.stroke();
      grillLines(ctx, -20, -14, 40, 28, 3);
      break;
    }
    case 'chicken': {
      shadow(6);
      ctx.fillStyle = '#c08852';
      ctx.beginPath();
      ctx.ellipse(0, 0, 25, 19, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#e2b276';
      ctx.beginPath();
      ctx.ellipse(-1, -2, 21, 15, 0.2, 0, Math.PI * 2);
      ctx.fill();
      grillLines(ctx, -18, -13, 36, 26, 3);
      break;
    }
    case 'hotdog': {
      shadow(6);
      ctx.fillStyle = '#8f3f2b';
      roundRect(ctx, -26, -9, 52, 18, 9);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#c3705c';
      roundRect(ctx, -24, -7, 48, 12, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,200,0.4)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-18, -3);
      ctx.lineTo(18, -3);
      ctx.stroke();
      break;
    }
    case 'bacon': {
      shadow(5);
      ctx.strokeStyle = '#8c3a22';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-25, -10 + i * 14);
        ctx.bezierCurveTo(-10, -18 + i * 14, 8, 0 + i * 14, 25, -8 + i * 14);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(235,170,150,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-23, -12);
      ctx.bezierCurveTo(-10, -19, 8, -2, 23, -10);
      ctx.stroke();
      break;
    }
    case 'corn': {
      shadow(6);
      ctx.fillStyle = '#6d8a3a';
      ctx.beginPath();
      ctx.ellipse(0, 2, 26, 17, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#e8c24e';
      roundRect(ctx, -22, -9, 44, 18, 9);
      ctx.fill();
      ctx.fillStyle = 'rgba(150,105,20,0.5)';
      for (let x = -18; x <= 18; x += 7) {
        for (let y = -6; y <= 6; y += 6) {
          ctx.beginPath();
          ctx.arc(x, y, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'skewerVeg': {
      ctx.strokeStyle = '#d8c9a8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();
      const cols = ['#c9452f', '#e6d9bc', '#6f8f3a', '#e6d9bc', '#c9452f'];
      cols.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(-22 + i * 11, -9, 9, 18);
      });
      break;
    }
    case 'skewerShrimp': {
      ctx.strokeStyle = '#d8c9a8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = '#e8754b';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-16 + i * 11, 0, 7, 0.2 * Math.PI, 1.3 * Math.PI);
        ctx.stroke();
      }
      break;
    }
    case 'mushroom': {
      shadow(6);
      ctx.fillStyle = '#6d4a2f';
      ctx.beginPath();
      ctx.ellipse(0, 2, 25, 17, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#a9865f';
      ctx.beginPath();
      ctx.ellipse(0, 2, 21, 13, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8d6bd';
      roundRect(ctx, -6, 2, 12, 16, 5);
      ctx.fill();
      break;
    }
    case 'halloumi': {
      shadow(6);
      ctx.fillStyle = '#dcb066';
      roundRect(ctx, -23, -16, 46, 32, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#f2e8cf';
      roundRect(ctx, -21, -14, 42, 28, 3);
      ctx.fill();
      grillLines(ctx, -20, -14, 40, 28, 4);
      break;
    }
    case 'pineapple': {
      shadow(6);
      ctx.fillStyle = '#d9a12c';
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.arc(0, 0, 9, 0, Math.PI * 2, true);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#f0cc5c';
      ctx.beginPath();
      ctx.arc(0, -1, 22, 0, Math.PI * 2);
      ctx.arc(0, -1, 8, 0, Math.PI * 2, true);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,110,20,0.5)';
      ctx.lineWidth = 1.5;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 9, Math.sin(ang) * 9);
        ctx.lineTo(Math.cos(ang) * 21, Math.sin(ang) * 21);
        ctx.stroke();
      }
      break;
    }
    case 'marshmallow': {
      shadow(6);
      ctx.fillStyle = '#efe5d2';
      roundRect(ctx, -17, -20, 34, 40, 14);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fffaf0';
      roundRect(ctx, -15, -18, 30, 36, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,145,80,0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 8, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  const url = c.toDataURL('image/png');
  cache.set(id, url);
  return url;
}

export const SVG_ICONS = {
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a9 9 0 0 1 16-2"/><path d="M21 16a9 9 0 0 1-16 2"/><path d="M19 3v4h-4"/><path d="M5 21v-4h4"/></svg>',
  season:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3h8l1 5H7z"/><path d="M7 8h10l1 12H6z"/><path d="M10 12v4M14 12v4"/></svg>',
  spray:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h6v3l2 2v10H7V11l2-2z"/><path d="M12 3v3"/><path d="M18 4h3M19 7l2 1"/></svg>',
  plate:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/></svg>',
  rake:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l9 9"/><path d="M9 21l6-9"/><path d="M13 15l6 5M15 12l6 2"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  sound:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h3l5 4V5L7 9z"/><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h3l5 4V5L7 9z"/><path d="M16 9l5 6M21 9l-5 6"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>',
};
