import type {
  PlayerComparisonBundle,
  PlayerProfileFull,
  PlayerSkinContract,
  TeamComparisonBundle,
} from '../types/rivalzCore';
import { loadCachedMinecraftSkinCanvas } from '../engine/minecraft/MinecraftSkinEngine';
import { formatNullableNumber, formatPlaytimeSeconds } from './security';

function triggerDownload(canvas: HTMLCanvasElement, filename: string): boolean {
  try {
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

function drawMinecraftFace(
  ctx: CanvasRenderingContext2D,
  skinCanvas: HTMLCanvasElement,
  x: number,
  y: number,
  size: number,
): void {
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(skinCanvas, 8, 8, 8, 8, x, y, size, size);
  ctx.drawImage(skinCanvas, 40, 8, 8, 8, x, y, size, size);
  ctx.imageSmoothingEnabled = prevSmooth;
}

function drawImageLoaded(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawStatCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  value: string,
  align: CanvasTextAlign = 'left',
  accentColor = '#F4F2F7',
): void {
  ctx.textAlign = align;
  ctx.fillStyle = '#726E7C';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(label.toUpperCase(), x, y);
  ctx.fillStyle = accentColor;
  ctx.font = '700 28px "Manrope", system-ui, sans-serif';
  ctx.fillText(value, x, y + 32);
}

export async function downloadPlayerVersusPoster(
  bundle: PlayerComparisonBundle,
  stageSnapshotDataUrl?: string | null,
): Promise<boolean> {
  const W = 1280;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Background
  ctx.fillStyle = '#07060A';
  ctx.fillRect(0, 0, W, H);

  // Subtle side lighting ambience
  const leftGrad = ctx.createRadialGradient(260, 340, 20, 260, 340, 420);
  leftGrad.addColorStop(0, 'rgba(168, 85, 247, 0.22)');
  leftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, W, H);

  const rightGrad = ctx.createRadialGradient(W - 260, 340, 20, W - 260, 340, 420);
  rightGrad.addColorStop(0, 'rgba(242, 188, 69, 0.16)');
  rightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(0, 0, W, H);

  // Composite WebGL snapshot if provided
  if (stageSnapshotDataUrl) {
    const stageImg = await drawImageLoaded(stageSnapshotDataUrl);
    if (stageImg) {
      const scale = Math.min(W / stageImg.width, (H - 170) / stageImg.height);
      const dw = stageImg.width * scale;
      const dh = stageImg.height * scale;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(stageImg, (W - dw) / 2, 74, dw, dh);
      ctx.globalAlpha = 1;
    }
  }

  // Framing borders & center VS line
  ctx.strokeStyle = 'rgba(244, 242, 247, 0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(32, 28, W - 64, H - 56);

  // Header
  ctx.fillStyle = '#A855F7';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('RIVALZ SMP · PLAYER VS PLAYER', 56, 68);
  ctx.fillStyle = '#726E7C';
  ctx.textAlign = 'right';
  ctx.fillText('PLAY.RIVALZSMP.FUN', W - 56, 68);

  // Center VS watermark
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(244, 242, 247, 0.08)';
  ctx.font = '700 138px "Pixelify Sans", "Silkscreen", monospace';
  ctx.fillText('VS', W / 2, 340);

  const [leftSkin, rightSkin] = await Promise.all([
    loadCachedMinecraftSkinCanvas(bundle.left.skin),
    loadCachedMinecraftSkinCanvas(bundle.right.skin),
  ]);

  // Left portrait + identity
  drawMinecraftFace(ctx, leftSkin, 56, 110, 88);
  ctx.strokeStyle = '#A855F7';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 110, 88, 88);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F2F7';
  ctx.font = '700 38px "Pixelify Sans", "Silkscreen", monospace';
  ctx.fillText(bundle.left.username, 164, 152);
  ctx.fillStyle = '#A855F7';
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${bundle.left.elo.division?.name ?? 'UNRANKED'} · ${bundle.left.team?.name ?? 'Independent'}`,
    164,
    182,
  );

  // Right portrait + identity
  drawMinecraftFace(ctx, rightSkin, W - 56 - 88, 110, 88);
  ctx.strokeStyle = '#F2BC45';
  ctx.strokeRect(W - 56 - 88, 110, 88, 88);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F4F2F7';
  ctx.font = '700 38px "Pixelify Sans", "Silkscreen", monospace';
  ctx.fillText(bundle.right.username, W - 164, 152);
  ctx.fillStyle = '#F2BC45';
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${bundle.right.elo.division?.name ?? 'UNRANKED'} · ${bundle.right.team?.name ?? 'Independent'}`,
    W - 164,
    182,
  );

  // Bottom dark telemetry panel
  ctx.fillStyle = 'rgba(8, 7, 11, 0.92)';
  ctx.fillRect(32, H - 210, W - 64, 182);
  ctx.strokeStyle = 'rgba(244, 242, 247, 0.14)';
  ctx.beginPath();
  ctx.moveTo(32, H - 210);
  ctx.lineTo(W - 32, H - 210);
  ctx.stroke();

  const rowY1 = H - 172;
  const rowY2 = H - 96;
  drawStatCell(
    ctx,
    64,
    rowY1,
    'ELO RATING',
    formatNullableNumber(bundle.left.elo.current),
    'left',
    '#A855F7',
  );
  drawStatCell(
    ctx,
    260,
    rowY1,
    'RANKED SMP',
    bundle.left.ranked?.position && bundle.left.ranked.position > 0
      ? `#${bundle.left.ranked.position}`
      : 'UNRANKED',
    'left',
  );
  drawStatCell(
    ctx,
    64,
    rowY2,
    'K/D RATIO',
    formatNullableNumber(bundle.left.combat.ordinaryKd, 2),
    'left',
  );
  drawStatCell(
    ctx,
    260,
    rowY2,
    'ACTIVE TIME',
    formatPlaytimeSeconds(bundle.left.activity.activePlaytimeSeconds),
    'left',
  );

  // Center H2H record
  ctx.textAlign = 'center';
  ctx.fillStyle = '#726E7C';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText('VERIFIED HEAD-TO-HEAD', W / 2, rowY1);
  ctx.fillStyle = '#F4F2F7';
  ctx.font = '800 36px "Manrope", system-ui, sans-serif';
  ctx.fillText(
    `${bundle.headToHead.leftVictories} — ${bundle.headToHead.rightVictories}`,
    W / 2,
    rowY1 + 38,
  );
  ctx.fillStyle = '#A4A0AC';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${bundle.headToHead.totalEncounters} ENCOUNTERS RECORDED`,
    W / 2,
    rowY2 + 12,
  );

  drawStatCell(
    ctx,
    W - 64,
    rowY1,
    'ELO RATING',
    formatNullableNumber(bundle.right.elo.current),
    'right',
    '#F2BC45',
  );
  drawStatCell(
    ctx,
    W - 260,
    rowY1,
    'RANKED SMP',
    bundle.right.ranked?.position && bundle.right.ranked.position > 0
      ? `#${bundle.right.ranked.position}`
      : 'UNRANKED',
    'right',
  );
  drawStatCell(
    ctx,
    W - 64,
    rowY2,
    'K/D RATIO',
    formatNullableNumber(bundle.right.combat.ordinaryKd, 2),
    'right',
  );
  drawStatCell(
    ctx,
    W - 260,
    rowY2,
    'ACTIVE TIME',
    formatPlaytimeSeconds(bundle.right.activity.activePlaytimeSeconds),
    'right',
  );

  return triggerDownload(
    canvas,
    `rivalz-vs-${bundle.left.username.toLowerCase()}-${bundle.right.username.toLowerCase()}.png`,
  );
}

export async function downloadTeamVersusPoster(
  bundle: TeamComparisonBundle,
  stageSnapshotDataUrl?: string | null,
): Promise<boolean> {
  const W = 1280;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#07060A';
  ctx.fillRect(0, 0, W, H);

  if (stageSnapshotDataUrl) {
    const stageImg = await drawImageLoaded(stageSnapshotDataUrl);
    if (stageImg) {
      const scale = Math.min(W / stageImg.width, (H - 180) / stageImg.height);
      const dw = stageImg.width * scale;
      const dh = stageImg.height * scale;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(stageImg, (W - dw) / 2, 74, dw, dh);
      ctx.globalAlpha = 1;
    }
  }

  ctx.strokeStyle = 'rgba(244, 242, 247, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(32, 28, W - 64, H - 56);

  ctx.fillStyle = '#A855F7';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('RIVALZ SMP · TEAM VS TEAM', 56, 68);
  ctx.fillStyle = '#726E7C';
  ctx.textAlign = 'right';
  ctx.fillText('PLAY.RIVALZSMP.FUN', W - 56, 68);

  // Team titles + leader portraits
  const leftLeaderSkin: PlayerSkinContract = bundle.left.leader.skin;
  const rightLeaderSkin: PlayerSkinContract = bundle.right.leader.skin;
  const [lCanvas, rCanvas] = await Promise.all([
    loadCachedMinecraftSkinCanvas(leftLeaderSkin),
    loadCachedMinecraftSkinCanvas(rightLeaderSkin),
  ]);

  drawMinecraftFace(ctx, lCanvas, 56, 108, 72);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F2F7';
  ctx.font = '700 34px "Pixelify Sans", "Silkscreen", monospace';
  ctx.fillText(bundle.left.name, 146, 144);
  ctx.fillStyle = '#A855F7';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(
    `OWNER ${bundle.left.leader.username} · ${bundle.left.roster.length} MEMBERS`,
    146,
    170,
  );

  drawMinecraftFace(ctx, rCanvas, W - 56 - 72, 108, 72);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F4F2F7';
  ctx.font = '700 34px "Pixelify Sans", "Silkscreen", monospace';
  ctx.fillText(bundle.right.name, W - 146, 144);
  ctx.fillStyle = '#F2BC45';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(
    `OWNER ${bundle.right.leader.username} · ${bundle.right.roster.length} MEMBERS`,
    W - 146,
    170,
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(244, 242, 247, 0.08)';
  ctx.font = '700 120px "Pixelify Sans", "Silkscreen", monospace';
  ctx.fillText('VS', W / 2, 330);

  ctx.fillStyle = 'rgba(8, 7, 11, 0.92)';
  ctx.fillRect(32, H - 205, W - 64, 177);
  ctx.strokeStyle = 'rgba(244, 242, 247, 0.14)';
  ctx.beginPath();
  ctx.moveTo(32, H - 205);
  ctx.lineTo(W - 32, H - 205);
  ctx.stroke();

  const rowY1 = H - 168;
  const rowY2 = H - 92;

  drawStatCell(
    ctx,
    64,
    rowY1,
    'TEAM ELO',
    formatNullableNumber(bundle.left.teamElo),
    'left',
    '#A855F7',
  );
  drawStatCell(
    ctx,
    260,
    rowY1,
    'ROSTER SIZE',
    String(bundle.left.roster.length),
    'left',
  );
  drawStatCell(
    ctx,
    64,
    rowY2,
    'LIFETIME K/D',
    formatNullableNumber(bundle.left.combat.lifetimeKd, 2),
    'left',
  );
  drawStatCell(
    ctx,
    260,
    rowY2,
    'WIN RATE',
    bundle.left.combat.ratedWinRatePct !== null
      ? `${bundle.left.combat.ratedWinRatePct.toFixed(1)}%`
      : '—',
    'left',
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = '#726E7C';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText('TEAM HEAD-TO-HEAD', W / 2, rowY1);
  ctx.fillStyle = '#F4F2F7';
  ctx.font = '800 36px "Manrope", system-ui, sans-serif';
  ctx.fillText(
    `${bundle.headToHead.leftVictories} — ${bundle.headToHead.rightVictories}`,
    W / 2,
    rowY1 + 38,
  );
  ctx.fillStyle = '#A4A0AC';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${bundle.headToHead.totalEncounters} TEAM CLASHES`,
    W / 2,
    rowY2 + 12,
  );

  drawStatCell(
    ctx,
    W - 64,
    rowY1,
    'TEAM ELO',
    formatNullableNumber(bundle.right.teamElo),
    'right',
    '#F2BC45',
  );
  drawStatCell(
    ctx,
    W - 260,
    rowY1,
    'ROSTER SIZE',
    String(bundle.right.roster.length),
    'right',
  );
  drawStatCell(
    ctx,
    W - 64,
    rowY2,
    'LIFETIME K/D',
    formatNullableNumber(bundle.right.combat.lifetimeKd, 2),
    'right',
  );
  drawStatCell(
    ctx,
    W - 260,
    rowY2,
    'WIN RATE',
    bundle.right.combat.ratedWinRatePct !== null
      ? `${bundle.right.combat.ratedWinRatePct.toFixed(1)}%`
      : '—',
    'right',
  );

  return triggerDownload(
    canvas,
    `rivalz-teams-${bundle.left.name.toLowerCase().replace(/\s+/g, '-')}-vs-${bundle.right.name.toLowerCase().replace(/\s+/g, '-')}.png`,
  );
}

export async function downloadPlayerCareerCard(
  profile: PlayerProfileFull,
  stageSnapshotDataUrl?: string | null,
): Promise<boolean> {
  const W = 900;
  const H = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#07060A';
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 340, 30, W / 2, 340, 420);
  glow.addColorStop(0, 'rgba(132, 41, 232, 0.24)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  if (stageSnapshotDataUrl) {
    const stageImg = await drawImageLoaded(stageSnapshotDataUrl);
    if (stageImg) {
      const scale = Math.min((W - 80) / stageImg.width, 520 / stageImg.height);
      const dw = stageImg.width * scale;
      const dh = stageImg.height * scale;
      ctx.drawImage(stageImg, (W - dw) / 2, 130, dw, dh);
    }
  }

  ctx.strokeStyle = 'rgba(244, 242, 247, 0.14)';
  ctx.strokeRect(32, 32, W - 64, H - 64);

  const skinCanvas = await loadCachedMinecraftSkinCanvas(profile.skin);
  drawMinecraftFace(ctx, skinCanvas, 58, 62, 72);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#A855F7';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText('RIVALZ SMP · CAREER RECORD', 150, 82);
  ctx.fillStyle = '#F4F2F7';
  ctx.font = '700 38px "Pixelify Sans", "Silkscreen", monospace';
  ctx.fillText(profile.username, 150, 124);

  ctx.fillStyle = 'rgba(8, 7, 11, 0.94)';
  ctx.fillRect(32, H - 390, W - 64, 358);
  ctx.strokeStyle = 'rgba(244, 242, 247, 0.14)';
  ctx.beginPath();
  ctx.moveTo(32, H - 390);
  ctx.lineTo(W - 32, H - 390);
  ctx.stroke();

  const cols = [64, 340, 620];
  const r1 = H - 336;
  const r2 = H - 216;
  const r3 = H - 96;

  drawStatCell(
    ctx,
    cols[0],
    r1,
    'RANKED SMP',
    profile.ranked?.position && profile.ranked.position > 0
      ? `#${profile.ranked.position}`
      : 'UNRANKED',
    'left',
    '#F2BC45',
  );
  drawStatCell(
    ctx,
    cols[1],
    r1,
    'PLAYER ELO',
    formatNullableNumber(profile.elo.current),
    'left',
    '#A855F7',
  );
  drawStatCell(
    ctx,
    cols[2],
    r1,
    'PEAK ELO',
    formatNullableNumber(profile.elo.highest),
  );

  drawStatCell(
    ctx,
    cols[0],
    r2,
    'K/D RATIO',
    formatNullableNumber(profile.combat.ordinaryKd, 2),
  );
  drawStatCell(
    ctx,
    cols[1],
    r2,
    'ACTIVE PLAYTIME',
    formatPlaytimeSeconds(profile.activity.activePlaytimeSeconds),
  );
  drawStatCell(
    ctx,
    cols[2],
    r2,
    'BLOCKS MINED',
    formatNullableNumber(profile.vanillaHighlights?.blocksMinedTotal ?? null),
  );

  drawStatCell(
    ctx,
    cols[0],
    r3,
    'TEAM',
    profile.team?.name ?? 'Independent',
  );
  drawStatCell(
    ctx,
    cols[1],
    r3,
    'ADVANCEMENTS',
    String(profile.advancements.filter((a) => a.completed).length),
  );
  drawStatCell(ctx, cols[2], r3, 'SERVER', 'play.rivalzsmp.fun');

  return triggerDownload(
    canvas,
    `rivalz-career-${profile.username.toLowerCase()}.png`,
  );
}
