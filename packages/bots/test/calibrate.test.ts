import { describe, it } from 'vitest';
import { STRAINS, teamOf, type Seat } from '@blot/engine';
import { noTrumpFeatures, trumpFeatures } from '../src/evaluate';
import { env, botPlayer, createRng, forcedContract, playOut, randomHands } from './sim';

/** Метод наименьших квадратов с лёгкой регуляризацией. */
function fit(rows: number[][], ys: number[]): number[] {
  const n = rows[0].length;
  const a = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  rows.forEach((x, r) => {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) a[i][j] += x[i] * x[j];
      a[i][n] += x[i] * ys[r];
    }
  });
  for (let i = 1; i < n; i++) a[i][i] += 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      for (let j = c; j <= n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row, i) => row[n] / row[i]);
}

function report(name: string, rows: number[][], ys: number[]): void {
  const w = fit(rows, ys);
  const pred = rows.map((x) => x.reduce((s, v, i) => s + v * w[i], 0));
  const resid = ys.map((y, i) => y - pred[i]);
  const sd = Math.sqrt(resid.reduce((s, r) => s + r * r, 0) / ys.length);
  const mean = ys.reduce((s, y) => s + y, 0) / ys.length;
  console.log(`${name}: n=${ys.length} среднее=${mean.toFixed(1)} разброс остатка=${sd.toFixed(1)}`);
  console.log(`  веса: [${w.map((v) => Math.round(v * 10) / 10).join(', ')}]`);
}

describe.runIf(env('CALIBRATE'))('калибровка оценки руки', () => {
  it('регрессия очков команды по признакам руки заказчика', { timeout: 3_600_000 }, () => {
    const deals = Number(env('CALIBRATE')) > 1 ? Number(env('CALIBRATE')) : 3000;
    const rng = createRng(2024);
    const bot = botPlayer();
    const trumpRows: number[][] = [];
    const trumpYs: number[] = [];
    const ntRows: number[][] = [];
    const ntYs: number[] = [];
    for (let i = 0; i < deals; i++) {
      const hands = randomHands(rng);
      const dealer = (i % 4) as Seat;
      const declarer = ((i >> 2) % 4) as Seat;
      const leadFirst = teamOf(((dealer + 1) % 4) as Seat) === teamOf(declarer);
      for (const strain of STRAINS) {
        const done = playOut(forcedContract(hands, dealer, declarer, strain), [bot, bot, bot, bot], rng);
        const y = done.result!.cardPoints[teamOf(declarer)];
        if (strain === 'NT') {
          ntRows.push(noTrumpFeatures(hands[declarer], leadFirst));
          ntYs.push(y);
        } else {
          trumpRows.push(trumpFeatures(hands[declarer], strain, leadFirst));
          trumpYs.push(y);
        }
      }
    }
    report('козырь', trumpRows, trumpYs);
    report('без козыря', ntRows, ntYs);
  });
});
