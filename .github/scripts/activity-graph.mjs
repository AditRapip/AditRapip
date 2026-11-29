// Generates assets/activity-light.svg and assets/activity-dark.svg:
// a 30-day contribution line chart in the banner palette.
// Usage: GITHUB_TOKEN=... node .github/scripts/activity-graph.mjs <username>
import { writeFileSync } from "node:fs";

const user = process.argv[2] || "AditRapip";
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

const DAYS = 30;
const to = new Date();
const from = new Date(to.getTime() - (DAYS - 1) * 86400000);
from.setUTCHours(0, 0, 0, 0);

const query = `query($login:String!,$from:DateTime!,$to:DateTime!){
  user(login:$login){contributionsCollection(from:$from,to:$to){
    contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query, variables: { login: user, from: from.toISOString(), to: to.toISOString() } }),
});
const json = await res.json();
if (json.errors || !json.data?.user) throw new Error(JSON.stringify(json.errors || json));

const days = json.data.user.contributionsCollection.contributionCalendar.weeks
  .flatMap((w) => w.contributionDays)
  .sort((a, b) => a.date.localeCompare(b.date))
  .slice(-DAYS);

const THEMES = {
  light: { line: "#b5432a", text: "#1c1b18", muted: "#5f5a50", grid: "#cfc8b8", dot: "#1c1b18" },
  dark: { line: "#e8805f", text: "#ede8dc", muted: "#a8a294", grid: "#34312a", dot: "#ede8dc" },
};

const W = 900, H = 280;
const pad = { l: 44, r: 16, t: 56, b: 36 };
const cw = W - pad.l - pad.r, ch = H - pad.t - pad.b;
const total = days.reduce((s, d) => s + d.contributionCount, 0);
const rawMax = Math.max(1, ...days.map((d) => d.contributionCount));
const step = Math.max(1, Math.ceil(rawMax / 4));
const max = step * 4;
const x = (i) => pad.l + (days.length === 1 ? cw / 2 : (i * cw) / (days.length - 1));
const y = (v) => pad.t + ch - (v / max) * ch;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (iso) => { const [, m, d] = iso.split("-"); return `${MONTHS[+m - 1]} ${+d}`; };
const SANS = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

function svg(t) {
  const pts = days.map((d, i) => `${x(i).toFixed(1)},${y(d.contributionCount).toFixed(1)}`);
  const area = `M${x(0).toFixed(1)},${y(0)} L${pts.join(" L")} L${x(days.length - 1).toFixed(1)},${y(0)} Z`;
  const grid = [0, 1, 2, 3, 4].map((k) => {
    const v = k * step, gy = y(v).toFixed(1);
    return `<line x1="${pad.l}" x2="${W - pad.r}" y1="${gy}" y2="${gy}" stroke="${t.grid}" stroke-width="1"/>` +
      `<text x="${pad.l - 10}" y="${gy}" dy="4" text-anchor="end" fill="${t.muted}" font-size="12">${v}</text>`;
  }).join("");
  const xl = days.map((d, i) => (i % 5 === 0 || i === days.length - 1)
    ? `<text x="${x(i).toFixed(1)}" y="${H - 12}" text-anchor="${i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"}" fill="${t.muted}" font-size="12">${label(d.date)}</text>` : "").join("");
  const dots = days.map((d, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(d.contributionCount).toFixed(1)}" r="3" fill="${t.dot}" stroke="${t.line}" stroke-width="1.5"><title>${label(d.date)}: ${d.contributionCount}</title></circle>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${SANS}" role="img" aria-label="${total} contributions over the last ${DAYS} days">
<text x="${pad.l}" y="26" fill="${t.text}" font-size="16" font-weight="600">Contributions over the last ${DAYS} days</text>
<text x="${W - pad.r}" y="26" text-anchor="end" fill="${t.muted}" font-size="13">${total} total · updated ${label(days[days.length - 1].date)}</text>
${grid}
<path d="${area}" fill="${t.line}" fill-opacity="0.14"/>
<polyline points="${pts.join(" ")}" fill="none" stroke="${t.line}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
${dots}
${xl}
</svg>
`;
}

for (const [name, t] of Object.entries(THEMES)) writeFileSync(`assets/activity-${name}.svg`, svg(t));
console.log(`${user}: ${total} contributions, ${days[0].date} to ${days[days.length - 1].date}`);
