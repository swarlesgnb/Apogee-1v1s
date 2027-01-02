/* The aim coach on screen: Today, Your aim, Theory, and a word before and after a match.
   Every judgement comes from the main process (aimService.ts). This only draws it. */
(() => {
  const e = esc;
  const $id = id => document.getElementById(id);
  const api = window.apogee?.aim ? window.apogee : null;
  const sample = window.__APOGEE_AIM__ || null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const moments = window.ApogeeMoments;
  let view = sample?.view || null, theory = sample?.theory || null;
  let note = '', busy = false, chosen = null, chapter = null, restEnds = 0, resting = null;

  const PHASES = { warmup:'Warm up', focus:'Focus', mix:'Mix', call:'Call it', rest:'Rest' };
  const skillKind = skill => theory?.skills[skill]?.kind;
  const symbols = {
    warmup:'M13 2c1 6-4 6-2 11 2-1 4-3 5-6 4 4 5 8 2 12a8 8 0 0 1-13-8c0 2 1 3 2 3-1-5 4-8 6-12Z',
    focus:'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0Zm7 0h2',
    mix:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3m4-6c1-2 3-3 4-3h3m-3-3 3 3-3 3',
    call:'M5 22V4m0 0c5-5 8 4 15-1v11c-7 5-10-4-15 1',
    clock:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Zm0 4v5l3 2',
    play:'M6 4.8a1 1 0 0 1 1.5-.9l12 7.2a1.05 1.05 0 0 1 0 1.8l-12 7.2A1 1 0 0 1 6 19.2Z',
    arrow:'M4 12h16m-7-7 7 7-7 7',
    down:'m6 9 6 6 6-6',
    spark:'M10 3c1 6 2 8 8 9-6 1-7 3-8 9-1-6-2-8-8-9 6-1 7-3 8-9ZM19 2v6m-3-3h6',
    plan:'M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1',
    radar:'m12 2 9 5v10l-9 5-9-5V7Zm0 5 4 3-1 6-6 1-3-6Z',
  };
  const mark = key => `<svg class="coach-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${symbols[key]}"/></svg>`;
  const reportOf = skill => view?.report.skills.find(s => s.skill === skill);
  const icon = skill => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${disciplineOf(skill).path}</svg>`;
  const signed = (n, digits = 0) => (n >= 0 ? '+' : '−') + Math.abs(n * 100).toFixed(digits) + '%';
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const bandName = level => view.windows[Math.max(0, Math.min(view.windows.length - 1, Math.floor((level ?? 0) / 4)))] || '';
  const score = n => n < 100 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US');

  function amount(metric, n) {
    if (n === null || n === undefined) return '';
    if (metric === 'acc' || metric === 'stall') return (n * 100).toFixed(1) + '%';
    if (metric === 'fade') return signed(n);
    if (metric === 'pace') return n.toFixed(2) + ' a second';
    if (metric === 'ttk') return Math.round(n * 1000) + ' ms';
    return score(n);
  }
  function goalText(b) {
    if (b.metric === 'done') return plural(b.maxRuns, 'run') + ', no target';
    if (b.metric === 'call') return b.call === null ? 'Call your score' : `Land within 4% of ${score(b.call)}`;
    if (b.target === null) return 'Your first run sets the target';
    const t = amount(b.metric, b.target);
    switch (b.metric) {
      case 'acc': return skillKind(b.skill) === 'tracking' ? `Stay on target ${t} of the time` : `Hit ${t} of your shots`;
      case 'pace': return `Get ${b.target.toFixed(2)} kills a second`;
      case 'stall': return `Keep long pauses under ${t}`;
      case 'fade': return b.target >= 0 ? 'Finish as fast as you start' : `Lose less than ${Math.abs(b.target * 100).toFixed(0)}% of your pace by the end`;
      case 'ttk': return `Finish kills in ${t}`;
      default: return `Score ${t}`;
    }
  }

  /* ------------------------------------------------------------------ charts */

  /** Six skills, four rings for the four difficulties. Solid is the best, dashed a bad day. */
  function constellation(size, pick) {
    const c = size / 2, R = size * 0.34, skills = view.report.skills;
    const at = (i, level) => {
      const a = -Math.PI / 2 + i * Math.PI / 3, r = R * Math.max(0.03, Math.min(1, (level ?? 0) / 16));
      return [c + Math.cos(a) * r, c + Math.sin(a) * r];
    };
    const ring = n => skills.map((_, i) => at(i, n).map(v => v.toFixed(1)).join()).join(' ');
    const shape = key => skills.map((s, i) => at(i, s[key]).map(v => v.toFixed(1)).join()).join(' ');
    const focus = view.session?.skill || view.report.focus;
    const marks = skills.map((s, i) => {
      const [x, y] = at(i, s.level), a = -Math.PI / 2 + i * Math.PI / 3;
      const lx = c + Math.cos(a) * (R + 16), ly = c + Math.sin(a) * (R + 20);
      const anchor = Math.abs(Math.cos(a)) < 0.1 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
      const [first, second] = s.skill.split(' ');
      const tip = s.level === null ? `${s.skill}: not played yet` : `${s.skill}: best ${bandName(s.level)} (${s.level.toFixed(1)} of 16), bad day ${s.floor.toFixed(1)}`;
      const on = (pick ? chosen : focus) === s.skill;
      return `<g class="aim-star${on ? ' on' : ''}${s.level === null ? ' empty' : ''}" data-tip="${e(tip)}"${pick ? ` data-aim-skill="${e(s.skill)}"` : ''}>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16" fill="transparent"/>
        <circle class="aim-star-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${on ? 6 : 4}"/>
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}"><tspan x="${lx.toFixed(1)}">${e(first)}</tspan><tspan x="${lx.toFixed(1)}" dy="1.15em">${e(second)}</tspan></text></g>`;
    }).join('');
    const names = skills.map(s => `${s.skill} ${s.level === null ? 'not played' : bandName(s.level)}`).join(', ');
    return `<svg class="aim-constellation" viewBox="0 0 ${size} ${size}" role="img" aria-label="${e('Your level in each skill: ' + names)}">
      ${[4, 8, 12, 16].map(n => `<polygon class="aim-ring" points="${ring(n)}"/>`).join('')}
      ${skills.map((_, i) => { const [x, y] = at(i, 16); return `<line class="aim-ring" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')}
      <polygon class="aim-best" points="${shape('level')}"/><polygon class="aim-floor" points="${shape('floor')}"/>${marks}</svg>
      <div class="aim-legend"><span><i class="solid"></i>Your best</span><span><i class="dashed"></i>A bad day</span><span>Rings are ${view.windows.map(e).join(', ')}</span></div>`;
  }

  function flightPath(s) {
    const groups = [];
    s.blocks.forEach((b, i) => {
      const last = groups[groups.length - 1];
      const phase = b.phase === 'rest' ? 'focus' : b.phase;
      if (last?.phase === phase) last.blocks.push([b, i]); else groups.push({ phase, blocks:[[b, i]] });
    });
    return `<ol class="aim-path" aria-label="Session plan">${groups.map(g => {
      const runs = g.blocks.reduce((n, [b]) => n + b.maxRuns, 0);
      return `<li class="phase-${g.phase}" style="flex-grow:${Math.max(2, runs)}"><div class="aim-path-bar">${g.blocks.map(([b]) => `<i class="${({ live: 'now', todo: 'next' })[b.status] ?? b.status}${b.held ? ' held' : ''}${b.phase === 'rest' ? ' rest' : ''}" style="flex-grow:${b.maxRuns || 0.6}" data-tip="${e(b.phase === 'rest' ? 'A minute off the mouse' : `${b.label}: ${goalText(b)}`)}"></i>`).join('')}</div>
        <strong>${mark(g.phase)}${s.kind === 'map' ? 'First look' : PHASES[g.phase]}</strong><small>${s.kind === 'map' ? 'Six skills' : plural(runs, 'run')}</small></li>`;
    }).join('')}</ol>`;
  }

  /** Where the target is, where the player usually is, and every try so far. */
  function gauge(b) {
    if (b.metric === 'done' || b.target === null || b.metric === 'call') return '';
    const tries = b.attempts.filter(a => a.value !== null);
    const all = [b.target, b.usual, ...tries.map(a => a.value)].filter(v => v !== null);
    let lo = Math.min(...all), hi = Math.max(...all);
    const pad = Math.max((hi - lo) * 0.25, Math.abs(b.target) * 0.02, 0.005);
    lo -= pad; hi += pad;
    const at = v => { const p = (v - lo) / (hi - lo) * 100; return (b.better === 'up' ? p : 100 - p).toFixed(1); };
    return `<div class="aim-gauge"><div class="aim-gauge-track"><div class="aim-gauge-zone" style="left:${at(b.target)}%"></div>
      ${b.usual !== null ? `<span class="aim-gauge-usual" style="left:${at(b.usual)}%" data-tip="You usually do ${e(amount(b.metric, b.usual))}"></span>` : ''}
      ${tries.map((a, i) => `<span class="aim-gauge-try${a.pass ? ' pass' : ''}${i === tries.length - 1 ? ' last' : ''}" style="left:${at(a.value)}%;--from:${b.usual === null ? 0 : at(b.usual)}%" data-tip="Run ${i + 1}: ${e(amount(b.metric, a.value))}"></span>`).join('')}</div>
      <div class="aim-gauge-words"><span>${b.usual !== null ? 'Usually ' + e(amount(b.metric, b.usual)) : ''}</span><span>Target ${e(amount(b.metric, b.target))}</span></div></div>`;
  }

  function line(points, { w = 560, h = 150, low, high, labels, tips, mark } = {}) {
    const ys = points.filter(v => v !== null);
    const lo = low ?? Math.min(...ys), hi = high ?? Math.max(...ys);
    const X = i => 8 + i * (w - 16) / Math.max(1, points.length - 1), Y = v => h - 26 - (v - lo) / Math.max(1e-9, hi - lo) * (h - 44);
    let d = '', pen = false;
    points.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; });
    return `<svg class="aim-line" viewBox="0 0 ${w} ${h}" aria-hidden="true">${mark === undefined ? '' : `<line class="aim-base" x1="0" x2="${w}" y1="${Y(mark)}" y2="${Y(mark)}"/>`}
      <path d="${d}"/>${points.map((v, i) => v === null ? '' : `<g data-tip="${e(tips[i])}"><rect x="${(X(i) - w / points.length / 2).toFixed(1)}" y="0" width="${(w / points.length).toFixed(1)}" height="${h}" fill="transparent"/><circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="4"/></g>`).join('')}
      ${labels.map((t, i) => t ? `<text x="${X(i).toFixed(1)}" y="${h - 4}" text-anchor="${i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}">${e(t)}</text>` : '').join('')}</svg>`;
  }

  /** Speed against accuracy on one scenario, with the best quarter of runs filled in. */
  function tradeoff(map) {
    const pts = map.points.filter(p => p.acc !== null && p.pace !== null);
    if (pts.length < 6) return '';
    const w = 560, h = 260, xs = pts.map(p => p.acc), ys = pts.map(p => p.pace);
    const span = (v, min) => { const lo = Math.min(...v), hi = Math.max(...v), pad = Math.max((hi - lo) * 0.1, min); return [lo - pad, hi + pad]; };
    const [x0, x1] = span(xs, 0.005), [y0, y1] = span(ys, 0.03);
    const X = v => 46 + (v - x0) / (x1 - x0) * (w - 62), Y = v => h - 36 - (v - y0) / (y1 - y0) * (h - 54);
    const cut = [...pts].map(p => p.score).sort((a, b) => b - a)[Math.floor(pts.length / 4)];
    return `<figure class="aim-figure"><figcaption><strong>Speed and accuracy on ${e(map.label)}</strong><span>Your last ${pts.length} runs</span></figcaption>
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Kills per second against accuracy for your last ${pts.length} runs">
      <line class="aim-base" x1="46" x2="${w - 16}" y1="${h - 36}" y2="${h - 36}"/><line class="aim-base" x1="46" x2="46" y1="18" y2="${h - 36}"/>
      ${pts.map(p => `<circle class="aim-run${p.score >= cut ? ' top' : ''}" cx="${X(p.acc).toFixed(1)}" cy="${Y(p.pace).toFixed(1)}" r="5" data-tip="${e(`${score(p.score)}: ${(p.acc * 100).toFixed(1)}% accuracy, ${p.pace.toFixed(2)} kills a second`)}"/>`).join('')}
      <text x="46" y="${h - 18}">${(x0 * 100).toFixed(0)}%</text><text x="${w - 16}" y="${h - 18}" text-anchor="end">${(x1 * 100).toFixed(0)}%</text><text x="${w / 2}" y="${h - 4}" text-anchor="middle">Accuracy</text>
      <text x="40" y="${h - 36}" text-anchor="end">${y0.toFixed(1)}</text><text x="40" y="26" text-anchor="end">${y1.toFixed(1)}</text><text x="46" y="11">Kills a second</text></svg>
      <div class="aim-legend"><span><i class="dot top"></i>Your best quarter of runs</span><span><i class="dot"></i>The rest</span></div></figure>`;
  }

  /* ------------------------------------------------------------------- today */

  function readyLine() {
    const r = view.report.readiness;
    if (r.state === 'cold') return `Give it about ${plural(r.left, 'run')} to warm up${view.report.curve.measured ? '' : ', that’s what most people need'}.`;
    if (r.state === 'warming') return `${plural(r.runs, 'run')} in. About ${r.left} more and you’re warm.`;
    if (r.state === 'tired') return `${plural(r.runs, 'run')} in and your scores are dropping. Good time to stop.`;
    return `${plural(r.runs, 'run')} in, you’re warm.`;
  }

  function lastRun() {
    const r = view.lastRun;
    if (!r) return '';
    return `<section class="aim-card"><h3>Last run</h3><div class="aim-last"><div><strong>${e(r.label)}</strong><p>${e(r.line)}</p></div><div class="aim-last-score"><b>${score(r.score)}</b>${r.vsUsual === null ? '' : `<small>${signed(r.vsUsual, 1)} on your usual</small>`}</div></div>${facts(r)}</section>`;
  }
  const UNIT = (unit, label, v) => label.startsWith('Pace at') ? signed(v) : unit === '%' ? (v * 100).toFixed(1) + '%' : unit === 's' ? Math.round(v * 1000) + ' ms' : v.toFixed(2);
  const facts = r => r.facts.length ? `<dl class="aim-facts">${r.facts.map(f => `<div><dt>${e(r.skill && skillKind(r.skill) === 'tracking' && f.label === 'Accuracy' ? 'Time on target' : f.label)}</dt><dd><b>${UNIT(f.unit, f.label, f.value)}</b> <span>usually ${UNIT(f.unit, f.label, f.usual)}</span></dd></div>`).join('')}</dl>` : '';

  function welcome() {
    // Before there are scores this is the whole screen's job, so the folder button is the
    // big one here and the separate notice above Today stays out of the way (sunrise.css).
    const ready = view?.connected;
    return `<section class="aim-hero aim-welcome"><div class="aim-hero-main">
      <div class="aim-kicker">${mark('spark')} ${ready ? 'You’re hooked up' : 'Hey, welcome in'}</div>
      <h1>${ready ? 'Now go shoot some stuff.' : 'First, where are your scores?'}</h1>
      <p class="aim-why">${ready ? 'Play a few runs in KovaaK’s and leave this open. Your scores show up here on their own, then you get a session for whatever needs work.' : 'Pick your KovaaK’s stats folder and Apogee will go through your runs to see what needs work. It only reads the files, it never changes them.'}</p>
      <div class="aim-actions">${ready ? '<button type="button" class="aim-go" data-aim="start">Start a first session</button>' : api ? '<button type="button" class="aim-go" data-aim-connect>Pick stats folder</button>' : ''}<button type="button" class="aim-quiet" data-aim-route="theory">How it works</button>${ready ? '<button type="button" class="aim-quiet" data-mo="flicks">Try the flick test</button>' : ''}</div></div></section>`;
  }

  function planned(s) {
    const r = s.skill ? reportOf(s.skill) : null;
    const fault = theory.faults[s.fault];
    const recap = moments.banner(view);
    const focus = s.skill || 'First look';
    return `<section class="aim-hero"><div class="aim-hero-main">
        <div class="aim-kicker">${s.skill ? icon(s.skill) : mark('radar')} ${view.skill ? 'Your pick' : 'Up today'}</div>
        <h1 class="aim-skill">${e(focus)}</h1>
        <p class="aim-why">${e(s.why)}</p>
        <div class="aim-setup">
          <div class="aim-minutes" role="group" aria-label="Session length">${[15, 30, 45, 60].map(m => `<button type="button" data-aim-minutes="${m}" aria-pressed="${m === view.minutes}">${m} min</button>`).join('')}</div>
          <label class="aim-pick"><span>Swap skill</span>${mark('down')}
            <select id="aimSkill" aria-label="Training focus"><option value="">${view.report.focus ? 'Coach’s pick' : 'A bit of everything'}</option>${theory.order.map(k => `<option ${view.skill === k ? 'selected' : ''}>${e(k)}</option>`).join('')}</select>
          </label>
        </div>
        <div class="aim-actions">
          <button type="button" class="aim-go" data-aim="start"${busy ? ' disabled' : ''}>${mark('play')} Start session</button>
          <span class="aim-ready">${e(readyLine())}</span>
        </div>
      </div></section>
      <div class="aim-overview">
        <div class="aim-briefing">
          <section class="aim-card aim-plan">
            <header class="aim-card-head"><h3>${mark('plan')} The plan</h3><span>${mark('clock')} ${view.minutes} min</span></header>
            ${flightPath(s)}
            <details><summary>
              ${s.kind === 'map' ? '' : `<span class="aim-pointer">${mark('spark')}${e(fault.cue)}</span>`}
              <span>Every step ${mark('down')}</span>
            </summary>
              ${s.kind === 'map' ? '' : `<p class="aim-reason">${e(fault.title)}</p>`}
              ${r?.lever ? `<p class="aim-lever">${e(r.lever.text)}</p>` : ''}
              <ol class="aim-steplist">${s.blocks.map(b => `<li><span>${PHASES[b.phase]}</span><strong>${e(b.label)}</strong><small>${b.phase === 'rest' ? 'One minute' : e(goalText(b))}</small></li>`).join('')}</ol>
            </details>
          </section>
          ${recap || moments.flickCard(view)}
        </div>
        <section class="aim-card aim-hero-side">
          <header class="aim-card-head"><h3>${mark('radar')} Your six skills</h3><button type="button" data-aim-route="profile">See more ${mark('arrow')}</button></header>
          ${constellation(360)}
        </section>
      </div>
      <div class="aim-row mo-row">${moments.orbitCard(view)}<div class="mo-side">${lastRun()}${recap ? moments.flickCard(view) : ''}</div></div>`;
  }

  function cockpit(s) {
    const b = s.blocks[s.at];
    if (!b) return '';
    const last = b.attempts[b.attempts.length - 1] || null;
    const before = s.blocks.slice(0, s.at).reverse().find(x => x.attempts.length && x.phase !== 'rest');
    const lens = theory.lenses[b.lens];
    let said = '';
    if (s.stray) said = b.phase === 'call' && b.call === null && s.stray === b.scenario ? 'That run came before your call, so it doesn’t count. Type your number, then play.' : `That was ${e(s.stray)}. This step is ${e(b.label)}.`;
    else if (last && last.pass === null && b.metric !== 'done') said = last.value === null ? 'That run was paused or too short to read, so go again.' : `<b>${e(amount(b.metric, last.value))}</b>There’s your starting point.`;
    else if (last && last.pass !== null) said = (last.pass ? `<b>${e(amount(b.metric, last.value))}</b>Nice, got it.` : `<b>${e(amount(b.metric, last.value))}</b>Not quite.`) + (b.moved === 'down' && !last.pass ? ' Target’s down a bit.' : b.moved === 'up' && b.attempts.length === 1 ? ' Target’s up a bit.' : '');
    else if (!last && before) said = before.held ? `<b>${e(amount(before.metric === 'call' ? 'score' : before.metric, before.attempts[before.attempts.length - 1].value) || 'Done')}</b>That one’s done, here’s the next.` : before.phase === 'focus' && before.passes ? 'Moving on, that one’ll come back later.' : '';
    const head = `<div class="aim-live-head"><span>${s.kind === 'warmup' ? 'Pre-match warm-up' : s.kind === 'map' ? 'First look' : PHASES[b.phase]}</span><span>Step ${s.at + 1} of ${s.blocks.length}</span></div>`;
    if (b.phase === 'rest') {
      if (resting !== b.id) { resting = b.id; restEnds = Date.now() + 60_000; }
      return `<section class="aim-live">${head}<h1>${e(b.label)}</h1><p class="aim-cue">${e(b.cue)}</p><p class="aim-clock" id="aimRest" role="timer"></p><div class="aim-actions"><button type="button" class="aim-go" data-aim="skip">Continue</button><button type="button" class="aim-quiet" data-aim="end">End session</button></div>${flightPath(s)}</section>`;
    }
    const need = b.passes > 1 ? `${Math.min(b.passes, b.attempts.filter(a => a.pass).length)} of ${b.passes} times` : '';
    const won = last ? last.pass : before?.held;
    return `<section class="aim-live${landing ? ' beat' : ''}${landing && won ? ' won' : ''}">${head}
      <div class="aim-skill">${b.skill ? icon(b.skill) : ''}<span>${e(b.skill || '')} · ${e(view.windows[b.band] || '')}</span></div>
      <h1>${e(b.label)}</h1><p class="aim-cue">${e(b.cue)}</p><p class="aim-why">${e(lens.ask)}</p>
      <div class="aim-goal"><div><span>Goal</span><strong>${e(goalText(b))}</strong></div><div><span>${need ? 'Done' : 'Run'}</span><strong>${need || `${Math.min(b.attempts.length + 1, b.maxRuns)} of ${b.maxRuns}`}</strong></div></div>
      ${gauge(b)}<p class="aim-said${won ? ' pass' : ''}" role="status">${said}</p>
      ${b.phase === 'call' && b.call === null ? `<form class="aim-call" id="aimCall"><label>What are you gonna score?<input id="aimCallScore" inputmode="decimal" autocomplete="off" placeholder="${e(callHint(b))}"></label><button class="aim-go">Call it and play</button></form>`
        : `<div class="aim-actions"><button type="button" class="aim-go" data-aim="launch"${busy ? ' disabled' : ''}>Open in KovaaK’s</button><button type="button" class="aim-quiet" data-aim="skip">${b.attempts.length ? 'Next step' : 'Skip this step'}</button><button type="button" class="aim-quiet" data-aim="end">End session</button></div>`}
      ${flightPath(s)}</section>`;
  }
  /** The last score on it this session, which is a fair place to start guessing from. */
  const callHint = b => { const a = view.session.blocks.filter(x => x.scenario === b.scenario).flatMap(x => x.attempts); return a.length ? `You just scored ${score(a[a.length - 1].score)}` : 'Just a number'; };

  function finished(r) {
    const name = { acc:r.skill && skillKind(r.skill) === 'tracking' ? 'Time on target' : 'Accuracy', pace:'Kills a second', stall:'Long pauses', fade:'Pace at the end', ttk:'Time to finish a kill' };
    const miss = r.call ? r.call.said / r.call.got - 1 : 0;
    const call = r.call ? Math.abs(miss) <= 0.04 ? `You called ${score(r.call.said)} and scored ${score(r.call.got)}. Basically nailed it.` : `You called ${score(r.call.said)} and scored ${score(r.call.got)}. ${miss > 0 ? 'Bit optimistic.' : 'You lowballed yourself.'}` : '';
    const kind = r.skill ? skillKind(r.skill) : null;
    return `<section class="aim-live aim-done"><div class="aim-live-head"><span>Session done</span><button type="button" class="aim-quiet" data-aim="dismiss">Close</button></div>
      <div class="aim-done-words"><h1>${r.kind === 'map' ? 'Ok, now there’s something to go on.' : r.goals && r.held === r.goals ? 'Hit every goal, nice.' : r.held ? `${r.held} of ${plural(r.goals, 'goal')}.` : 'Rough one. Happens.'}</h1>
      <p class="aim-why">${plural(r.runs, 'run')} in ${plural(Math.max(1, r.minutes), 'minute')}${r.bests ? `, with ${plural(r.bests, 'new best', 'new bests')}` : ''}. ${e(call)}</p>
      ${r.moved ? `<div class="aim-goal"><div><span>${name[r.moved.metric]}, usually</span><strong>${amount(r.moved.metric, r.moved.from)}</strong></div><div><span>Today</span><strong>${amount(r.moved.metric, r.moved.to)}</strong></div></div>` : ''}
      ${kind ? `<fieldset class="aim-feel"><legend>${r.feel ? 'Got it, your next session goes off that.' : 'How’d it feel? Your stats can’t show that, and it changes what you get next.'}</legend>${theory.feel[kind].map(f => `<button type="button" data-aim-feel="${f.key}" aria-pressed="${r.feel === f.key}">${e(f.label)}</button>`).join('')}</fieldset>` : ''}
      <div class="aim-actions"><button type="button" class="aim-go" data-aim-route="queue">Queue a 1v1</button><button type="button" class="aim-quiet" data-aim-route="profile">See your skills</button></div></div>
      <div class="aim-done-orbit">${moments.orbit(view.orbit.now, { size:420, pop:landing ? view.orbit.now.today : null })}<span>Day ${view.orbit.now.days.length} of your ${view.orbit.now.year} orbit</span></div></section>`;
  }

  function renderToday() {
    const root = $id('coachToday');
    if (!root) return;
    const focused = root.contains(document.activeElement) ? focusKey(document.activeElement) : null;
    const typed = $id('aimCallScore')?.value;
    const open = root.querySelector('details')?.open;
    const wasLive = document.body.classList.contains('aim-session-live');
    const s = view?.session;
    hear(s);
    let body;
    if (!theory || !view || !view.report.totalRuns && !(s && s.startedAt)) body = view && !view.report.totalRuns || !view ? welcome() : '';
    else if (s && s.startedAt !== null) body = cockpit(s);
    else if (view.result) body = finished(view.result) + `<div class="aim-row">${lastRun()}${moments.flickCard(view)}</div>`;
    else body = planned(s);
    $id('railFlick').hidden = !view?.connected || !theory || Boolean(s && s.startedAt !== null);
    const html = (note ? `<p class="aim-note" role="alert">${e(note)}</p>` : '') + body;
    if (html !== drawn) { root.innerHTML = html; drawn = html; }
    document.body.classList.toggle('aim-session-live', Boolean(s && s.startedAt !== null));
    // Starting or finishing can replace a much longer page.
    if (wasLive !== document.body.classList.contains('aim-session-live') && document.body.dataset.screen === 'home') {
      document.querySelector('.scroll').scrollTop = 0;
    }
    if (typed && $id('aimCallScore')) $id('aimCallScore').value = typed;
    if (open && root.querySelector('details')) root.querySelector('details').open = true;
    if (focused) [...root.querySelectorAll('button,select,input')].find(el => focusKey(el) === focused)?.focus({ preventScroll:true });
    tickRest();
  }
  /* A run landing is the moment a session is made of, so it is played once, for as long as
     `landing` names it. Drawing the same thing twice leaves the page alone, which is what
     keeps a second update from starting it again. */
  let landing = null, heard, drawn = null;
  function hear(s) {
    const b = s && s.startedAt !== null ? s.blocks[s.at] : null, done = view?.result?.id || '';
    const now = b ? `${s.id}|${b.id}:${b.attempts.length}|${s.at}` : done ? `done|${done}` : '';
    if (heard === now) return;
    const first = heard === undefined;
    heard = now;
    landing = null;
    if (first || !now) return;
    const before = b && s.blocks[s.at - 1];
    if (b && !b.attempts.length && !before?.attempts.length) return;
    landing = now;
    clearTimeout(hear.over);
    hear.over = setTimeout(() => { landing = null; }, 1600);
    // The run itself already makes a sound; this answers it a beat later.
    const good = b ? b.attempts.length ? b.attempts[b.attempts.length - 1].pass : before.held : true;
    if (good) setTimeout(() => playSound(b ? 'ok' : 'celebrate'), 320);
  }
  const focusKey = el => el.id || JSON.stringify(el.dataset);
  function tickRest() {
    const el = $id('aimRest');
    if (!el) return;
    const left = Math.max(0, Math.ceil((restEnds - Date.now()) / 1000));
    el.textContent = left ? `${left} seconds` : 'Break’s over, go whenever.';
  }
  setInterval(() => { if (!document.hidden) tickRest(); }, 500);

  /* ---------------------------------------------------------------- your aim */

  const GEAR = { faster:'You’ve got accuracy to spare, so speed up.', hold:'Stay at this pace until it feels easy.', slower:'Slow down until you stop missing.' };
  const FIT = { 'too-hard':'You’ve been playing a bit above your level here.', 'too-easy':'You’ve been playing a bit below your level here.', right:'The difficulty you play is about right.', new:'' };

  function renderAim() {
    const root = $id('coachAim');
    if (!root) return;
    if (!view || !theory || !view.report.skills.some(s => s.runs)) { root.innerHTML = '<section class="aim-card"><h3>Nothing here yet</h3><p>Play a few runs of any Apogee scenario and this fills itself in.</p></section>'; return; }
    if (!chosen) chosen = view.report.focus || view.report.skills.find(s => s.runs)?.skill;
    const s = reportOf(chosen), fault = theory.faults[s.fault], t = theory.skills[chosen];
    const trend = s.trend === null ? '' : Math.abs(s.trend) < 0.01 ? 'Same as last month' : `${signed(s.trend, 1)} on last month`;
    const c = view.report.curve, calls = view.report.calls;
    root.innerHTML = `<div class="aim-atlas"><section class="aim-card">${constellation(420, true)}</section>
      <section class="aim-card aim-skills" role="tablist" aria-label="Skills">${view.report.skills.map(k => `<button type="button" role="tab" aria-selected="${k.skill === chosen}" data-aim-skill="${e(k.skill)}">${icon(k.skill)}<span><strong>${e(k.skill)}</strong><small>${k.level === null ? k.runs ? 'No rank yet' : 'Not played' : e(theory.faults[k.fault].title)}</small></span><b>${k.level === null ? '' : e(bandName(k.level))}</b><i style="width:${((k.level ?? 0) / 16 * 100).toFixed(1)}%"></i></button>`).join('')}</section></div>
      <section class="aim-card aim-detail"><header><div><div class="aim-skill">${icon(chosen)}<span>${e(chosen)}</span></div><h2>${e(fault.title)}</h2><p class="aim-why">${e(fault.means)}</p></div>
        <div class="aim-actions"><button type="button" class="aim-go" data-aim-work="${e(chosen)}">Work on this</button><button type="button" class="aim-quiet" data-aim-chapter="${e(chosen)}">Read about it</button></div></header>
        ${s.readings.length ? `<table class="aim-readings"><thead><tr><th scope="col">Your habits</th><th scope="col">Lately</th><th scope="col">On your best runs</th></tr></thead><tbody>${s.readings.map(r => `<tr><th scope="row">${e(t.kind === 'tracking' && r.key === 'acc' ? 'Time on target' : r.label)}</th><td>${UNIT(r.unit, r.label, r.usual)}</td><td>${r.key === 'swing' ? '' : UNIT(r.unit, r.label, r.best)}</td></tr>`).join('')}</tbody></table>` : ''}
        <ul class="aim-says">${[s.lever?.text, s.gear && GEAR[s.gear], FIT[s.fit], trend, s.provisional && s.runs ? 'You’ve played fewer than three scenarios here, so this’ll jump around.' : ''].filter(Boolean).map(x => `<li>${e(x)}</li>`).join('')}</ul>
        <div class="aim-figures">${s.map ? tradeoff(s.map) : ''}
        ${s.history.filter(v => v !== null).length >= 2 ? `<figure class="aim-figure"><figcaption><strong>Best level, last 12 weeks</strong><span>${e(bandName(s.level))}, ${s.level.toFixed(1)} of 16</span></figcaption>${line(s.history, { h:260, labels:s.history.map((_, i) => i === 0 ? '12 weeks ago' : i === 11 ? 'Now' : ''), tips:s.history.map((v, i) => v === null ? '' : `${i === 11 ? 'This week' : plural(11 - i, 'week') + ' ago'}: ${v.toFixed(1)} of 16`) })}</figure>` : ''}</div></section>
      <div class="aim-row"><section class="aim-card"><h3>How long you take to warm up</h3>${c.measured ? `${line(c.buckets.map(b => b.ratio), { mark:1, labels:c.buckets.map((b, i) => i === 0 ? 'Run 1' : i === c.buckets.length - 1 ? `Run ${b.from}` : ''), tips:c.buckets.map(b => `Run ${b.from}${b.to > b.from ? ' to ' + b.to : ''}: ${signed(b.ratio - 1, 1)} on your usual`) })}<p>You’re back to your normal scores after about ${plural(c.warm, 'run')}.${c.tires ? ` They start dropping around run ${c.tires}.` : ' After that they hold for as long as you usually play.'}</p>` : '<p>Not enough days to tell yet, so you get three warm-up runs for now.</p>'}</section>
      <section class="aim-card"><h3>How good your calls are</h3><p>${calls ? `Your called shots are off by ${(calls.miss * 100).toFixed(1)}% on average over ${plural(calls.n, 'session')}. ${Math.abs(calls.bias) < 0.02 ? 'No real lean either way.' : calls.bias > 0 ? 'You tend to guess high.' : 'You tend to guess low.'}` : 'At the end of a session you call a score and try to hit it. How close you get shows up here.'}</p></section></div>
      <div class="aim-row mo-row">${moments.orbitCard(view)}<div class="mo-side">${moments.flickCard(view)}</div></div>`;
  }

  /* ------------------------------------------------------------------ theory */

  const GRADE = { measured:'Measured', mixed:'Mixed evidence', coaching:'Coaching' };
  const cite = ids => ids.map(id => theory.sources.find(s => s.id === id)).filter(Boolean).map(s => `<a href="${e(s.url)}" target="_blank" rel="noreferrer">${e(s.name)}</a>`).join(', ');

  function renderTheory() {
    const root = $id('theoryRoot');
    if (!root || !theory) return;
    chapter ||= view?.report.focus || theory.order[0];
    const t = theory.skills[chapter];
    const faults = [...new Set(theory.feel[t?.kind || 'clicking'].map(f => f.key))].filter(k => k !== 'balanced').map(k => theory.faults[k]);
    root.innerHTML = `<header class="aim-theory-head"><h1>How aiming works</h1><p>Pick a skill to see what usually goes wrong and what to do instead.</p></header>
      <nav class="aim-chapters" aria-label="Chapters">${[...theory.order, 'practice'].map(k => `<button type="button" data-aim-chapter="${e(k)}"${k === chapter ? ' aria-current="true"' : ''}>${k === 'practice' ? '' : icon(k)}<span>${k === 'practice' ? 'How to practice' : e(k)}</span></button>`).join('')}</nav>
      ${t ? `<article class="aim-chapter"><header><h2>${e(chapter)}</h2><p class="aim-why">${e(t.is)}</p></header>
        <div class="aim-demos">${['wrong', 'right'].map(w => `<figure><canvas data-demo="${w}" role="img" aria-label="${e(t.mistake[w])}"></canvas><figcaption><strong>${w === 'wrong' ? 'The usual mistake' : 'What to do instead'}</strong><p>${e(t.mistake[w])}</p></figcaption></figure>`).join('')}</div>
        <div class="aim-row"><section class="aim-card"><h3>When it’s going well</h3><p>${e(t.feels)}</p><h3>Stuff to think about mid-run</h3><ul class="aim-cues">${t.cues.map(c => `<li>${e(c)}</li>`).join('')}</ul></section>
        <section class="aim-card"><h3>If this is you</h3><dl class="aim-fixes">${faults.map(f => `<dt>${e(f.title)}</dt><dd>${e(f.cue)}</dd>`).join('')}</dl><h3>Sensitivity</h3><p>Most people end up between ${t.cm[0]} and ${t.cm[1]} cm for a full turn. Try a few and keep what feels good.</p></section></div>
        ${chapter === 'Static Clicking' && view ? moments.flickCard(view) : ''}<p class="aim-sources">From ${cite(t.sources)}.</p></article>`
      : `<article class="aim-chapter"><header><h2>How to practice</h2><p class="aim-why">What the coach goes by, and how solid each bit is. “Measured” means there’s a study with real data behind it. “Coaching” means really good aimers teach it but nobody’s tested it.</p></header>
        <div class="aim-principles">${theory.principles.map(p => `<section><div><h3>${e(p.title)}</h3><span class="aim-grade ${p.grade}">${GRADE[p.grade]}</span></div><p>${e(p.body)}</p><p class="aim-inapp">${e(p.inApp)}</p><p class="aim-sources">${cite(p.sources)}</p></section>`).join('')}</div></article>`}`;
    demo.start();
  }

  /* Two small films per skill: the mistake and the fix. `at(t)` gives where things are at
     second t of a loop; positions run 0..1 across and down. */
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 3;
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const zig = t => { // A target that turns at uneven times, and where it is.
    const turns = [0, 0.7, 1.15, 2.1, 2.5, 3.3, 4]; let x = 0.3, dir = 1;
    for (let i = 1; i < turns.length; i++) { const end = Math.min(t, turns[i]); if (end > turns[i - 1]) x += dir * (end - turns[i - 1]) * 0.42; dir = -dir; }
    return [x, 0.5];
  };
  const SPOTS = [[0.18, 0.62], [0.4, 0.3], [0.63, 0.66], [0.84, 0.36]];
  const through = (t, each, moveFor, spots, aim) => {
    const i = Math.min(spots.length - 1, Math.floor(t / each)), k = (t - i * each) / moveFor;
    const from = i ? spots[i - 1] : [0.05, 0.5];
    return { i, pos:aim(from, spots[i], k, i), settled:t - i * each - moveFor };
  };
  const DEMOS = {
    'Static Clicking': { length:[4, 2.9], wrong(t) {
        const s = through(t, 1, 0.3, SPOTS, (a, b, k) => k < 1 ? mix(a, b, ease(k) * 1.22) : mix(a, b, 1.22 - 0.22 * Math.min(1, Math.floor((k - 1) * 3.2) / 5)));
        return { cursor:s.pos, targets:SPOTS.map((p, i) => ({ p, gone:i < s.i || i === s.i && s.settled > 0.62 })) };
      }, right(t) {
        const s = through(t, 0.62, 0.3, SPOTS, (a, b, k) => k < 1 ? mix(a, b, ease(k) * 0.93) : mix(a, b, 0.93 + 0.07 * ease((k - 1) * 3)));
        return { cursor:s.pos, targets:SPOTS.map((p, i) => ({ p, gone:i < s.i || i === s.i && s.settled > 0.14 })) };
      } },
    'Dynamic Clicking': { length:[4, 4], wrong(t) {
        const u = t % 2, T = [0.25 + u * 0.3, 0.42], was = [0.25 + 0.35 * 0.3, 0.42];
        return { cursor:u < 0.35 ? [0.1, 0.75] : mix([0.1, 0.75], was, ease((u - 0.35) / 0.25)), targets:[{ p:T }], click:u > 0.62 && u < 0.85, miss:true };
      }, right(t) {
        const u = t % 2, T = [0.25 + u * 0.3, 0.42];
        return { cursor:u < 0.35 ? [0.1, 0.75] : mix([0.1, 0.75], T, ease((u - 0.35) / 0.35)), targets:[{ p:T, gone:u > 1.25 }], click:u > 1.15 && u < 1.35 };
      } },
    'Precise Tracking': { length:[5, 5], r:9, wrong(t) {
        const T = k => [0.5 - Math.cos(k * Math.PI * 2 / 5) * 0.34, 0.5], step = Math.floor(t * 4) / 4, k = (t - step) * 4;
        const a = T(step - 0.2), b = T(step + 0.1), over = [b[0] + (b[0] - a[0]) * 0.35, b[1]];
        return { cursor:k < 0.35 ? mix(a, over, ease(k / 0.35)) : mix(over, b, ease((k - 0.35) * 2)), targets:[{ p:T(t) }] };
      }, right(t) { const T = [0.5 - Math.cos(t * Math.PI * 2 / 5) * 0.34, 0.5]; return { cursor:[0.5 - Math.cos((t - 0.03) * Math.PI * 2 / 5) * 0.34, 0.5], targets:[{ p:T }] }; } },
    'Reactive Tracking': { length:[4, 4], wrong(t) {
        const now = zig(t), soon = zig(Math.min(4, t + 0.28));
        return { cursor:[now[0] + (soon[0] - now[0]) * 1.5, 0.5], targets:[{ p:now }] };
      }, right(t) { return { cursor:zig(Math.max(0, t - 0.07)), targets:[{ p:zig(t) }] }; } },
    'Speed Switching': { length:[4, 2.4], wrong(t) {
        const order = [SPOTS[0], SPOTS[2], SPOTS[1], SPOTS[3]];
        const s = through(t, 1, 0.45, order, (a, b, k) => { const p = mix(a, b, ease(k)); return [p[0], p[1] - Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * 0.16]; });
        return { cursor:s.pos, targets:order.map((p, i) => ({ p, gone:i < s.i || i === s.i && s.settled > 0.2 })) };
      }, right(t) {
        const s = through(t, 0.5, 0.22, SPOTS, (a, b, k) => mix(a, b, ease(k)));
        return { cursor:s.pos, targets:SPOTS.map((p, i) => ({ p, gone:i < s.i || i === s.i && s.settled > 0.24 })) };
      } },
    'Evasive Switching': { length:[4, 3.4], wrong(t) {
        const sway = (p, k) => [p[0], p[1] + Math.sin(t * 3 + k * 2) * 0.13], all = [SPOTS[0], SPOTS[2], SPOTS[3]].map(sway);
        const s = through(t, 1.33, 0.25, all, (a, b, k) => { const p = mix(a, b, ease(k)); const shake = k > 1 ? 0.07 * Math.exp(-(k - 1) * 0.35) : 0; return [p[0] + Math.sin(t * 34) * shake, p[1] + Math.cos(t * 27) * shake]; });
        return { cursor:s.pos, targets:all.map(p => ({ p })) };
      }, right(t) {
        const sway = (p, k) => [p[0], p[1] + Math.sin(t * 3 + k * 2) * 0.13], all = [SPOTS[0], SPOTS[2], SPOTS[3]].map(sway);
        const s = through(t, 1.1, 0.3, all, (a, b, k) => mix(a, b, ease(k)));
        return { cursor:s.pos, targets:all.map((p, i) => ({ p, gone:i < s.i || i === s.i && s.settled > 0.7 })) };
      } },
  };
  const demo = (() => {
    let frame = 0;
    const showing = () => document.body.dataset.screen === 'theory' && !document.hidden && DEMOS[chapter];
    function paint(canvas, t) {
      const film = DEMOS[chapter], w = canvas.clientWidth, h = canvas.clientHeight, scale = devicePixelRatio || 1;
      if (!w) return;
      if (canvas.width !== Math.round(w * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
      const g = canvas.getContext('2d'), css = getComputedStyle(document.documentElement), ink = n => css.getPropertyValue(n).trim();
      const which = canvas.dataset.demo, at = k => film[which](Math.max(0, k)), now = at(t), R = film.r || 15;
      g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, w, h);
      const near = p => Math.hypot((p[0] - now.cursor[0]) * w, (p[1] - now.cursor[1]) * h) < R;
      for (const x of now.targets) if (!x.gone) {
        g.beginPath(); g.arc(x.p[0] * w, x.p[1] * h, R, 0, 7);
        g.fillStyle = near(x.p) ? ink('--brand') : ink('--rule-2'); g.fill();
      }
      // The trail is the lesson, so it is drawn as far back as still makes sense.
      const back = reduced.matches ? t : Math.min(t, 0.9);
      for (let i = 0; i < 48; i++) {
        const a = at(t - back + back * i / 48).cursor, b = at(t - back + back * (i + 1) / 48).cursor;
        g.beginPath(); g.moveTo(a[0] * w, a[1] * h); g.lineTo(b[0] * w, b[1] * h);
        g.globalAlpha = reduced.matches ? 0.7 : i / 48; g.lineWidth = 2; g.strokeStyle = ink(which === 'wrong' ? '--down' : '--up'); g.stroke();
      }
      g.globalAlpha = 1;
      const [x, y] = [now.cursor[0] * w, now.cursor[1] * h];
      g.strokeStyle = ink('--ink'); g.lineWidth = 2; g.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + dx * 4, y + dy * 4); g.lineTo(x + dx * 10, y + dy * 10); }
      g.stroke();
      if (now.click) { g.beginPath(); g.arc(x, y, 20, 0, 7); g.strokeStyle = ink(now.miss ? '--down' : '--up'); g.stroke(); }
    }
    function loop(ms) {
      frame = 0;
      if (!showing()) return;
      document.querySelectorAll('#theoryRoot canvas').forEach((c, i) => {
        // Each film is as long as it takes: the fix getting there sooner is half the point.
        const length = DEMOS[chapter].length[i];
        paint(c, reduced.matches ? length * 0.9 : (ms / 1000) % length);
      });
      if (!reduced.matches) frame = requestAnimationFrame(loop);
    }
    const start = () => { if (!frame && showing()) frame = requestAnimationFrame(loop); };
    document.addEventListener('visibilitychange', start);
    reduced.addEventListener('change', start);
    window.addEventListener('resize', start);
    return { start };
  })();

  /* ------------------------------------------------- before and after a match */

  const pickedCategory = () => { const name = $id('selectedDisciplineLabel')?.textContent.trim(); return theory?.skills[name] ? name : null; };
  function renderPreflight() {
    const el = $id('aimPreflight');
    if (!el) return;
    el.hidden = !view || !theory || !view.report.totalRuns;
    if (el.hidden) return;
    const skill = pickedCategory(), r = view.report.readiness, cold = r.state === 'cold' || r.state === 'warming';
    // Only a habit is worth carrying into a match; "move up a difficulty" is not.
    const fault = skill ? reportOf(skill).fault : null;
    const cue = !skill ? '' : ['new', 'balanced', 'coasting', 'overmatched'].includes(fault) ? theory.skills[skill].cues[0] : theory.faults[fault].cue;
    const inSession = view.session && view.session.startedAt !== null;
    el.innerHTML = `<div><strong>${r.state === 'tired' ? 'You look cooked' : cold ? 'Not warm yet' : 'You’re good to go'}</strong><p>${e(readyLine())}${skill ? ` For ${e(skill)}: ${e(cue)}` : ''}</p></div>${cold && !inSession && !(typeof activeMatch !== 'undefined' && activeMatch) ? `<button type="button" class="aim-quiet" data-aim-warm>Warm up first</button>` : ''}`;
  }
  async function debrief(rounds) {
    const el = $id('aimDebrief');
    if (!el) return;
    el.hidden = true;
    if (!api?.aimDebrief || !Array.isArray(rounds) || !rounds.length) return;
    const asked = rounds;
    debrief.latest = asked;
    const r = await api.aimDebrief(rounds.map(x => ({ scenario:x.scenario, score:x.yourScore ?? x.score }))).catch(() => null);
    const notes = (r?.notes || []).filter(Boolean);
    // A newer result can land while this one is being read.
    if (!notes.length || debrief.latest !== asked) return;
    el.hidden = false;
    el.innerHTML = `<div class="phead"><h2>How it went</h2><span class="note">Each round vs your usual</span></div><div class="pbody aim-debrief">${notes.map(n => `<section><header><strong>${e(n.label)}</strong><b>${n.vsUsual === null ? '' : signed(n.vsUsual, 1)}</b></header><p>${e(n.line)}</p>${facts(n)}</section>`).join('')}</div>`;
  }

  /* ------------------------------------------------------------------ wiring */

  function paint() { renderToday(); renderPreflight(); if (document.body.dataset.screen === 'profile') renderAim(); }
  function take(next) { if (next) view = next; paint(); }
  async function act(action) {
    if (!api) { note = 'This is just the preview. Sessions run in the desktop app.'; return renderToday(); }
    if (busy) return;
    busy = true; note = '';
    try {
      const r = await api.aimAction(action);
      note = r?.error || '';
      if (r?.view) view = r.view;
      return r;
    } catch (err) {
      note = err?.message || 'That didn’t work. Try again.';
    } finally {
      busy = false;
      paint();
    }
  }
  function openChapter(name) { chapter = name; if (document.body.dataset.screen === 'theory') renderTheory(); else openScreen('theory'); }
  function showPlan() {
    openScreen('home');
    document.querySelector('.scroll').scrollTop = 0;
    $id('coachToday').querySelector('.aim-go')?.focus({ preventScroll:true });
  }

  document.addEventListener('click', event => {
    const set = event.target.closest('#railFlick,#coachToday [data-mo],#coachAim [data-mo],#theoryRoot [data-mo]')?.dataset.mo;
    if (set === 'story') moments.story(view, { act:api ? act : async () => {}, share:api?.shareCard, native:Boolean(api?.shareCard) });
    else if (set === 'story-later') { if (api) void act({ type:'story-seen' }); else { view.story.fresh = false; renderToday(); } }
    else if (set === 'flicks') moments.flicks(view, { act, showPlan, sample:api ? null : sample?.flicks });
    const el = event.target.closest('[data-aim],[data-aim-connect],[data-aim-minutes],[data-aim-feel],[data-aim-route],[data-aim-skill],[data-aim-chapter],[data-aim-work],[data-aim-warm]');
    if (!el) return;
    const d = el.dataset;
    if (d.aim) void act({ type:d.aim });
    else if ('aimConnect' in d) $id('btnChoose')?.click();
    else if (d.aimMinutes) void act({ type:'plan', minutes:Number(d.aimMinutes) });
    else if (d.aimFeel) void act({ type:'reflect', feel:d.aimFeel });
    else if (d.aimRoute) openScreen(d.aimRoute);
    else if (d.aimChapter) { openChapter(d.aimChapter); document.querySelector(`#theoryRoot [data-aim-chapter="${CSS.escape(d.aimChapter)}"]`)?.focus({ preventScroll:true }); }
    else if (d.aimWork) void act({ type:'plan', skill:d.aimWork }).then(showPlan);
    else if ('aimWarm' in d) void act({ type:'warmup', skill:pickedCategory() }).then(showPlan);
    else if (d.aimSkill) { chosen = d.aimSkill; renderAim(); document.querySelector(`.aim-skills [data-aim-skill="${CSS.escape(chosen)}"]`)?.focus({ preventScroll:true }); }
  });
  document.addEventListener('change', event => { if (event.target.id === 'aimSkill') void act({ type:'plan', skill:event.target.value || null }); });
  document.addEventListener('submit', event => {
    if (event.target.id !== 'aimCall') return;
    event.preventDefault();
    void act({ type:'call', score:Number($id('aimCallScore').value.replace(/[,\s]/g, '')) });
  });

  // One tooltip for every mark that has something to say.
  const tip = document.createElement('div');
  tip.className = 'aim-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); document.body.append(tip);
  document.addEventListener('pointermove', event => {
    const el = event.target.closest?.('[data-tip]');
    tip.hidden = !el;
    if (!el) return;
    tip.textContent = el.dataset.tip;
    const box = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - box.width - 8, event.clientX + 14)) + 'px';
    tip.style.top = (event.clientY + 20 + box.height > innerHeight ? event.clientY - box.height - 10 : event.clientY + 18) + 'px';
  }, { passive:true });

  new MutationObserver(() => {
    const at = document.body.dataset.screen;
    if (at === 'theory') renderTheory();
    if (at === 'profile') renderAim();
    if (at === 'queue') renderPreflight();
  }).observe(document.body, { attributes:true, attributeFilter:['data-screen'] });
  const label = $id('selectedDisciplineLabel');
  if (label) new MutationObserver(renderPreflight).observe(label, { childList:true, characterData:true, subtree:true });

  async function load() {
    if (!api) return;
    try {
      const r = await api.aim();
      if (r?.theory) theory = r.theory;
      note = r?.error || '';
      if (r?.view) view = r.view;
    } catch (err) { note = err?.message || 'Your runs couldn’t be read.'; }
    paint();
    if (document.body.dataset.screen === 'theory') renderTheory();
  }
  if (api) {
    api.onAim?.(take);
    // The folder can be picked, or finish its first read, long after this loads.
    let known = null;
    api.onSnapshot?.(snap => { const runs = JSON.stringify([snap?.benchmark?.name, snap?.player?.runs ?? 0]); if (known !== runs) { known = runs; void load(); } });
    api.onSeasonChanged?.(() => void load());
    // "Warm" wears off while the window sits open.
    setInterval(() => { if (!document.hidden) void load(); }, 10 * 60_000);
    void load();
  }
  window.ApogeeCoach = { debrief };
  window.addEventListener('apogee:home-rendered', renderToday);
  paint();
  if (document.body.dataset.screen === 'theory') renderTheory();
})();
