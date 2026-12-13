import { driverTurnsPerSecond } from '../drivers';

export interface Motion {
  mph: number;
  whistling: boolean;
  load: number;
}

const driverRadius = 56;
const puffRate = 1.1;
const puffInterval = 1 / (18 * puffRate);

type Pen = CanvasRenderingContext2D;

// Coordinates refer to the original 2000 × 1125 illustration.
const body =
  'M116 828V803L145 793V780L205 776V715L268 635H345L356 644V696H380L372 676V619L402 586L383 594V574L359 571L374 540H417L447 558V538H569V546L638 564L691 556L699 538H839L851 555H888L896 535H961L975 555H997V538H1030L1036 554H1089L1102 538H1246L1260 556H1370L1389 543L1405 552L1420 544L1437 557L1447 546H1607V540H1660V546H1797L1809 576L1757 600V611L1768 617V724H1791V610L1820 563L1855 562L1910 553L1940 542H2000V878H1827L1818 841H1735L1720 864H1691L1678 877H1555L1535 862H1483V851H1459L1443 878H1036L1001 852H929L899 876H388L382 858H303L288 877H246L230 851H211L205 866H131L151 828Z';
const puff =
  'M495 339L503 314L516 296L548 286L568 280L593 284L613 300L618 323L606 346L623 363L606 381L577 387L543 376L523 357Z';

const wheel = (ctx: Pen, x: number, y: number, angle: number) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const [radius, color] of [
    [driverRadius, '#131416'],
    [52, '#a7a29a'],
    [48, '#35383a'],
    [41, '#101112'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = '#46474a';
    ctx.fillRect(-43, -3, 86, 6);
    ctx.rotate(Math.PI / 7);
  }
  ctx.fillStyle = '#37393c';
  ctx.beginPath();
  ctx.arc(0, 0, 44, -1.1, 1.1);
  ctx.fill();
  ctx.fillStyle = '#777575';
  ctx.fillRect(-9, -9, 18, 18);
  ctx.restore();
};

const drivers = (ctx: Pen, first: number, angle: number) => {
  const y = 820;
  for (let i = 0; i < 4; i += 1) {
    wheel(ctx, first + 116 * i, y, angle);
  }
  const x = first + 26 * Math.cos(angle);
  const pin = y + 26 * Math.sin(angle);
  // Fixed length connecting rod with its crosshead constrained to the slide.
  const slide = x + 232 - Math.sqrt(230 ** 2 - (pin - y) ** 2);
  for (const [width, color] of [
    [20, '#151414'],
    [13, '#797775'],
    [5, '#c5c2b5'],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, pin);
    ctx.lineTo(x + 348, pin);
    ctx.moveTo(slide, y);
    ctx.lineTo(x + 232, pin);
    ctx.stroke();
  }
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = '#363534';
    ctx.fillRect(x + 116 * i - 10, pin - 10, 20, 20);
    ctx.fillStyle = '#c5bcab';
    ctx.fillRect(x + 116 * i - 6, pin - 6, 12, 12);
  }
};

export const createScene = (ctx: Pen, image: HTMLImageElement) => {
  const cloud = new Path2D(puff);
  const locomotive = new Path2D(body);
  // Whistle puff birth times on the animation clock, oldest first.
  const puffs: number[] = [];
  let nextPuff: number | undefined;
  return function drawTrain(
    state: Motion,
    turns: number,
    time: number,
    still = false
  ) {
    const angle = -turns * 2 * Math.PI;
    const distance = -angle * driverRadius;
    const plumeRate = 0.32 + driverTurnsPerSecond(state.mph) * 0.14;
    ctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // Reflect each strip at its edge so both ends join as it scrolls.
    const strip = (
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      y: number,
      width: number,
      height: number,
      speed: number
    ) => {
      const offset = Math.floor(distance * speed) % (2 * width);
      for (let x = offset - 2 * width; x < 2000; x += 2 * width) {
        ctx.save();
        ctx.translate(x, y);
        ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
        ctx.translate(2 * width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
        ctx.restore();
      }
    };
    ctx.fillStyle = '#70b4df';
    ctx.fillRect(0, 0, 2000, 80);
    strip(0, 0, 595, 242, 80, 1390, 310, 0.035);
    strip(1190, 342, 620, 192, 365, 1460, 255, 0.16);
    strip(0, 526, 110, 334, 620, 210, 240, 0.91);
    strip(0, 860, 110, 120, 860, 110, 120, 1);
    strip(0, 980, 1000, 145, 980, 1000, 145, 1.15);
    const poleX = (distance * 0.82) % 1240;
    for (let x = poleX - 80; x < 2000; x += 1240) {
      ctx.drawImage(image, 137, 399, 16, 289, x, 454, 16, 280);
      ctx.drawImage(image, 137, 354, 16, 45, x, 411, 16, 45);
      ctx.drawImage(image, 100, 385, 90, 10, x - 37, 443, 90, 10);
    }
    ctx.save();
    ctx.clip(locomotive);
    ctx.drawImage(image, 0, 0);
    ctx.restore();
    // Cover the baked-in rod and steam along the bottom of each driver bank.
    ctx.fillStyle = '#211f1c';
    for (const x of [518, 1076]) {
      ctx.fillRect(x - 58, 794, 464, 55);
      ctx.fillStyle = '#675746';
      ctx.fillRect(x - 58, 849, 464, 28);
      ctx.fillStyle = '#211f1c';
    }
    drivers(ctx, 518, angle);
    drivers(ctx, 1076, angle + 1.7);
    ctx.fillStyle = '#fff5b0';
    ctx.fillRect(368, 555, 10, 13);
    ctx.fillStyle = '#ffc65a99';
    ctx.fillRect(1688, 612, 18, 38);
    const steam = (
      x: number,
      y: number,
      age: number,
      size: number,
      white: boolean
    ) => {
      ctx.save();
      const drift = time - age / (white ? puffRate : plumeRate);
      ctx.translate(
        x + age * (160 + state.mph * 23) + age * 65 * Math.sin(drift * 6),
        y -
          age * (345 - Math.min(state.mph, 60) * 2) +
          age * 28 * Math.cos(drift * 10)
      );
      const scale = size * (0.42 + age * (1.35 + 0.45 * Math.sin(drift * 11)));
      ctx.scale(scale, scale);
      ctx.rotate(0.45 * Math.sin(drift * 5) + age);
      ctx.translate(-557, -336);
      ctx.clip(cloud);
      ctx.globalAlpha = (1 - age * age) * 0.9;
      ctx.drawImage(image, 490, 275, 140, 120, 490, 275, 140, 120);
      ctx.fillStyle = white ? '#fff' : '#30324055';
      ctx.fillRect(490, 275, 140, 120);
      ctx.restore();
    };
    // Keep the plume connected as it stretches back across the boiler.
    for (let i = 23; i >= 0; i -= 1) {
      steam(
        507,
        521,
        (time * 0.32 + turns * 0.14 + i / 24) % 1,
        0.94 + state.load * 0.55,
        false
      );
    }
    if (!state.whistling || still) {
      nextPuff = undefined;
    }
    if (still) {
      puffs.length = 0;
      if (state.whistling) {
        for (let i = 17; i >= 0; i -= 1) {
          steam(1395, 542, i / 18, 0.62, true);
        }
      }
      return;
    }
    if (state.whistling) {
      nextPuff ??= time;
      while (nextPuff <= time) {
        puffs.push(nextPuff);
        nextPuff += puffInterval;
      }
    }
    while (puffs.length && (time - puffs[0]) * puffRate >= 1) {
      puffs.shift();
    }
    for (const birth of puffs) {
      steam(1395, 542, (time - birth) * puffRate, 0.62, true);
    }
  };
};
