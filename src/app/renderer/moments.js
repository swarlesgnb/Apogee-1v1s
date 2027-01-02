/* The coach's set pieces: the year drawn as an orbit, last year told as a story, and the
   flick test. coach.js owns the data and the actions and hands both in; every number shown
   here was worked out in the main process (core/aim/year.ts, core/aim/flicks.ts). */
window.ApogeeMoments = (() => {
  const e = esc;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
  const date = (day, long) => new Date(day + 'T12:00').toLocaleDateString('en-US', long ? { weekday:'long', month:'long', day:'numeric' } : { month:'short', day:'numeric' });
  const pct = (v, digits = 1) => (v * 100).toFixed(digits) + '%';
  const num = n => n < 100 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US');

  /* ------------------------------------------------------------------- orbit */

  const star = (x, y, r) => {
    const k = r * 0.24, f = n => n.toFixed(1);
    return `M${f(x)} ${f(y - r)}L${f(x + k)} ${f(y - k)}L${f(x + r)} ${f(y)}L${f(x + k)} ${f(y + k)}L${f(x)} ${f(y + r)}L${f(x - k)} ${f(y + k)}L${f(x - r)} ${f(y)}L${f(x - k)} ${f(y - k)}Z`;
  };
  // The same placing as orbitPoint in core/aim/year.ts, which draws the share card.
  const place = (d, length, c, R, reach) => {
    const a = -Math.PI / 2 + (d.n - 1) / length * Math.PI * 2, r = R + Math.max(-0.6, Math.min(1, (d.form ?? 0) / 0.12)) * reach;
    return [c + Math.cos(a) * r, c + Math.sin(a) * r];
  };

  /** `behind` is last year, faint. `play` puts the days up one after another. */
  function orbit(year, { size = 460, behind = null, play = false, pop = null, label = '' } = {}) {
    const c = size / 2, R = size * 0.36, reach = size * 0.125, top = Math.max(12, ...year.days.map(d => d.runs));
    const radius = d => 1.9 + 3.6 * Math.sqrt(d.runs / top);
    const months = MONTHS.map((m, i) => {
      const a = -Math.PI / 2 + (i + 0.5) / 12 * Math.PI * 2, r = R - reach * 1.05;
      return `<text class="mo-month" x="${(c + Math.cos(a) * r).toFixed(1)}" y="${(c + Math.sin(a) * r + 4).toFixed(1)}" text-anchor="middle">${m[0]}</text>`;
    }).join('');
    const ghost = behind ? behind.days.map(d => { const [x, y] = place(d, behind.length, c, R, reach); return `<circle class="mo-was" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.8"/>`; }).join('') : '';
    const days = year.days.map(d => {
      const [x, y] = place(d, year.length, c, R, reach), far = d.n === year.apogee?.n;
      const tip = `${date(d.day)}: ${plural(d.runs, 'run')}${d.form === null ? '' : `, ${pct(Math.abs(d.form))} ${d.form >= 0 ? 'above' : 'below'} your usual`}`;
      const style = play ? ` style="animation-delay:${(d.n / year.length * 2200).toFixed(0)}ms"` : '';
      const cls = `mo-day${d.form === null ? ' plain' : ''}${play ? ' play' : ''}${pop === d.n ? ' pop' : ''}`;
      const mark = far ? `<path class="${cls} far"${style} d="${star(x, y, size * 0.026)}"/>` : `<circle class="${cls}"${style} cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius(d).toFixed(1)}"/>`;
      return `<g data-tip="${e(tip)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="transparent"/>${mark}</g>`;
    }).join('');
    let now = '';
    if (year.today) {
      const [x, y] = place({ n:year.today, form:0 }, year.length, c, R, reach);
      const at = year.days.find(d => d.n === year.today), [tx, ty] = at ? place(at, year.length, c, R, reach) : [x, y];
      const turn = (year.today - 1) / year.length;
      now = `<circle class="mo-gone" cx="${c}" cy="${c}" r="${R}" pathLength="1" stroke-dasharray="${turn.toFixed(4)} 1" transform="rotate(-90 ${c} ${c})"/><circle class="mo-now" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="10"/>`;
    }
    const line = year.apogee ? (() => { const [x, y] = place(year.apogee, year.length, c, R, reach); return `<line class="mo-reach${play ? ' play' : ''}" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; })() : '';
    const said = `${year.year}: ${plural(year.days.length, 'day')} played${year.apogee ? `, best on ${date(year.apogee.day)}` : ''}`;
    return `<svg class="mo-orbit" viewBox="0 0 ${size} ${size}" role="img" aria-label="${e(said)}"><circle class="mo-ring" cx="${c}" cy="${c}" r="${R}"/>${ghost}${months}${line}${now}${days}<text class="mo-year" x="${c}" y="${c + size * 0.03}" text-anchor="middle">${e(label || year.year)}</text></svg>`;
  }

  const far = y => `${date(y.apogee.day, true)}, ${pct(y.apogee.form)} above your usual`;

  function orbitCard(view) {
    const { now, last } = view.orbit, started = now.days.length;
    // Early in a year there is little to look at yet, so last year shows through behind it.
    const behind = now.today < 60 ? last : null;
    const week = view.report.days.slice(-7).filter(d => d.runs).length;
    return `<section class="aim-card mo-card"><div>${orbit(now, { behind })}</div><div class="mo-card-words">
      <h3>Your ${now.year} orbit</h3>
      <p class="mo-lead">${started ? `${plural(started, 'day')} on it so far.` : now.today <= 7 ? 'New year, nothing on it yet. Play a run and you get your first star.' : 'Nothing on it yet. Play a run and you get your first star.'}</p>
      <p>Every day you play puts a star on it. The better you aimed that day, the further out it sits.</p>
      ${now.apogee ? `<p><strong>Your apogee (best day) so far</strong><br>${e(far(now))}</p>` : last?.apogee ? `<p><strong>Last year’s apogee</strong><br>${e(far(last))}</p>` : ''}
      <p>${week >= 4 ? `You’ve played ${week} of the last 7 days, nice.` : week ? `You’ve played ${week} of the last 7 days.` : 'No runs in the last 7 days. Where’ve you been?'}</p>
      ${behind ? `<div class="aim-legend mo-legend"><span><i class="mo-dot"></i>${now.year}</span><span><i class="mo-dot was"></i>${last.year}</span></div>` : ''}
      ${view.story ? `<button type="button" class="aim-quiet" data-mo="story">See your ${view.story.year}</button>` : ''}</div></section>`;
  }

  const hours = s => s >= 36000 ? Math.round(s / 3600).toLocaleString('en-US') : (s / 3600).toFixed(1).replace(/\.0$/, '');

  const banner = view => view.story?.fresh ? `<section class="mo-banner"><div class="mo-banner-orbit" aria-hidden="true">${orbit(view.orbit.last, { size:460 })}</div>
    <div><h2>Your ${view.story.year} in KovaaK’s</h2><p>${plural(view.story.runs, 'run')}${view.story.timed.all && view.story.seconds >= 3600 ? ` · ${hours(view.story.seconds)} hours` : ''} · ${plural(view.story.days, 'day')}</p>
    <div class="aim-actions"><button type="button" class="aim-quiet" data-mo="story">Watch recap <span aria-hidden="true">→</span></button><button type="button" class="aim-quiet" data-mo="story-later" aria-label="Dismiss year recap" title="Dismiss year recap">×</button></div></div></section>` : '';

  /* ------------------------------------------------------------------- stage */

  const stage = document.createElement('dialog');
  stage.className = 'mo-stage';
  document.body.append(stage);
  let leave = null;
  stage.addEventListener('close', () => { const f = leave; leave = null; stage.innerHTML = ''; f?.(); });
  function open(label, onClose) {
    if (stage.open) stage.close();
    stage.setAttribute('aria-label', label);
    leave = onClose || null;
    stage.showModal();
  }
  // The app's own shortcuts stay behind the curtain.
  stage.addEventListener('keydown', event => { if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation(); });

  /* ------------------------------------------------------------------- story */

  const KIND = { clicking:'Clicking', tracking:'Tracking', switching:'Switching' };
  /** How the time split, with every scenario sorted by how it is played. */
  const split = kinds => `<div class="mo-split"><div class="mo-split-bar" aria-hidden="true">${kinds.map(k => `<i class="${k.kind}" style="flex-grow:${Math.max(0.01, k.share).toFixed(4)}"></i>`).join('')}</div>
      <ul>${kinds.map((k, i) => `<li class="${k.kind}" style="animation-delay:${i * 140}ms"><strong>${KIND[k.kind]}</strong><b>${Math.round(k.share * 100)}%</b><span>${k.seconds >= 3600 ? hours(k.seconds) + ' hours' : Math.max(1, Math.round(k.seconds / 60)) + ' min'} on ${plural(k.scenarios, 'scenario')}</span></li>`).join('')}</ul></div>`;
  /** The year in order, one square to a run, lit where it beat the old best. */
  function wall({ wall:cells, per, runs }, total) {
    const cols = Math.max(12, Math.ceil(Math.sqrt(cells.length * 1.35))), rows = Math.ceil(cells.length / cols);
    const at = i => `M${i % cols * 10} ${Math.floor(i / cols) * 10}h8v8h-8z`;
    const some = [...cells].map((c, i) => [Number(c), i]);
    const lit = [[1, 3], [4, 6], [7, 9]].map(([lo, hi]) => some.filter(([v]) => v >= lo && v <= hi).map(([, i]) => at(i)).join(''));
    return `<svg class="mo-wall" viewBox="0 0 ${cols * 10 - 2} ${rows * 10 - 2}" role="img" aria-label="${e(`${plural(runs, 'personal best')} in ${plural(total, 'run')}`)}"><path class="off" d="${some.filter(([v]) => !v).map(([, i]) => at(i)).join('')}"/>${lit.map((d, i) => d ? `<path class="lit l${per === 1 ? 3 : i + 1}" d="${d}"/>` : '').join('')}</svg>`;
  }
  // The same sky every time, so moving between scenes does not shuffle it.
  const sky = (() => {
    let seed = 2027, out = '';
    const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) { const s = next() < 0.2 ? 3 : 2; out += `<rect x="${(next() * 100).toFixed(2)}%" y="${(next() * 100).toFixed(2)}%" width="${s}" height="${s}" opacity="${(0.1 + next() * 0.2).toFixed(2)}"/>`; }
    return `<svg class="mo-sky" aria-hidden="true">${out}</svg>`;
  })();
  const clock = h => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

  function scenes(view) {
    const s = view.story, last = view.orbit.last, out = [];
    out.push({ art:orbit(last, { size:560, play:true }), h:`Your ${s.year}.`,
      p:`${plural(s.runs, 'run')} over ${plural(s.days, 'day')}. ${s.saved ? `${(s.runs - s.saved).toLocaleString('en-US')} of them are still in your KovaaK’s stats folder. The other ${s.saved.toLocaleString('en-US')} were saved to your Apogee account.` : 'That’s everything in your KovaaK’s stats folder, not just the Apogee stuff.'}${s.from ? ` It only goes back to ${new Date(s.from + 'T12:00').toLocaleDateString('en-US', { month:'long', day:'numeric' })}, so that’s where this starts.` : ''}` });
    const sum = rows => `<dl class="mo-sum">${rows.filter(([n]) => n !== '0').map(([n, label], i) => `<div style="animation-delay:${i * 160}ms"><dd>${n}</dd><dt>${label}</dt></div>`).join('')}</dl>`;
    const kills = s.kills.toLocaleString('en-US'), different = s.scenarios.toLocaleString('en-US'), timed = s.timed.runs.toLocaleString('en-US');
    // Older runs can come back without their times. Then the hours are only some of the year's, and say so.
    if (!s.timed.all) out.push({ art:sum([[different, 'different scenarios'], [s.runs.toLocaleString('en-US'), 'runs'], [s.days.toLocaleString('en-US'), 'days played']]),
      h:`${different} scenarios.`, p:s.seconds >= 3600 ? `Only ${timed} of your runs still say how long they took. Just those add up to ${hours(s.seconds)} hours${s.kills ? ` and ${kills} targets killed` : ''}, so the real total is higher.` : 'Your older runs don’t say how long they took, so there’s no total for hours.' });
    else if (s.seconds >= 3600) out.push({ art:sum([[hours(s.seconds), 'hours in runs'], [kills, 'targets killed'], [different, 'different scenarios']]),
      h:`${hours(s.seconds)} hours in.`, p:`${s.seconds >= 86400 ? `That’s ${(s.seconds / 86400).toFixed(1).replace(/\.0$/, '')} days straight, no sleep.` : s.seconds >= 72000 ? 'Almost a full day of staring at circles.' : 'All of it staring at circles.'} Menus and loading don’t count, only time inside runs.` });
    const busy = s.months.indexOf(Math.max(...s.months)), top = Math.max(...s.months);
    out.push({ art:`<div class="mo-months" role="img" aria-label="Runs each month">${s.months.map((n, i) => `<span class="${i === busy ? 'top' : ''}" data-tip="${MONTHS[i]}: ${plural(n, 'run')}"><b>${i === busy ? n.toLocaleString('en-US') : ''}</b><i style="--h:${n ? Math.max(0.015, n / top).toFixed(3) : 0};animation-delay:${i * 60}ms"></i><small>${MONTHS[i][0]}</small></span>`).join('')}</div>`,
      h:s.streak >= 3 ? `${plural(s.streak, 'day')} in a row.` : `${MONTHS[busy]} was the big one.`,
      p:[s.streak >= 3 ? `That was your longest streak, and ${MONTHS[busy]} was your busiest month.` : `You played ${plural(top, 'run')} in it.`, `Your biggest day was ${date(s.biggest.day)} with ${plural(s.biggest.runs, 'run')}.`, s.hours ? `${Math.round(s.hours.share * 100)}% of your runs started between ${clock(s.hours.from)} and ${clock((s.hours.from + 2) % 24)}.` : ''].filter(Boolean).join(' ') });
    if (s.kinds.length > 1) {
      const up = s.kinds.filter(k => k.gain !== null && k.gain >= 0.01).sort((a, b) => b.gain - a.gain)[0], most = s.kinds[0];
      out.push({ art:split(s.kinds), h:most.share >= 0.5 ? `Mostly ${most.kind}.` : `${KIND[most.kind]}, then ${s.kinds[1].kind}.`,
        p:[s.timed.all ? `That’s where your time went, across all ${plural(s.scenarios, 'scenario')}.` : `That’s just the ${timed} runs that still say how long they took.`, up ? `${s.timed.all ? KIND[up.kind] : `Over the whole year, ${up.kind}`} went up the most, usually by about ${pct(up.gain, 0)} a scenario.` : ''].filter(Boolean).join(' ') });
    }
    out.push({ art:`<ol class="mo-most">${s.most.map((m, i) => `<li style="animation-delay:${i * 110}ms"><strong>${e(m.label)}</strong><span>${plural(m.runs, 'run')}</span><i style="width:${(m.runs / s.most[0].runs * 100).toFixed(1)}%"></i></li>`).join('')}</ol>`,
      h:'You really like this one.', p:`You played ${plural(s.scenarios, 'different scenario', 'different scenarios')}, and ${s.most[0].label} more than anything else.` });
    if (s.bests.runs) out.push({ art:wall(s.bests, s.runs), h:`${plural(s.bests.runs, 'new PB')}.`,
      p:`${s.bests.per === 1 ? 'Every square is a run, in order. The bright ones' : `Every square is ${s.bests.per} runs, in order. The brighter it is, the more of them`} beat your old best on that scenario.` });
    if (s.climbs.length) { const [c, ...rest] = s.climbs; out.push({ art:`<div class="mo-climb"><div><span>Your first runs</span><b>${num(c.from)}</b></div><div class="to"><span>Your last runs</span><b>${num(c.to)}</b></div></div>${rest.length ? `<ul class="mo-also">${rest.map(r => `<li><strong>${e(r.label)}</strong><span>${num(r.from)} to ${num(r.to)}</span><b>+${pct(r.gain, 0)}</b></li>`).join('')}</ul>` : ''}`,
      h:`Up ${pct(c.gain, 0)}.`, p:`${c.label} went up the most. That’s your normal score, not one lucky run, and it took ${plural(c.runs, 'run')}.` }); }
    if (s.apogee) out.push({ art:orbit({ ...last, days:last.days }, { size:560, label:'+' + pct(s.apogee.form) }), cls:'apogee', h:date(s.apogee.day, true) + '.',
      p:`Your apogee, aka your best day. ${plural(s.apogee.runs, 'run')}, ${pct(s.apogee.form)} above your usual, mostly on ${s.apogee.label}.` });
    const focus = view.report.focus;
    out.push({ art:orbit(view.orbit.now, { size:560, behind:last }), end:true, h:`Now ${view.orbit.now.year}.`,
      p:focus ? `Clean slate. ${focus} needs the most work, so start there.` : 'Clean slate.' });
    return out;
  }

  function story(view, { act, share, native }) {
    if (!view?.story) return;
    const list = scenes(view);
    let at = 0;
    const live = view.session && view.session.startedAt !== null;
    open(`Your ${view.story.year}`, () => act({ type:'story-seen' }));
    const draw = () => {
      const s = list[at];
      stage.innerHTML = `<div class="mo-story ${s.cls || ''}">${sky}<header><div class="mo-ticks" role="img" aria-label="${at + 1} of ${list.length}">${list.map((_, i) => `<i class="${i <= at ? 'on' : ''}"></i>`).join('')}</div><button type="button" class="aim-quiet" data-mo="close">Close</button></header>
        <div class="mo-scene"><div class="mo-art">${s.art}</div><div class="mo-words"><h1>${e(s.h)}</h1><p>${e(s.p)}</p>
        ${s.end ? `<div class="aim-actions"><button type="button" class="aim-go" data-mo="begin">${live ? 'Back to your session' : 'Start a session'}</button>${native ? '<button type="button" class="aim-quiet" data-mo="copy">Copy picture</button><button type="button" class="aim-quiet" data-mo="save">Save it</button>' : ''}</div><p class="mo-status" role="status"></p>` : ''}</div></div>
        <footer>${at ? '<button type="button" class="aim-quiet" data-mo="back">Back</button>' : '<span></span>'}${s.end ? '' : '<button type="button" class="aim-go" data-mo="next" autofocus>Next</button>'}</footer></div>`;
      stage.querySelector('[data-mo="next"],[data-mo="begin"]')?.focus({ preventScroll:true });
    };
    const go = d => { const to = Math.max(0, Math.min(list.length - 1, at + d)); if (to === at) return; at = to; draw(); playSound(list[at].cls === 'apogee' ? 'celebrate' : 'nav'); };
    stage.onclick = async event => {
      const what = event.target.closest('[data-mo]')?.dataset.mo;
      if (what === 'next') go(1);
      else if (what === 'back') go(-1);
      else if (what === 'close') stage.close();
      else if (what === 'begin') { stage.close(); openScreen('home'); if (!live) void act({ type:'start' }); }
      else if (what === 'copy' || what === 'save') {
        const say = t => { const el = stage.querySelector('.mo-status'); if (el) el.textContent = t; };
        say('Drawing it…');
        const r = await share('year', 'landscape', what).catch(err => ({ error:String(err?.message || err) }));
        say(r?.copied ? 'Copied. Paste it anywhere.' : r?.savedTo ? `Saved to ${r.savedTo}` : r?.cancelled ? '' : r?.error || 'That didn’t work.');
      }
    };
    stage.onkeydown = event => { if (event.key === 'ArrowRight') go(1); else if (event.key === 'ArrowLeft') go(-1); };
    draw();
  }

  /* -------------------------------------------------------------- flick test */

  const COUNT = 30, RADIUS = 17;

  function flickCard(view) {
    const f = view.flicks;
    return `<section class="aim-card mo-flick-card"><svg class="flick-trace" viewBox="0 0 160 86" fill="none" aria-hidden="true">
        <g stroke="currentColor"><circle cx="124" cy="34" r="28" opacity=".25"/><circle cx="124" cy="34" r="18" opacity=".55"/><circle cx="124" cy="34" r="8"/>
        <path d="M4 76C46 76 55 8 124 34" stroke-width="2"/><path d="M4 76C56 67 70 13 124 34M4 76C56 67 66 35 124 34M4 76C32 72 74 -4 124 34" opacity=".5"/></g>
        <circle cx="124" cy="34" r="4" fill="currentColor"/><circle cx="4" cy="76" r="4" fill="currentColor"/></svg>
        <h3>Flick test</h3><p>Click 30 targets and see if you’re flicking past them or stopping short. Takes about 30 seconds.</p>
      ${f ? `<p class="mo-lastflick"><strong>${e(f.title)}</strong><br>${new Date(f.at).toLocaleDateString('en-US', { month:'short', day:'numeric' })}: ${Math.round(f.over * 100)}% went past, ${Math.round(f.total)} ms each</p>` : ''}
      <button type="button" class="aim-quiet" data-mo="flicks">${f ? 'Go again' : 'Start flick test'}</button></section>`;
  }

  function flicks(view, { act, showPlan, sample }) {
    let run = null;
    open('Flick test', () => { run = null; });
    const intro = () => {
      run = null;
      stage.innerHTML = `<div class="mo-flicks"><header><span></span><button type="button" class="aim-quiet" data-mo="close">Close</button></header><div class="mo-field intro"><div class="mo-intro"><h1>Grab your mouse like you would in game.</h1><p>Click each target as soon as you’re on it, as fast as you can without missing. Click the target to start.</p></div><button type="button" class="mo-target first" aria-label="Begin"></button></div></div>`;
    };
    const field = () => stage.querySelector('.mo-field');
    function next() {
      const box = field().getBoundingClientRect(), from = run.at, pad = RADIUS + 26;
      // Near and far, and to both sides as often, because a hand can be good at one of them.
      let to = null;
      for (let i = 0; i < 200 && !to; i++) {
        const way = (run.done.length % 2 ? 1 : -1) * (i < 120 ? 1 : -1), D = 150 + Math.random() * Math.min(430, box.width * 0.5), a = (Math.random() - 0.5) * 1.5;
        const x = from[0] + way * Math.cos(a) * D, y = from[1] + Math.sin(a) * D;
        if (x > pad && x < box.width - pad && y > pad && y < box.height - pad) to = [x, y];
      }
      run.to = to || [box.width / 2 + (from[0] > box.width / 2 ? -1 : 1) * box.width * 0.25, box.height / 2];
      run.path = [[run.last, ...run.hand]]; run.misses = 0;
      const el = field().querySelector('.mo-target');
      el.style.left = run.to[0] + 'px'; el.style.top = run.to[1] + 'px';
    }
    const local = ev => { const b = field().getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top]; };
    async function finish() {
      const sent = run.done; run = null;
      stage.querySelector('.mo-flicks').innerHTML = '<p class="mo-reading">Looking at your flicks…</p>';
      const r = sample ? { flicks:sample } : await act({ type:'flicks', flicks:sent });
      if (!stage.open) return;
      if (!r?.flicks) { intro(); stage.querySelector('.mo-intro p').textContent = r?.error || 'Couldn’t read that one. Try again.'; return; }
      playSound('celebrate');
      result(r.flicks);
    }
    function result(r) {
      // Every flick laid over the others: started on the left, target on the right.
      const w = 900, h = 330, X = v => 50 + v * 620, Y = v => h / 2 + v * 620;
      const lines = r.flicks.map((f, i) => `<polyline class="${f.landing > 1 ? 'past' : ''}" pathLength="1" style="animation-delay:${i * 35}ms" points="${f.line.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')}"/>`).join('');
      const side = r.left !== null && r.right !== null && Math.abs(r.left - r.right) > 0.8 ? ` You also go further ${r.right > r.left ? 'flicking right than left' : 'flicking left than right'}.` : '';
      const busy = view.session && view.session.startedAt !== null;
      stage.innerHTML = `<div class="mo-flicks done"><header><span>${sample ? 'An example result' : plural(r.n, 'flick')}</span><button type="button" class="aim-quiet" data-mo="close">Close</button></header>
        <svg class="mo-paths" viewBox="0 0 ${w} ${h}" role="img" aria-label="Your flicks laid over each other: ${Math.round(r.over * 100)}% went past the target"><circle class="mo-goal" cx="${X(1)}" cy="${Y(0)}" r="32"/>${lines}<circle class="mo-from" cx="${X(0)}" cy="${Y(0)}" r="5"/></svg>
        <div class="aim-legend"><span><i class="mo-line past"></i>Went past the target</span><span><i class="mo-line"></i>Landed on it or short of it</span></div>
        <div class="mo-verdict"><div><h1>${e(r.title)}.</h1><p>${e(r.says)}${e(side)}</p><p class="aim-cue">${e(r.cue)}</p></div>
        <dl><div><dt>Went past</dt><dd>${Math.round(r.over * 100)}%</dd></div><div><dt>Small fixes, usually</dt><dd>${Math.round(r.fixes)}</dd></div><div><dt>Hit first time</dt><dd>${Math.round(r.clean * 100)}%</dd></div><div><dt>Each flick</dt><dd>${Math.round(r.total)} ms</dd></div></dl></div>
        <div class="aim-actions">${!busy && !sample && r.fault !== 'balanced' ? '<button type="button" class="aim-go" data-mo="use">Build a session around this</button>' : ''}<button type="button" class="${busy || sample || r.fault === 'balanced' ? 'aim-go' : 'aim-quiet'}" data-mo="again">Go again</button></div>
        <p class="mo-small">This uses your desktop pointer, not your in-game sens, so go by the pattern more than the exact numbers.</p></div>`;
    }
    stage.onkeydown = null;
    stage.onpointermove = event => {
      if (!run) return;
      for (const ev of event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]) { run.hand = local(ev); run.last = ev.timeStamp; if (run.to) run.path.push([ev.timeStamp, ...run.hand]); }
    };
    stage.onpointerdown = event => {
      const box = field();
      if (!box || event.button !== 0 || event.target.closest('header')) return;
      const on = event.target.classList.contains('mo-target');
      if (!run) {
        if (!on) return;
        event.preventDefault();
        box.classList.remove('intro'); box.querySelector('.mo-intro').remove();
        stage.querySelector('header span').textContent = `${COUNT} to go`;
        const hand = local(event);
        run = { done:[], at:hand, hand, last:event.timeStamp, to:null, path:[], misses:0 };
        box.querySelector('.mo-target').classList.remove('first');
        return next();
      }
      event.preventDefault();
      if (!on) { run.misses++; return; }
      const hand = local(event);
      run.path.push([event.timeStamp, ...hand]);
      run.done.push({ from:run.at, to:run.to, r:RADIUS, misses:run.misses, path:run.path.slice(0, 4000) });
      run.at = hand; run.hand = hand; run.last = event.timeStamp;
      playSound('tap');
      stage.querySelector('header span').textContent = `${COUNT - run.done.length} to go`;
      if (run.done.length >= COUNT) void finish(); else next();
    };
    stage.onclick = event => {
      const what = event.target.closest('[data-mo]')?.dataset.mo;
      if (what === 'close') stage.close();
      else if (what === 'again') intro();
      else if (what === 'use') void act({ type:'flicks-use' }).then(() => { stage.close(); showPlan(); });
    };
    intro();
  }
  stage.addEventListener('close', () => { stage.onpointermove = stage.onpointerdown = stage.onclick = stage.onkeydown = null; });

  return { orbit, orbitCard, banner, flickCard, story, flicks };
})();
