import { ADVENTURES, CURRENT_ADVENTURE } from "../src/engine/adventures";
import { playthrough, type PlayStyle } from "../src/engine/autoplay";
import { CLASS_IDS } from "../src/engine/rules";

/** `pnpm balance [runs] [style]`: play the current adventure many times and report how it goes. */
const runs = Number(process.argv[2] ?? 200);
const campaign = ADVENTURES[CURRENT_ADVENTURE];
const mean = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0);
const pct = (ns: number[], p: number) =>
  [...ns].sort((a, b) => a - b)[Math.min(ns.length - 1, Math.floor(ns.length * p))];
const f = (n: number) => n.toFixed(1);

const STYLES: PlayStyle[] = ["thorough", "casual", "rush"];
const only = STYLES.filter((s) => s === process.argv[3]);

for (const style of only.length > 0 ? only : STYLES) {
  for (const classId of CLASS_IDS) {
    const games = Array.from({ length: runs }, (_, i) =>
      playthrough(campaign, classId, style, `${style}|${classId}|${i}`),
    );
    const days = games.map((g) => g.days);
    console.log(
      `\n${classId} · ${style}: finished ${games.filter((g) => g.won).length}/${runs} · days ${pct(days, 0.1)}–${pct(days, 0.5)}–${pct(days, 0.9)} (p10–median–p90) · setbacks ${f(mean(games.map((g) => g.setbacks)))} · final level ${f(mean(games.map((g) => g.level)))}`,
    );
    for (const c of campaign.chapters ?? []) {
      console.log(
        `  ${c.id}: reached day ${f(mean(games.flatMap((g) => g.chapterDays[c.id] ?? [])))} at level ${f(mean(games.flatMap((g) => g.chapterLevels[c.id] ?? [])))}, setbacks ${f(mean(games.map((g) => g.chapterSetbacks[c.id] ?? 0)))}`,
      );
    }
    const rooms = Object.keys(campaign.nodes)
      .map((id) => ({
        id,
        days: mean(games.map((g) => g.fightDays[id] ?? 0)),
        fell: mean(games.map((g) => g.felledIn[id] ?? 0)),
      }))
      .filter((r) => r.days > 2 || r.fell > 0.15);
    console.log(
      `  hardest: ${rooms.map((r) => `${r.id} ${f(r.days)}d/${r.fell.toFixed(2)} falls`).join(" · ")}`,
    );
  }
}
