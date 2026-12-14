(() => {
  const PAL = {
    dawn:    { bg:'#1F2A48', lit:'#F2B65A', sh:'#F4F0E6', mid:'#6E83AE', low:'#3D4F7A' },
    sky:     { bg:'#2F6AA3', lit:'#FFFFFF', sh:'#BFD8EE', mid:'#86B1DA', low:'#4C82B8' },
    terrace: { bg:'#3E5F3A', lit:'#EBC768', sh:'#F2EDDD', mid:'#9DBB7E', low:'#5E7E52' }
  };

  const HERO = {
    main: [[0,.52],[.06,.44],[.12,.40],[.18,.30],[.24,.22],[.30,.16],[.36,.20],[.42,.28],[.47,.25],[.52,.33],[.58,.30],[.63,.18],[.66,.06],[.675,.11],[.69,.04],[.72,.17],[.77,.27],[.83,.32],[.88,.28],[.94,.37],[1,.42]],
    l2:   [[0,.62],[.15,.50],[.3,.42],[.45,.47],[.6,.42],[.7,.36],[.8,.45],[.9,.47],[1,.54]],
    l3:   [[0,.64],[.2,.60],[.4,.63],[.6,.58],[.8,.62],[1,.6]]
  };

  const roughen = (pts, seed, amt) => {
    const r = rng(seed); let out = pts;
    for (let k = 0; k < 3; k++) {
      const n = [out[0]];
      for (let i = 0; i < out.length - 1; i++) {
        const [a, b] = out[i], [c, d] = out[i + 1];
        n.push([(a + c) / 2, (b + d) / 2 + (r() - .5) * amt * (c - a) * 6], out[i + 1]);
      }
      out = n; amt *= .6;
    }
    return out;
  };
  const rng = seed => () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const hashStr = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100000, 7);
  const interp = (p, x) => {
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = p[i], [c, d] = p[i + 1];
      if (x >= a && x <= c) return b + (d - b) * (x - a) / (c - a);
    }
    return p[p.length - 1][1];
  };

  function genRidge(key) {
    const r = rng(hashStr(key));
    let pts = [[0, .45 + r() * .15], [.5, .08 + r() * .14], [1, .4 + r() * .15]];
    let amp = .3;
    for (let k = 0; k < 5; k++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = pts[i], [c, d] = pts[i + 1];
        const mx = (a + c) / 2 + (r() - .5) * (c - a) * .3;
        let my = (b + d) / 2 + (r() - .5) * amp;
        my = Math.min(.6, Math.max(.04, my));
        next.push([mx, my], pts[i + 1]);
      }
      pts = next; amp *= .55;
    }
    const l2 = pts.map(([x, y]) => [x, Math.min(.78, y + .2 + (r() - .5) * .05)]);
    const l3 = [[0,.86],[.25,.83],[.5,.86],[.75,.82],[1,.85]];
    return { main: pts, l2, l3 };
  }

  function buildSegments(W, H, shape, pal, seedKey) {
    const r = rng(hashStr(seedKey) + 11);
    const step = W < 600 ? 2.6 : 3.2;
    const segs = [];
    for (let x = step / 2; x < W; x += step) {
      const nx = x / W;
      const y0 = interp(shape.main, nx) * H;
      const y1 = Math.max(interp(shape.l2, nx) * H, y0 + H * .06);
      const y2 = Math.max(interp(shape.l3, nx) * H, y1 + H * .04);
      const slope = interp(shape.main, Math.min(1, nx + .004)) - interp(shape.main, Math.max(0, nx - .004));
      const face = slope < 0 ? pal.lit : pal.sh;
      let y = y0;
      while (y < y1) {
        const e = Math.min(y + 4 + r() * 16, y1);
        segs.push([x, y, e, r() < .82 ? face : pal.mid]);
        y = e + 1 + r() * 3;
      }
      y = y1 + 2;
      while (y < y2) {
        const e = Math.min(y + 3 + r() * 10, y2);
        segs.push([x, y, e, r() < .9 ? pal.mid : face]);
        y = e + 2 + r() * 5;
      }
      y = y2 + 3;
      while (y < H) {
        const e = Math.min(y + 2 + r() * 6, H);
        if (r() < .6) segs.push([x, y, e, pal.low]);
        y = e + 3 + r() * 8;
      }
    }
    return segs;
  }

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards = [];

  function setupCard(el) {
    const canvas = el.querySelector('canvas');
    const key = el.dataset.ridge;
    const pal = PAL[el.dataset.pal] || PAL.dawn;
    const shape = key === 'hero' ? { ...HERO, main: roughen(HERO.main, 5, .05) } : genRidge(key);
    const card = { el, canvas, key, pal, shape, progress: reduce ? 1 : 0, segs: [], W: 0, H: 0 };
    cards.push(card);
    layout(card);
    return card;
  }

  function layout(card) {
    const { canvas } = card;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    card.W = W; card.H = H; card.dpr = dpr;
    card.segs = buildSegments(W, H, card.shape, card.pal, card.key);
    draw(card);
  }

  function draw(card) {
    const { canvas, W, H, dpr, shape, pal, segs, progress } = card;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath();
    shape.main.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, x * W, y * H));
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fillStyle = pal.bg;
    ctx.fill();
    ctx.lineWidth = W < 600 ? 1.1 : 1.35;
    ctx.lineCap = 'round';
    const byColor = {};
    for (const [x, y, e, c] of segs) {
      let end = e;
      if (progress < 1) {
        const top = interp(shape.main, x / W) * H;
        const local = Math.min(1, Math.max(0, progress * 1.35 - (x / W) * .35));
        const reach = top + local * local * (3 - 2 * local) * (H - top);
        if (y > reach) continue;
        end = Math.min(e, reach);
      }
      (byColor[c] ||= []).push(x, y, end);
    }
    for (const c in byColor) {
      const a = byColor[c];
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let i = 0; i < a.length; i += 3) { ctx.moveTo(a[i], a[i + 1]); ctx.lineTo(a[i], a[i + 2]); }
      ctx.stroke();
    }
  }

  function animate(card, ms) {
    if (reduce || card.progress >= 1) return;
    const t0 = performance.now();
    const tick = now => {
      card.progress = Math.min(1, (now - t0) / ms);
      draw(card);
      if (card.progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------- days + profile ---------- */
  const DAYS = [
    { t:'抵達加德滿都', sleep:'加德滿都', alt:1400, note:'機場接機，下午自由逛逛，住飯店。' },
    { t:'飛到博卡拉，上山第一天', sleep:'Ulleri', alt:2070, hrs:'3–4', note:'早上搭國內線飛博卡拉，坐車到登山口，沿著石階往上走。' },
    { t:'穿過杜鵑森林到 Ghorepani', sleep:'Ghorepani', alt:2860, km:5, hrs:'4–5', note:'距離短，讓身體慢慢適應高度。' },
    { t:'Poon Hill 日出', sleep:'Chuile', alt:2230, km:11, hrs:'6–7', peak:true, note:'清晨摸黑上 Poon Hill（3,210 m）等日出，看完回來吃早餐，再往 Chuile 走。' },
    { t:'走進 Modi 河谷', sleep:'Sinuwa', alt:2200, km:11, hrs:'5–6', note:'上上下下穿過村莊和梯田，路上會經過 Chhomrong。' },
    { t:'往聖殿入口爬升', sleep:'Deurali', alt:3200, km:14, hrs:'6–7', note:'竹林和森林慢慢變少，河谷越來越窄。' },
    { t:'抵達安娜普納基地營', sleep:'ABC', alt:4130, km:10, hrs:'5–6', peak:true, note:'先到魚尾峰基地營（3,700 m），再走進被雪山圍繞的安娜普納基地營。' },
    { t:'基地營日出，一路下山', sleep:'Bamboo', alt:2310, km:16, hrs:'7–8', note:'看完金色的群峰，往下走回竹林，這是距離最長的一天。' },
    { t:'泡溫泉，回到博卡拉', sleep:'博卡拉', alt:820, km:12, hrs:'7–8', note:'走到 Jhinu Danda 可以泡野溪溫泉，再坐吉普車回博卡拉，晚上是歡送晚餐。' },
    { t:'博卡拉的早晨', sleep:'加德滿都', alt:1400, note:'早上自由活動，可以在費瓦湖划船或自費玩飛行傘，下午飛回加德滿都。' },
    { t:'回家', note:'送機。' }
  ];

  const PROFILE = [
    [0,1400],[1,2070],[2,2860],[2.55,3210],[3,2230],[4,2200],[5,3200],[5.55,3700],[6,4130],[7,2310],[7.5,1780],[8,820],[9,1400]
  ];

  function renderDays() {
    const ol = document.getElementById('days');
    ol.innerHTML = DAYS.map((d, i) => {
      const meta = [];
      if (d.sleep) meta.push(`<span>住 ${d.sleep} ${d.alt.toLocaleString()} m</span>`);
      if (d.km) meta.push(`<span>${d.km} km</span>`);
      if (d.hrs) meta.push(`<span>步行 ${d.hrs} 小時</span>`);
      return `<li class="day${d.peak ? ' peak' : ''}" id="day-${i + 1}">
        <div class="day-n">DAY<b>${i + 1}</b></div>
        <h3>${d.t}</h3>
        ${meta.length ? `<p class="meta">${meta.join('')}</p>` : ''}
        <p class="note">${d.note}</p>
      </li>`;
    }).join('');
  }

  function renderProfile() {
    const svg = document.getElementById('profile');
    const W = svg.parentElement.clientWidth;
    const narrow = W < 560;
    const H = narrow ? 250 : 300;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    const padL = 14, padR = 14, top = 46, base = H - 44;
    const X = v => padL + (v / 9) * (W - padL - padR);
    const Y = a => base - ((a - 500) / 4000) * (base - top);
    const pts = PROFILE.map(([x, a]) => [X(x), Y(a)]);
    const curve = (x) => {
      for (let i = 0; i < pts.length - 1; i++) {
        if (x >= pts[i][0] && x <= pts[i + 1][0]) {
          const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
          return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
        }
      }
      return pts[pts.length - 1][1];
    };
    const r = rng(42);
    let lines = '';
    const y3000 = Y(3000);
    for (let x = pts[0][0]; x <= pts[pts.length - 1][0]; x += narrow ? 3 : 3.6) {
      let y = curve(x) + 2;
      while (y < base) {
        const e = Math.min(y + 3 + r() * 9, base);
        const col = y < y3000 ? '#E0A645' : '#7F92B8';
        lines += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x.toFixed(1)}" y2="${e.toFixed(1)}" stroke="${col}"/>`;
        y = e + 2 + r() * 4;
      }
    }
    const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    let marks = '';
    const nights = [0,1,2,3,4,5,6,7,8,9];
    const names = ['加德滿都','Ulleri','Ghorepani','Chuile','Sinuwa','Deurali','ABC','Bamboo','博卡拉','加德滿都'];
    nights.forEach((n, i) => {
      const x = X(n), y = Y(PROFILE.find(p => p[0] === n)[1]);
      const show = !narrow || n === 6 || n === 8;
      marks += `<a class="pt" href="#day-${i + 1}" aria-label="第 ${i + 1} 天，住 ${names[i]}">` +
        `<circle cx="${x}" cy="${y}" r="5.5"/>` +
        (show ? `<text x="${x}" y="${y - 12}" text-anchor="middle"${n === 6 ? ' style="font-weight:500"' : ''}>${names[i]}</text>` : '') +
        `</a>` +
        `<text class="dlab" x="${x}" y="${base + 20}" text-anchor="middle">D${i + 1}</text>`;
    });
    const px = X(2.55), py = Y(3210);
    marks += `<g><line x1="${px}" y1="${py - 4}" x2="${px}" y2="${py - 18}" stroke="#1F2A48" stroke-width="1"/>` +
      `<text x="${px}" y="${py - 24}" text-anchor="middle">Poon Hill</text></g>`;
    const ax = X(6), ay = Y(4130);
    marks += `<text class="alt" x="${ax}" y="${ay - 28}" text-anchor="middle">4,130 m</text>`;
    const tick = a => `<line x1="${padL}" x2="${W - padR}" y1="${Y(a)}" y2="${Y(a)}" stroke="#1F2A48" stroke-opacity=".12" stroke-dasharray="2 4"/>` +
      `<text class="alt tick" x="${padL}" y="${Y(a) - 5}" text-anchor="start">${a.toLocaleString()} m</text>`;
    svg.innerHTML = svg.querySelector('title').outerHTML +
      (narrow ? '' : tick(1000)) + tick(2000) + tick(3000) +
      `<g stroke-width="1.2" stroke-linecap="round">${lines}</g>` +
      `<path d="${path}" fill="none" stroke="#1F2A48" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<line x1="${padL}" x2="${W - padR}" y1="${base}" y2="${base}" stroke="#1F2A48" stroke-width="1.2"/>` +
      marks;
  }

  /* ---------- boot ---------- */
  renderDays();
  renderProfile();
  document.querySelectorAll('.ridge-card').forEach(setupCard);

  const hero = cards.find(c => c.key === 'hero');
  if (hero) animate(hero, 2200);

  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const c = cards.find(k => k.el === en.target);
        if (c) animate(c, 1400);
        io.unobserve(en.target);
      });
    }, { threshold: .35 });
    cards.filter(c => c.key !== 'hero').forEach(c => io.observe(c.el));
  } else {
    cards.forEach(c => { c.progress = 1; draw(c); });
  }

  let rt;
  let lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      cards.forEach(layout);
      renderProfile();
    }, 150);
  });
})();
