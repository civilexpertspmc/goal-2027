// Progress dashboard. Charts are plain SVG; uses helpers from app.js.
let range = 7;

const lastDays = n => Array.from({ length: n }, (_, i) => addDays(today(), i - n + 1));
const short = d => fmt(d, { day: 'numeric', month: 'short' });
// Each category keeps the same colour whatever the data is.
const catColor = key => `var(--s${Object.keys(CATS).indexOf(key) + 1})`;

function svg(height, label, body) {
  return `<svg class="chart" viewBox="0 0 320 ${height}" role="img" aria-label="${esc(label)}">${body}</svg>`;
}

// slices: [{label, value, color}]. A hole turns the pie into a donut.
function pie(slices, hole, centre, label) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const point = (turn, r) => `${80 + r * Math.sin(turn * 2 * Math.PI)} ${80 - r * Math.cos(turn * 2 * Math.PI)}`;
  let at = 0;
  const paths = slices.filter(s => s.value > 0).map(s => {
    const from = at, to = at += s.value / total;
    const tip = `${s.label}: ${s.value} (${Math.round(s.value / total * 100)}%)`;
    // A single full slice cannot be drawn as one arc.
    if (to - from > 0.999) {
      return `<circle cx="80" cy="80" r="${(76 + hole) / 2}" fill="none" stroke="${s.color}" stroke-width="${76 - hole}" data-tip="${esc(tip)}"/>`;
    }
    const big = to - from > 0.5 ? 1 : 0;
    const d = hole
      ? `M${point(from, 76)} A76 76 0 ${big} 1 ${point(to, 76)} L${point(to, hole)} A${hole} ${hole} 0 ${big} 0 ${point(from, hole)}Z`
      : `M80 80 L${point(from, 76)} A76 76 0 ${big} 1 ${point(to, 76)}Z`;
    return `<path d="${d}" fill="${s.color}" class="slice" data-tip="${esc(tip)}"/>`;
  }).join('');
  const legend = slices.filter(s => s.value > 0).map(s =>
    `<li><i style="background:${s.color}"></i><span>${esc(s.label)}</span><b>${s.value} · ${Math.round(s.value / total * 100)}%</b></li>`).join('');
  return `<div class="pie"><svg viewBox="0 0 160 160" role="img" aria-label="${esc(label)}">${paths}
    ${centre ? `<text x="80" y="88" text-anchor="middle" class="centre">${centre}</text>` : ''}</svg><ul class="legend">${legend}</ul></div>`;
}

// One bar per day (or per week): full height = planned, filled part = completed.
function bars(groups) {
  const max = Math.max(1, ...groups.map(g => g.total));
  const step = 290 / groups.length, w = Math.max(3, Math.min(24, step - 3));
  const y = v => 128 - v / max * 116;
  const column = (x, value) => {
    const top = y(value), r = Math.min(4, w / 2, 128 - top);
    return `M${x} 128V${top + r}Q${x} ${top} ${x + r} ${top}H${x + w - r}Q${x + w} ${top} ${x + w} ${top + r}V128Z`;
  };
  const ticks = [...new Set([0, Math.ceil(max / 2), max])].map(v =>
    `<line x1="26" x2="320" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="20" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const every = Math.ceil(groups.length / 7);
  const marks = groups.map((g, i) => {
    const x = 28 + i * step + (step - w) / 2;
    const tip = `${g.tip}: ${g.done} of ${g.total} completed`;
    return `${g.total ? `<path d="${column(x, g.total)}" class="rest"/>` : ''}
      ${g.done ? `<path d="${column(x, g.done)}" class="doneBar"/>` : ''}
      <rect x="${28 + i * step}" y="0" width="${step}" height="132" fill="transparent" data-tip="${esc(tip)}"/>
      ${(groups.length - 1 - i) % every === 0 ? `<text x="${x + w / 2}" y="146" text-anchor="middle">${esc(g.label)}</text>` : ''}`;
  }).join('');
  return `<ul class="legend inline"><li><i style="background:var(--s1)"></i>Completed</li><li><i style="background:var(--rest)"></i>Not completed</li></ul>`
    + svg(152, 'Completed and planned tasks over time', ticks + marks);
}

// points: [{t: 0..1 across, v, tip}]
function line(points, max, yLabels, xLabels, label) {
  const x = t => 30 + t * 282, y = v => 100 - v / max * 88;
  const grid = yLabels.map(([v, text]) =>
    `<line x1="30" x2="312" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="24" y="${y(v) + 4}" text-anchor="end">${text}</text>`).join('');
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)} ${y(p.v)}`).join('');
  const dots = points.map(p => `<circle cx="${x(p.t)}" cy="${y(p.v)}" r="4" class="dot"/>
    <circle cx="${x(p.t)}" cy="${y(p.v)}" r="11" fill="transparent" data-tip="${esc(p.tip)}"/>`).join('');
  return svg(122, label, `${grid}<path d="${path}" class="trend"/>${dots}
    <text x="30" y="118">${esc(xLabels[0])}</text><text x="312" y="118" text-anchor="end">${esc(xLabels[1])}</text>`);
}

function goalChart(g) {
  const pct = goalProgress(g);
  const linked = data.items.filter(i => i.goalId === g.id);
  const actions = linked.reduce((n, i) => n + i.done.length, 0);
  const used = Math.min(100, Math.max(0, Math.round(daysBetween(g.start, today()) / Math.max(1, daysBetween(g.start, g.end)) * 100)));
  let trend = '';
  if (g.target > 0) {
    const log = Object.entries(g.log || {}).sort();
    if (!log.length && g.current > 0) log.push([today(), g.current]);
    if (log.length) {
      const first = log[0][0] < g.start ? log[0][0] : g.start;
      const all = log[0][0] === first ? log : [[first, 0], ...log];
      const last = all[all.length - 1][0];
      const span = Math.max(1, daysBetween(first, last));
      const max = Math.max(g.target, ...all.map(p => p[1]));
      trend = line(all.map(([d, v]) => ({ t: daysBetween(first, d) / span, v, tip: `${short(d)}: ${v} ${g.unit}` })),
        max, [[0, '0'], [max, max >= 10000 ? Math.round(max / 1000) + 'k' : max]], [short(first), short(last)], `${g.title} progress over time`);
    } else trend = '<p class="muted small">Tap “Update progress” in Goals to start this trend line.</p>';
  }
  return `<div class="goalstat"><div class="statline"><span>${AREAS[g.area]?.[0] || GOAL_TYPES[g.type] || '⭐'} ${esc(g.title)}</span><b>${g.target > 0 || g.achieved || g.tracks?.length ? pct + '%' : '—'}</b></div>
    ${g.target > 0 || g.achieved || g.tracks?.length ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}
    <p class="muted small">${g.target > 0 ? `${esc(g.current)} of ${esc(g.target)} ${esc(g.unit)} · ` : ''}${actions} actions done · ${used}% of time used</p>${trend}</div>`;
}

function viewStats() {
  const days = lastDays(range);
  const daily = days.map(d => ({ date: d, ...score(d) }));
  const done = daily.reduce((n, d) => n + d.done, 0), total = daily.reduce((n, d) => n + d.total, 0);
  const pct = total ? Math.round(done / total * 100) : 0;
  const written = days.filter(d => data.diary[d]).length;

  // Group by week for the 90 day view so bars stay readable.
  const size = range > 30 ? 7 : 1;
  const groups = [];
  for (let end = daily.length; end > 0; end -= size) {
    const part = daily.slice(Math.max(0, end - size), end);
    groups.unshift({
      done: part.reduce((n, d) => n + d.done, 0), total: part.reduce((n, d) => n + d.total, 0),
      label: range === 7 ? fmt(part[0].date, { weekday: 'short' }) : short(part[0].date),
      tip: part.length > 1 ? `${short(part[0].date)} – ${short(part[part.length - 1].date)}` : short(part[0].date)
    });
  }

  const byCat = Object.entries(CATS).map(([key, [icon, label]]) => ({
    label: `${icon} ${label}`, color: catColor(key),
    value: data.items.filter(i => i.cat === key).reduce((n, i) => n + i.done.filter(d => d >= days[0] && d <= today()).length, 0)
  }));

  const moods = days.map((d, i) => ({ d, i, m: data.diary[d]?.mood })).filter(x => Number.isInteger(x.m))
    .map(x => ({ t: x.i / (range - 1), v: x.m, tip: `${short(x.d)}: ${MOODS[x.m]}` }));
  const tile = (value, label) => `<div class="card tile"><b>${value}</b><span>${label}</span></div>`;
  const card = (title, body) => `<article class="card"><h3>${title}</h3>${body}</article>`;

  return `<header class="top"><h1>Dashboard</h1></header>
    <div class="ranges">${[7, 30, 90].map(n => `<button class="btn ${n === range ? 'primary' : ''}" data-range="${n}" aria-pressed="${n === range}">${n} days</button>`).join('')}</div>
    <div class="tiles">${tile(done, 'tasks completed')}${tile(total ? pct + '%' : '—', 'completion rate')}
      ${tile(streak(), 'day streak')}${tile(written, 'diary days')}</div>
    ${card('Completed vs not completed', total
      ? pie([{ label: 'Completed', value: done, color: 'var(--s1)' }, { label: 'Not completed', value: total - done, color: 'var(--rest)' }], 50, pct + '%', 'Share of planned tasks completed')
      : '<p class="empty">Plan some tasks to see this chart.</p>')}
    ${card(size > 1 ? 'Week by week' : 'Day by day', total ? bars(groups) : '<p class="empty">No tasks in this period.</p>')}
    ${card('Where your effort went', byCat.some(c => c.value) ? pie(byCat, 0, '', 'Completed tasks by type') : '<p class="empty">Tick off tasks to see this chart.</p>')}
    ${card('🎯 Goal progress', data.goals.length ? data.goals.map(goalChart).join('') : '<p class="empty">Add a goal to track it here.</p>')}
    ${card('Mood', moods.length
      ? line(moods, 4, MOODS.map((m, i) => [i, m]).filter((_, i) => i % 2 === 0), [short(days[0]), short(today())], 'Mood over time')
      : '<p class="empty">Pick a mood in your diary to see the trend.</p>')}
    <details class="card"><summary>Show numbers as a table</summary>
      <table><tr><th>Date</th><th>Done</th><th>Planned</th><th>Mood</th></tr>
      ${daily.filter(d => d.total || data.diary[d.date]).reverse().map(d =>
        `<tr><td>${esc(short(d.date))}</td><td>${d.done}</td><td>${d.total}</td><td>${MOODS[data.diary[d.date]?.mood] || '—'}</td></tr>`).join('')}</table></details>`;
}

document.addEventListener('click', e => {
  const button = e.target.closest('[data-range]');
  if (button && user) { range = Number(button.dataset.range); return render(); }
  const mark = e.target.closest('[data-tip]');
  if (mark) toast(mark.dataset.tip);
});
document.addEventListener('mouseover', e => {
  const mark = e.target.closest('[data-tip]');
  if (mark) toast(mark.dataset.tip);
});
