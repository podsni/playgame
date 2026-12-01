import {
  FLAPPY_BIRD_RADIUS,
  FLAPPY_GROUND_Y,
  HOPPER_FLOOR_Y,
  HOPPER_PLAYER_RADIUS,
  SPRINT_TRACK_LENGTH,
  STARS_ARENA_PADDING,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './rules';
import type { ParticlePool } from './particles';
import { PLAYER_COLORS } from '../shared/protocol';
import type { GameWorldSnapshot, NetPlayerState } from '../shared/protocol';

const INK = '#1E293B';

function getColor(idx: number) {
  return PLAYER_COLORS[((idx % PLAYER_COLORS.length) + PLAYER_COLORS.length) % PLAYER_COLORS.length];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha = 0.92) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = `rgba(255, 253, 245, ${alpha})`;
  ctx.beginPath();
  ctx.arc(-28, 8, 22, 0, Math.PI * 2);
  ctx.arc(0, -4, 30, 0, Math.PI * 2);
  ctx.arc(30, 6, 22, 0, Math.PI * 2);
  ctx.arc(4, 14, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFloatingIsland(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, time: number) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 0.9 + x * 0.01) * 5);
  ctx.scale(scale, scale);

  // Underside rock
  ctx.fillStyle = '#94A3B8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-64, 0);
  ctx.lineTo(64, 0);
  ctx.lineTo(36, 36);
  ctx.lineTo(6, 52);
  ctx.lineTo(-26, 38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm rock facet
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(-58, 2);
  ctx.lineTo(12, 2);
  ctx.lineTo(4, 46);
  ctx.lineTo(-24, 35);
  ctx.closePath();
  ctx.fill();

  // Grass meadow cap
  ctx.fillStyle = '#34D399';
  drawRoundedRect(ctx, -70, -14, 140, 20, 10);
  ctx.fill();
  ctx.stroke();

  // Sunlit grass highlight
  ctx.fillStyle = '#6EE7B7';
  drawRoundedRect(ctx, -64, -12, 128, 7, 4);
  ctx.fill();

  // Tiny windmill tower
  ctx.fillStyle = '#FFFBF0';
  ctx.beginPath();
  ctx.moveTo(12, -14);
  ctx.lineTo(22, -52);
  ctx.lineTo(34, -52);
  ctx.lineTo(44, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Windmill roof
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.moveTo(19, -52);
  ctx.lineTo(28, -64);
  ctx.lineTo(37, -52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Spinning blades
  ctx.save();
  ctx.translate(28, -46);
  ctx.rotate(time * 1.4);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(-3, -24, 6, 22);
    ctx.strokeRect(-3, -24, 6, 22);
  }
  ctx.restore();

  ctx.restore();
}

function drawBirdCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vy: number,
  colorIndex: number,
  time: number,
  flapImpulseAt: number,
  hitAt: number,
  alive: boolean,
  isSelf: boolean,
  isLeader: boolean,
  label?: string,
) {
  const pal = getColor(colorIndex);
  const sinceFlap = Math.max(0, time - flapImpulseAt);
  const sinceHit = Math.max(0, time - hitAt);
  const hitFlash = hitAt > 0 && sinceHit < 0.08;

  // Squash & stretch on flap impulse
  const flapPop = sinceFlap < 0.16 ? Math.sin((sinceFlap / 0.16) * Math.PI) : 0;
  const scaleX = 1 - flapPop * 0.14;
  const scaleY = 1 + flapPop * 0.18;
  const tilt = alive ? Math.max(-0.55, Math.min(1.05, vy / 420)) : Math.min(1.6, sinceHit * 5);

  ctx.save();
  ctx.translate(x, y);
  if (!alive) {
    ctx.globalAlpha = Math.max(0.28, 1 - sinceHit * 0.7);
  }

  // Self spotlight halo ring
  if (isSelf && alive) {
    ctx.strokeStyle = 'rgba(255, 251, 240, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, FLAPPY_BIRD_RADIUS + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  ctx.rotate(tilt);
  ctx.scale(scaleX, scaleY);

  // Tail feathers
  ctx.fillStyle = hitFlash ? '#FFFFFF' : pal.wing;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-12, -2);
  ctx.lineTo(-24, -8);
  ctx.lineTo(-21, 2);
  ctx.lineTo(-25, 8);
  ctx.lineTo(-11, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Body (richer, expressive mobile-friendly silhouette)
  ctx.fillStyle = hitFlash ? '#FFFFFF' : pal.body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 16.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm sunlit top highlight + belly patch + rosy cheek
  if (!hitFlash) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-3, -9, 10, 4.5, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.belly;
    ctx.beginPath();
    ctx.ellipse(3, 6, 12, 7.5, -0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(244, 63, 94, 0.38)';
    ctx.beginPath();
    ctx.ellipse(9, 2.5, 4.2, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crest tuft on head
  ctx.fillStyle = hitFlash ? '#FFFFFF' : pal.accent;
  ctx.beginPath();
  ctx.moveTo(-4, -14);
  ctx.quadraticCurveTo(2, -25, 9, -15);
  ctx.quadraticCurveTo(2, -14, -4, -14);
  ctx.fill();
  ctx.stroke();

  // Animated dual-tone wing
  const wingAngle = sinceFlap < 0.18 ? -0.82 + (sinceFlap / 0.18) * 1.2 : Math.sin(time * 12 + colorIndex) * 0.36;
  ctx.save();
  ctx.translate(-3, 2);
  ctx.rotate(wingAngle);
  ctx.fillStyle = hitFlash ? '#FFFFFF' : pal.wing;
  ctx.beginPath();
  ctx.ellipse(0, 2, 11, 7, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!hitFlash) {
    ctx.fillStyle = pal.belly;
    ctx.beginPath();
    ctx.ellipse(-1, 3.5, 6, 3.2, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Beak with subtle highlight
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.moveTo(15, -4);
  ctx.lineTo(28, 1);
  ctx.lineTo(15, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!hitFlash) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.moveTo(17, -2);
    ctx.lineTo(24, 0.5);
    ctx.lineTo(17, 1.5);
    ctx.closePath();
    ctx.fill();
  }

  // Large expressive eye
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(8.5, -5.5, 5.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK;
  if (alive) {
    ctx.beginPath();
    ctx.arc(10.4, -5.5, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(11.3, -6.8, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(9.4, -4.3, 0.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // X-eye on KO
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(6.5, -7.5);
    ctx.lineTo(11, -3);
    ctx.moveTo(11, -7.5);
    ctx.lineTo(6.5, -3);
    ctx.stroke();
  }

  ctx.restore();

  // Leader crown
  if (isLeader && alive) {
    ctx.save();
    ctx.translate(0, -25);
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(-8, -4);
    ctx.lineTo(-3, 0);
    ctx.lineTo(0, -6);
    ctx.lineTo(3, 0);
    ctx.lineTo(8, -4);
    ctx.lineTo(7, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Name tag
  if (label) {
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1E293B';
    ctx.strokeText(label, 0, isLeader ? -33 : -22);
    ctx.fillStyle = isSelf ? '#FEF08A' : '#FFFFFF';
    ctx.fillText(label, 0, isLeader ? -33 : -22);
  }

  ctx.restore();
}

function drawStarShape(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const b = a + Math.PI / 5;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(b) * (r * 0.48), Math.sin(b) * (r * 0.48));
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSkyBackdrop(ctx: CanvasRenderingContext2D, scroll: number, time: number, dusk = false, titleCalmLeft = false) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  if (dusk) {
    grad.addColorStop(0, '#0284C7');
    grad.addColorStop(0.55, '#38BDF8');
    grad.addColorStop(1, '#FDE68A');
  } else {
    grad.addColorStop(0, '#0EA5E9');
    grad.addColorStop(0.58, '#7DD3FC');
    grad.addColorStop(1, '#FEF3C7');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Warm sun orb on upper right
  ctx.save();
  const sunX = WORLD_WIDTH * 0.84;
  const sunY = 92;
  ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(254, 249, 195, 0.45)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FEF9C3';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Far parallax clouds
  for (let i = 0; i < 6; i++) {
    const cx = (((i * 220 - scroll * 0.14) % (WORLD_WIDTH + 220)) + (WORLD_WIDTH + 220)) % (WORLD_WIDTH + 220) - 110;
    const cy = 72 + (i % 3) * 50;
    drawCloud(ctx, cx, cy, 0.72 + (i % 2) * 0.22, titleCalmLeft && cx < 460 ? 0.38 : 0.65);
  }

  // Distant floating islands (kept out of left title column on title screen)
  if (titleCalmLeft) {
    drawFloatingIsland(ctx, 620, 352, 0.68, time);
    drawFloatingIsland(ctx, 845, 315, 0.56, time);
  } else {
    for (let i = 0; i < 3; i++) {
      const ix = (((i * 390 + 180 - scroll * 0.28) % (WORLD_WIDTH + 320)) + (WORLD_WIDTH + 320)) % (WORLD_WIDTH + 320) - 160;
      const iy = 335 + (i % 2) * 44;
      drawFloatingIsland(ctx, ix, iy, 0.62 + (i % 2) * 0.16, time);
    }
  }

  // Mid foreground clouds
  for (let i = 0; i < 5; i++) {
    const cx = (((i * 250 + 90 - scroll * 0.38) % (WORLD_WIDTH + 240)) + (WORLD_WIDTH + 240)) % (WORLD_WIDTH + 240) - 120;
    const cy = 422 + (i % 2) * 26;
    drawCloud(ctx, cx, cy, 1.0, 0.88);
  }
}

export function drawTitleBackdrop(ctx: CanvasRenderingContext2D, time: number): void {
  drawSkyBackdrop(ctx, time * 48, time, false, true);

  // Foreground right-side hero floating island
  drawFloatingIsland(ctx, WORLD_WIDTH * 0.77, 382, 1.12, time);

  // Animated flock of 6 vibrant sky birds cruising calmly in the right half
  const flock = [
    { color: 0, baseX: 605, baseY: 185, phase: 0 },
    { color: 1, baseX: 695, baseY: 228, phase: 1.2 },
    { color: 2, baseX: 555, baseY: 262, phase: 2.4 },
    { color: 3, baseX: 778, baseY: 176, phase: 3.1 },
    { color: 4, baseX: 650, baseY: 295, phase: 4.0 },
    { color: 5, baseX: 838, baseY: 248, phase: 5.2 },
  ];

  for (const b of flock) {
    const bx = b.baseX + Math.sin(time * 0.9 + b.phase) * 24;
    const by = b.baseY + Math.sin(time * 2.4 + b.phase) * 14;
    const vy = Math.cos(time * 2.4 + b.phase) * 65;
    drawBirdCharacter(ctx, bx, by, vy, b.color, time, 0, 0, true, false, b.color === 0);
  }

  // Gentle meadow horizon bar at bottom
  drawScrollingMeadow(ctx, time * 68, WORLD_HEIGHT - 44);
}

function drawScrollingMeadow(ctx: CanvasRenderingContext2D, scroll: number, groundY: number) {
  const h = WORLD_HEIGHT - groundY;
  // Soil body
  ctx.fillStyle = '#D97706';
  ctx.fillRect(0, groundY, WORLD_WIDTH, h);
  ctx.fillStyle = '#B45309';
  ctx.fillRect(0, groundY + 18, WORLD_WIDTH, h - 18);

  // Grass top turf
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(0, groundY, WORLD_WIDTH, 18);

  // Diagonal grass stripes scrolling smoothly
  ctx.fillStyle = '#4ADE80';
  const tileW = 36;
  const offset = ((scroll % tileW) + tileW) % tileW;
  for (let x = -tileW; x < WORLD_WIDTH + tileW; x += tileW) {
    ctx.beginPath();
    ctx.moveTo(x - offset, groundY);
    ctx.lineTo(x - offset + 18, groundY);
    ctx.lineTo(x - offset + 8, groundY + 18);
    ctx.lineTo(x - offset - 10, groundY + 18);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle scrolling soil pebbles for richer hand-crafted meadow floor
  ctx.fillStyle = 'rgba(254, 243, 199, 0.16)';
  const pebbleSpan = 96;
  const pOff = ((scroll * 0.9) % pebbleSpan + pebbleSpan) % pebbleSpan;
  for (let x = -pebbleSpan; x < WORLD_WIDTH + pebbleSpan; x += pebbleSpan) {
    ctx.beginPath();
    ctx.ellipse(x - pOff + 26, groundY + 38, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(x - pOff + 72, groundY + 54, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp ink separator lines
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(WORLD_WIDTH, groundY);
  ctx.moveTo(0, groundY + 18);
  ctx.lineTo(WORLD_WIDTH, groundY + 18);
  ctx.stroke();
}

export function drawGameWorld(
  ctx: CanvasRenderingContext2D,
  world: GameWorldSnapshot,
  selfId: string,
  particles: ParticlePool,
  time: number,
  shakeX: number,
  shakeY: number,
  visibleLeft = 0,
  visibleRight = WORLD_WIDTH,
): void {
  ctx.save();
  ctx.translate(shakeX, shakeY);

  if (world.gameId === 'flappy') {
    drawFlappyWorld(ctx, world, selfId, time, visibleLeft, visibleRight);
  } else if (world.gameId === 'hopper') {
    drawHopperWorld(ctx, world, selfId, time, visibleLeft, visibleRight);
  } else if (world.gameId === 'sprint') {
    drawSprintWorld(ctx, world, selfId, time, visibleLeft, visibleRight);
  } else {
    drawStarsWorld(ctx, world, selfId, time, visibleLeft, visibleRight);
  }

  particles.draw(ctx);
  ctx.restore();
}

function getLeaderId(players: NetPlayerState[]): string | null {
  if (players.length <= 1) return null;
  let best: NetPlayerState | null = null;
  for (const p of players) {
    if (!best || p.score > best.score) best = p;
  }
  return best && best.score > 0 ? best.id : null;
}

function drawFlappyWorld(
  ctx: CanvasRenderingContext2D,
  world: GameWorldSnapshot,
  selfId: string,
  time: number,
  visibleLeft: number,
  visibleRight: number,
) {
  drawSkyBackdrop(ctx, world.worldScroll, time, false);

  // Pipes
  for (const pipe of world.pipes) {
    if (pipe.x + pipe.width + 28 < visibleLeft || pipe.x - 28 > visibleRight) continue;
    const gapTop = pipe.gapY - pipe.gapHeight / 2;
    const gapBottom = pipe.gapY + pipe.gapHeight / 2;
    const mainColor = pipe.moving ? '#0EA5E9' : '#10B981';
    const hiColor = pipe.moving ? '#7DD3FC' : '#6EE7B7';
    const shadeColor = pipe.moving ? '#0369A1' : '#047857';

    // Top shaft
    if (gapTop > 0) {
      drawPipeSegment(ctx, pipe.x, -4, pipe.width, gapTop + 4, mainColor, hiColor, shadeColor, 'bottom');
    }
    // Bottom shaft
    if (gapBottom < FLAPPY_GROUND_Y) {
      drawPipeSegment(ctx, pipe.x, gapBottom, pipe.width, FLAPPY_GROUND_Y - gapBottom + 2, mainColor, hiColor, shadeColor, 'top');
    }

    // Golden bonus ring
    if (pipe.ringY !== null && !pipe.ringTakenBy.includes(selfId)) {
      const rx = pipe.x + pipe.width / 2;
      const ry = pipe.ringY;
      const pulse = 1 + Math.sin(time * 8 + pipe.id) * 0.08;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawScrollingMeadow(ctx, world.worldScroll, FLAPPY_GROUND_Y);

  // Draw rivals behind self, then self on top + ground altitude shadow + opening tap cue
  const leaderId = getLeaderId(world.players);
  const ordered = [...world.players].sort((a, b) => (a.id === selfId ? 1 : b.id === selfId ? -1 : 0));
  for (const p of ordered) {
    if (p.alive) {
      const altRatio = Math.max(0.25, 1 - (FLAPPY_GROUND_Y - p.y) / 620);
      ctx.fillStyle = `rgba(15, 23, 42, ${0.24 * altRatio})`;
      ctx.beginPath();
      ctx.ellipse(p.x, FLAPPY_GROUND_Y + 6, 18 * altRatio, 4.5 * altRatio, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBirdCharacter(
      ctx,
      p.x,
      p.y,
      p.vy,
      p.colorIndex,
      world.elapsed,
      p.flapImpulseAt,
      p.hitAt,
      p.alive,
      p.id === selfId,
      p.id === leaderId,
      world.players.length > 1 ? p.name : undefined,
    );

    // Friendly floating "KETUK!" cue under player's bird before first flap
    if (p.id === selfId && p.alive && p.flapImpulseAt === 0 && world.elapsed < 2.6) {
      const bob = Math.sin(time * 7) * 5;
      ctx.save();
      ctx.translate(p.x, p.y + 44 + bob);
      ctx.fillStyle = '#FFFBF0';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, -64, -14, 128, 28, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EA580C';
      ctx.font = '800 12px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▲ KETUK TERBANG!', 0, 4);
      ctx.restore();
    }
  }
}

function drawPipeSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  main: string,
  hi: string,
  shade: string,
  lipAt: 'top' | 'bottom',
) {
  ctx.save();
  ctx.fillStyle = main;
  ctx.fillRect(x + 4, y, w - 8, h);
  ctx.fillStyle = hi;
  ctx.fillRect(x + 10, y, 10, h);
  ctx.fillStyle = shade;
  ctx.fillRect(x + w - 16, y, 12, h);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 4, y, w - 8, h);

  // Flared brass-rimmed lip
  const lipH = 26;
  const lipY = lipAt === 'top' ? y : y + h - lipH;
  ctx.fillStyle = main;
  drawRoundedRect(ctx, x - 3, lipY, w + 6, lipH, 5);
  ctx.fill();
  ctx.fillStyle = hi;
  ctx.fillRect(x + 5, lipY + 3, 12, lipH - 6);
  ctx.fillStyle = shade;
  ctx.fillRect(x + w - 12, lipY + 3, 12, lipH - 6);
  drawRoundedRect(ctx, x - 3, lipY, w + 6, lipH, 5);
  ctx.stroke();
  ctx.restore();
}

function drawHopperWorld(
  ctx: CanvasRenderingContext2D,
  world: GameWorldSnapshot,
  selfId: string,
  time: number,
  visibleLeft = 0,
  visibleRight = WORLD_WIDTH,
) {
  drawSkyBackdrop(ctx, world.worldScroll, time, true);

  // Sky bridge stone arches
  ctx.save();
  ctx.fillStyle = '#CBD5E1';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillRect(0, HOPPER_FLOOR_Y, WORLD_WIDTH, WORLD_HEIGHT - HOPPER_FLOOR_Y);
  // Warm wooden plank deck
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, HOPPER_FLOOR_Y, WORLD_WIDTH, 18);
  ctx.strokeRect(-2, HOPPER_FLOOR_Y, WORLD_WIDTH + 4, 18);
  // Plank seams
  ctx.lineWidth = 2;
  for (let x = 24; x < WORLD_WIDTH; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, HOPPER_FLOOR_Y);
    ctx.lineTo(x, HOPPER_FLOOR_Y + 18);
    ctx.stroke();
  }
  // Stone arch cutouts below deck
  ctx.fillStyle = '#38BDF8';
  for (let x = 70; x < WORLD_WIDTH; x += 160) {
    ctx.beginPath();
    ctx.arc(x, WORLD_HEIGHT + 8, 46, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Collectible stars
  for (const s of world.stars) {
    const bob = Math.sin(time * 5 + s.id) * 5;
    drawStarShape(ctx, s.x, s.y + bob, s.isSuper ? 18 : 13, s.isSuper ? '#F97316' : '#FACC15', time * 1.6);
  }

  // Hazards & their visible windup telegraphs
  for (const h of world.hazards) {
    if (h.telegraph > 0) {
      const ratio = 1 - h.telegraph / h.maxTelegraph;
      ctx.save();
      if (h.kind === 'meteor') {
        // Vertical warning beam + pulsing ground impact ring
        ctx.fillStyle = `rgba(244, 63, 94, ${0.14 + ratio * 0.24})`;
        ctx.fillRect(h.targetX - h.radius, 0, h.radius * 2, HOPPER_FLOOR_Y);
        ctx.strokeStyle = '#E11D48';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(h.targetX, HOPPER_FLOOR_Y - 2, h.radius * (1.2 - ratio * 0.35), 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Exclamation badge at top
        ctx.fillStyle = '#F43F5E';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(h.targetX, 42, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 18px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', h.targetX, 48);
      } else {
        // Edge warning chevron clamped cleanly inside visible mobile camera bounds!
        const isLeft = h.x < WORLD_WIDTH / 2;
        const wx = isLeft
          ? Math.max(34, visibleLeft + 34)
          : Math.min(WORLD_WIDTH - 34, visibleRight - 34);
        ctx.fillStyle = h.kind === 'sawblade' ? '#F43F5E' : '#F97316';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(wx, h.y, 17 + Math.sin(time * 24) * 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 16px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isLeft ? '>>' : '<<', wx, h.y + 6);
      }
      ctx.restore();
      continue;
    }

    // Active hazard body
    ctx.save();
    ctx.translate(h.x, h.y);
    if (h.kind === 'meteor') {
      // Flame trail
      ctx.fillStyle = 'rgba(249, 115, 22, 0.72)';
      ctx.beginPath();
      ctx.moveTo(-h.radius * 0.85, -4);
      ctx.lineTo(0, -h.radius * 2.7);
      ctx.lineTo(h.radius * 0.85, -4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.arc(-5, 4, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (h.kind === 'sawblade') {
      ctx.rotate(time * 14);
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        const b = a + Math.PI / 8;
        if (i === 0) ctx.moveTo(Math.cos(a) * (h.radius + 5), Math.sin(a) * (h.radius + 5));
        else ctx.lineTo(Math.cos(a) * (h.radius + 5), Math.sin(a) * (h.radius + 5));
        ctx.lineTo(Math.cos(b) * (h.radius - 5), Math.sin(b) * (h.radius - 5));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Bouncing magma orb
      ctx.fillStyle = '#EA580C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(-4, -4, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Players
  const leaderId = getLeaderId(world.players);
  const ordered = [...world.players].sort((a, b) => (a.id === selfId ? 1 : b.id === selfId ? -1 : 0));
  for (const p of ordered) {
    drawRunnerCharacter(ctx, p, p.id === selfId, p.id === leaderId, world.elapsed, world.players.length > 1);
  }
}

function drawRunnerCharacter(
  ctx: CanvasRenderingContext2D,
  p: NetPlayerState,
  isSelf: boolean,
  isLeader: boolean,
  elapsed: number,
  showLabel: boolean,
) {
  const pal = getColor(p.colorIndex);
  const sinceJump = Math.max(0, elapsed - p.flapImpulseAt);
  const jumpStretch = sinceJump < 0.16 ? Math.sin((sinceJump / 0.16) * Math.PI) : 0;
  const stride = Math.abs(p.vx) > 20 ? Math.sin(p.x * 0.12) * 5 : 0;

  ctx.save();
  ctx.translate(p.x, p.y);
  if (!p.alive) ctx.globalAlpha = 0.25;
  else if (p.invulnTimer > 0 && Math.floor(elapsed * 14) % 2 === 0) ctx.globalAlpha = 0.6;

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, HOPPER_FLOOR_Y - p.y, 16, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(p.facing * (1 - jumpStretch * 0.14), 1 + jumpStretch * 0.18);

  // Little boots
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-6 + stride, 15, 6, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(6 - stride, 15, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Round hooded runner body
  ctx.fillStyle = pal.body;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, HOPPER_PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Scarf / visor highlight
  ctx.fillStyle = pal.belly;
  ctx.beginPath();
  ctx.ellipse(4, 2, 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(7, -3, 2.5, 0, Math.PI * 2);
  ctx.arc(13, -3, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (isSelf && p.alive) {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(-6, -34);
    ctx.lineTo(6, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (showLabel) {
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.strokeText(p.name, 0, isSelf ? -40 : -26);
    ctx.fillStyle = isLeader ? '#FDE047' : '#FFFFFF';
    ctx.fillText(p.name, 0, isSelf ? -40 : -26);
  }
  ctx.restore();
}

function drawSprintWorld(
  ctx: CanvasRenderingContext2D,
  world: GameWorldSnapshot,
  selfId: string,
  time: number,
  visibleLeft = 0,
  visibleRight = WORLD_WIDTH,
) {
  drawSkyBackdrop(ctx, world.worldScroll, time, false);

  const trackLeft = 100;
  const trackRight = WORLD_WIDTH - 96;
  const trackW = trackRight - trackLeft;

  // Raceway deck panel
  ctx.save();
  ctx.fillStyle = 'rgba(255, 251, 240, 0.88)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 56, 86, WORLD_WIDTH - 112, WORLD_HEIGHT - 170, 18);
  ctx.fill();
  ctx.stroke();

  // Distance marker vertical guides (25m, 50m, 75m, 100m FINISH)
  for (const m of [0, 25, 50, 75, 100]) {
    const mx = trackLeft + (m / SPRINT_TRACK_LENGTH) * trackW;
    ctx.strokeStyle = m === 100 ? '#1E293B' : 'rgba(30, 41, 59, 0.16)';
    ctx.lineWidth = m === 100 ? 4 : 2;
    ctx.setLineDash(m === 100 ? [] : [6, 6]);
    ctx.beginPath();
    ctx.moveTo(mx, 92);
    ctx.lineTo(mx, WORLD_HEIGHT - 92);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#475569';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(m === 100 ? 'FINIS' : `${m}m`, mx, 106);
  }

  // Checkered finish ribbon
  const finishX = trackRight;
  for (let row = 0; row < 18; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#1E293B' : '#FFFFFF';
      ctx.fillRect(finishX + col * 8, 112 + row * 19, 8, 19);
    }
  }

  // Lanes & player sky-gliders
  for (const p of world.players) {
    const pal = getColor(p.colorIndex);
    const gx = trackLeft + (p.x / SPRINT_TRACK_LENGTH) * trackW;
    const gy = p.y;

    // Lane baseline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(trackLeft, gy + 12);
    ctx.lineTo(trackRight, gy + 12);
    ctx.stroke();

    // Boost flame plume when moving fast
    if (p.vx > 8 && p.overheatTimer <= 0) {
      ctx.fillStyle = p.vx > 18 ? '#F97316' : '#FACC15';
      ctx.beginPath();
      ctx.moveTo(gx - 18, gy - 6);
      ctx.lineTo(gx - 28 - p.vx * 1.1, gy);
      ctx.lineTo(gx - 18, gy + 6);
      ctx.closePath();
      ctx.fill();
    }

    // Overheat steam puff
    if (p.overheatTimer > 0) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.beginPath();
      ctx.arc(gx, gy, 24 + Math.sin(time * 24) * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sky glider silhouette
    ctx.save();
    ctx.translate(gx, gy + Math.sin(time * 8 + p.colorIndex) * 2.5);
    ctx.fillStyle = p.overheatTimer > 0 ? '#F43F5E' : pal.body;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-16, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing accent
    ctx.fillStyle = pal.belly;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -6);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Name & meters label (pinned softly inside visible left edge on zoomed mobile)
    ctx.font = p.id === selfId ? '800 13px "Plus Jakarta Sans", sans-serif' : '700 12px "Plus Jakarta Sans", sans-serif';
    const labelX = visibleLeft > 10 ? Math.max(trackLeft - 10, visibleLeft + 68) : trackLeft - 10;
    ctx.textAlign = 'right';
    ctx.fillStyle = p.id === selfId ? '#EA580C' : '#1E293B';
    ctx.fillText(p.name.slice(0, 9), labelX, gy + 4);
  }
  ctx.restore();

  // Integrated Rhythm Boost Meter anchored to visible camera center (huge & readable on phones!)
  const visibleW = Math.max(320, visibleRight - visibleLeft);
  const barW = Math.min(460, visibleW - 44);
  const barH = 38;
  const barX = visibleLeft + (visibleW - barW) / 2;
  const barY = WORLD_HEIGHT - 68;

  ctx.save();
  // Frame
  ctx.fillStyle = '#FFFBF0';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, barX - 8, barY - 8, barW + 16, barH + 16, 14);
  ctx.fill();
  ctx.stroke();

  // Zones: Amber (0..0.38), Green TURBO (0.38..0.64), Amber (0.64..0.80), Red OVERHEAT (0.80..1.0)
  ctx.fillStyle = '#FDE68A';
  ctx.fillRect(barX, barY, barW * 0.38, barH);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(barX + barW * 0.38, barY, barW * 0.26, barH);
  ctx.fillStyle = '#FDE68A';
  ctx.fillRect(barX + barW * 0.64, barY, barW * 0.16, barH);
  ctx.fillStyle = '#F43F5E';
  ctx.fillRect(barX + barW * 0.80, barY, barW * 0.20, barH);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(barX, barY, barW, barH);

  // Zone labels
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('TURBO 2X', barX + barW * 0.51, barY + 24);
  ctx.fillText('PANAS!', barX + barW * 0.90, barY + 24);

  // Moving needle
  const needleX = barX + world.rhythmPhase * barW;
  ctx.fillStyle = '#1E293B';
  drawRoundedRect(ctx, needleX - 5.5, barY - 7, 11, barH + 14, 4);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(needleX - 1.8, barY - 3, 3.6, barH + 6);
  ctx.restore();
}

function drawStarsWorld(
  ctx: CanvasRenderingContext2D,
  world: GameWorldSnapshot,
  selfId: string,
  time: number,
  visibleLeft = 0,
  visibleRight = WORLD_WIDTH,
) {
  // Deep sky cloud sea around the stone sky-plaza
  const bg = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  bg.addColorStop(0, '#0284C7');
  bg.addColorStop(1, '#38BDF8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  for (let i = 0; i < 6; i++) {
    drawCloud(ctx, 80 + i * 170, i % 2 === 0 ? 32 : WORLD_HEIGHT - 22, 0.9, 0.6);
  }

  // Sunlit stone sky-plaza floor
  const pad = STARS_ARENA_PADDING - 18;
  ctx.save();
  ctx.fillStyle = '#FEF9EC';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, pad, pad, WORLD_WIDTH - pad * 2, WORLD_HEIGHT - pad * 2, 24);
  ctx.fill();
  ctx.stroke();

  // Subtle geometric stone plaza inlays
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 115, 0, Math.PI * 2);
  ctx.moveTo(pad + 18, WORLD_HEIGHT / 2);
  ctx.lineTo(WORLD_WIDTH - pad - 18, WORLD_HEIGHT / 2);
  ctx.moveTo(WORLD_WIDTH / 2, pad + 18);
  ctx.lineTo(WORLD_WIDTH / 2, WORLD_HEIGHT - pad - 18);
  ctx.stroke();
  ctx.restore();

  // Stars & Super Comets
  for (const s of world.stars) {
    const pulse = 1 + Math.sin(time * 7 + s.id) * 0.12;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(pulse, pulse);
    if (s.isSuper) {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    drawStarShape(ctx, 0, 0, s.isSuper ? 18 : 13, s.isSuper ? '#F97316' : '#FACC15', time * 1.8 + s.id);
    ctx.restore();
  }

  // Off-screen star directional hints on zoomed portrait mobile viewports
  if (visibleRight - visibleLeft < WORLD_WIDTH - 40) {
    const offLeft = world.stars.find((s) => s.x < visibleLeft + 12);
    const offRight = world.stars.find((s) => s.x > visibleRight - 12);
    const drawEdgeStarCue = (x: number, y: number, dir: -1 | 1, isSuper: boolean) => {
      ctx.save();
      ctx.translate(x, Math.max(96, Math.min(WORLD_HEIGHT - 96, y)));
      ctx.fillStyle = isSuper ? '#F97316' : '#FACC15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(dir * 12, 0);
      ctx.lineTo(-dir * 8, -9);
      ctx.lineTo(-dir * 8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    if (offLeft) drawEdgeStarCue(visibleLeft + 24, offLeft.y, -1, offLeft.isSuper);
    if (offRight) drawEdgeStarCue(visibleRight - 24, offRight.y, 1, offRight.isSuper);
  }

  // 3 Distinct Hazard Drones
  for (const d of world.drones) {
    ctx.save();
    // Charger visible sightline windup telegraph
    if (d.kind === 'charger' && d.state === 'windup') {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + d.chargeDirX * 520, d.y + d.chargeDirY * 520);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(d.x, d.y);
    if (d.kind === 'chaser') {
      // Red spiky drone
      ctx.rotate(d.angle);
      ctx.fillStyle = '#F43F5E';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const b = a + Math.PI / 6;
        if (i === 0) ctx.moveTo(Math.cos(a) * (d.radius + 5), Math.sin(a) * (d.radius + 5));
        else ctx.lineTo(Math.cos(a) * (d.radius + 5), Math.sin(a) * (d.radius + 5));
        ctx.lineTo(Math.cos(b) * (d.radius - 4), Math.sin(b) * (d.radius - 4));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF1F2';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'orbiter') {
      // Amber sentinel ring
      ctx.rotate(-d.angle * 2);
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-d.radius + 4, -3, (d.radius - 4) * 2, 6);
    } else {
      // Violet angular charger
      const aimAngle = Math.atan2(d.chargeDirY, d.chargeDirX);
      ctx.rotate(aimAngle);
      ctx.fillStyle = d.state === 'windup' ? '#F43F5E' : '#8B5CF6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(d.radius + 7, 0);
      ctx.lineTo(-d.radius, -d.radius + 2);
      ctx.lineTo(-d.radius + 6, 0);
      ctx.lineTo(-d.radius, d.radius - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Top-down players
  const leaderId = getLeaderId(world.players);
  const ordered = [...world.players].sort((a, b) => (a.id === selfId ? 1 : b.id === selfId ? -1 : 0));
  for (const p of ordered) {
    const pal = getColor(p.colorIndex);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.invulnTimer > 0 && Math.floor(world.elapsed * 14) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    // Dash cooldown radial ring around self
    if (p.id === selfId) {
      const readyRatio = 1 - Math.min(1, p.dashCooldown / 1.15);
      ctx.strokeStyle = readyRatio >= 1 ? '#10B981' : '#94A3B8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * readyRatio);
      ctx.stroke();
    }

    ctx.fillStyle = pal.body;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes facing movement
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(p.facing * 5, -3, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(p.facing * 6.5, -3, 2, 0, Math.PI * 2);
    ctx.fill();

    // Name tag
    if (world.players.length > 1 || p.id === selfId) {
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = INK;
      ctx.strokeText(p.name, 0, -25);
      ctx.fillStyle = p.id === leaderId ? '#FDE047' : '#FFFFFF';
      ctx.fillText(p.name, 0, -25);
    }
    ctx.restore();
  }
}
