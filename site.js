/* keycrashers.com: the page's one script. It fetches nothing, stores nothing and sets no cookies.
   Everything here makes the page move: the top bar, things coming into view, videos that play only
   while they are on screen, the stage picker, the keyboard at the foot of the stage, and the confetti. */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const seen = "IntersectionObserver" in window;

  /* ---------- Top bar ---------- */
  const nav = $("#nav");
  const toggle = $(".nav-toggle");
  const setOpen = (open) => { nav.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); };
  const onScroll = () => nav.classList.toggle("solid", window.scrollY > 40);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toggle.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
  $$("#nav-sheet a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { setOpen(false); toggle.focus(); } });

  /* ---------- Coming into view, one after another ---------- */
  const order = new Map();
  $$(".reveal").forEach((el) => {
    const i = order.get(el.parentElement) || 0;
    order.set(el.parentElement, i + 1);
    el.style.setProperty("--rd", Math.min(i, 7) * 0.09 + "s");
  });
  if (seen && !reduce) {
    const io = new IntersectionObserver((list) => list.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -6% 0px", threshold: 0.12 });
    $$(".reveal").forEach((el) => io.observe(el));
  } else {
    $$(".reveal").forEach((el) => el.classList.add("in"));
  }

  /* ---------- Videos: loaded and played only while on screen ---------- */
  const play = (v) => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  const heroVideo = $(".hero-video");
  if (reduce) {
    heroVideo.removeAttribute("autoplay");
    heroVideo.pause();
  }
  if (seen && !reduce) {
    const vio = new IntersectionObserver((list) => list.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting) {
        if (v.dataset.src && !v.getAttribute("src")) v.src = v.dataset.src;
        play(v);
      } else if (!v.paused) {
        v.pause();
      }
    }), { rootMargin: "120px 0px", threshold: 0.15 });
    // (the stage switcher's videos are left to the switcher below: only the one showing plays)
    $$("video[data-src]").forEach((v) => { if (!v.closest("[data-venues]")) vio.observe(v); });
    vio.observe(heroVideo);
  }

  /* ---------- The stage fades back as the page scrolls ---------- */
  const heroIn = $(".hero-in");
  if (!reduce) {
    let ticking = false;
    addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY, h = window.innerHeight;
        if (y < h * 1.2) {
          heroIn.style.transform = `translate3d(0, ${y * 0.28}px, 0)`;
          heroIn.style.opacity = String(Math.max(0, 1 - y / (h * 0.75)));
        }
        ticking = false;
      });
    }, { passive: true });
  }

  /* ---------- Pick a stage: one song, the same moment, three stages ---------- */
  const venue = $("[data-venues]");
  if (venue) {
    const vids = $$("video", venue);
    const tabs = $$("[role=tab]", venue);
    let cur = 0, auto = !reduce, timer = 0, visible = false;
    // Only the video showing plays; the others wait, loaded, so a switch is instant. (Three stacked
    // videos playing at once is more than some browsers keep going.)
    const load = (v) => { if (v.dataset.src && !v.getAttribute("src")) { v.preload = "auto"; v.src = v.dataset.src; } };
    const run = () => vids.forEach((v, i) => {
      if (i === cur && visible && !reduce) { load(v); play(v); } else if (!v.paused) v.pause();
    });
    const show = (n, byHand) => {
      if (n !== cur) {
        const from = vids[cur], to = vids[n], t = from.currentTime;
        if (visible && !reduce) load(to);
        if (t > 0) {
          if (to.readyState > 0) { try { to.currentTime = t; } catch (_) { /* not seekable yet */ } }
          else to.addEventListener("loadedmetadata", () => { try { to.currentTime = t; } catch (_) { /* fine */ } }, { once: true });
        }
      }
      vids.forEach((v, i) => v.classList.toggle("on", i === n));
      tabs.forEach((t, i) => { t.setAttribute("aria-selected", String(i === n)); t.tabIndex = i === n ? 0 : -1; });
      cur = n;
      run();
      if (byHand) { auto = false; venue.classList.remove("auto"); clearInterval(timer); }
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => show(i, true));
      t.addEventListener("keydown", (e) => {
        const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const n = (cur + step + tabs.length) % tabs.length;
        show(n, true);
        tabs[n].focus();
      });
    });
    show(0, false);
    if (seen) {
      new IntersectionObserver((list) => list.forEach((e) => {
        visible = e.isIntersecting;
        if (visible) vids.forEach(load);
        clearInterval(timer);
        venue.classList.toggle("auto", visible && auto);
        run();
        if (visible && auto) timer = setInterval(() => { if (auto) show((cur + 1) % vids.length, false); }, 4300);
      }), { threshold: 0.35 }).observe(venue);
    }
  }

  /* ---------- Tiles: a soft light follows the pointer ---------- */
  $$(".tile").forEach((t) => t.addEventListener("pointermove", (e) => {
    const r = t.getBoundingClientRect();
    t.style.setProperty("--mx", e.clientX - r.left + "px");
    t.style.setProperty("--my", e.clientY - r.top + "px");
  }));

  /* ---------- The keyboard at the foot of the stage ---------- */
  const piano = $("[data-piano]");
  if (piano) {
    const keysEl = $(".keys", piano), lanes = $(".lanes", piano);
    // the game's note colors
    const COLOR = { C: "#ff4d5e", D: "#ff9a2e", E: "#ffd23f", F: "#3fd67a", G: "#2fd3e6", A: "#4d7dff", B: "#a35bff" };
    const WHITE = ["C", "D", "E", "F", "G", "A", "B"];
    const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const SHARP = { C: "C#", D: "D#", F: "F#", G: "G#", A: "A#" };
    const byMidi = new Map();
    let whites = 0, firstMidi = 60;

    const build = () => {
      const w = window.innerWidth;
      const n = w >= 1300 ? 22 : w >= 900 ? 17 : w >= 600 ? 12 : 10;
      if (n === whites) return;
      whites = n;
      keysEl.textContent = "";
      byMidi.clear();
      const octaves = n > 12 ? 3 : 4;   // start a C low enough that middle C sits near the middle
      firstMidi = n > 12 ? 48 : 60;
      for (let i = 0; i < n; i++) {
        const name = WHITE[i % 7], oct = Math.floor(i / 7);
        const midi = firstMidi + oct * 12 + STEP[name];
        const k = document.createElement("button");
        k.type = "button"; k.className = "key"; k.tabIndex = -1;
        k.style.setProperty("--c", COLOR[name]);
        k.dataset.midi = midi;
        k.setAttribute("aria-label", name + (octaves + oct));
        k.innerHTML = '<span class="kl">' + name + "</span>";
        keysEl.appendChild(k);
        byMidi.set(midi, k);
        if (SHARP[name] && i < n - 1) {
          const b = document.createElement("button");
          b.type = "button"; b.className = "key black"; b.tabIndex = -1;
          b.style.setProperty("--c", COLOR[name]);
          b.dataset.midi = midi + 1;
          b.setAttribute("aria-label", SHARP[name] + (octaves + oct));
          b.style.width = (100 / n) * 0.6 + "%";
          b.style.left = `calc(${((i + 1) * 100) / n}% - ${(100 / n) * 0.3}%)`;
          keysEl.appendChild(b);
          byMidi.set(midi + 1, b);
        }
      }
    };
    build();
    let resizeTimer = 0;
    addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(build, 150); });

    const light = (midi, ms = 260) => {
      const k = byMidi.get(midi);
      if (!k) return;
      k.classList.remove("lit");
      void k.offsetWidth;   // restart the splash
      k.classList.add("lit");
      clearTimeout(k._off);
      k._off = setTimeout(() => k.classList.remove("lit"), ms);
    };

    // a small electric-piano voice, made on the spot (no sound file is loaded)
    let ctx = null, out = null;
    const sound = (midi) => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!ctx) {
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        out = ctx.createGain();
        out.gain.value = 0.55;
        out.connect(comp).connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume();
      const t = ctx.currentTime, f = 440 * Math.pow(2, (midi - 69) / 12);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.5, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.16, t + 0.3);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.setValueAtTime(Math.min(9000, f * 9), t);
      tone.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2.2), t + 1.4);
      tone.connect(env).connect(out);
      [[1, "triangle", 0.9], [2, "sine", 0.32], [3, "sine", 0.1], [1.003, "sine", 0.45]].forEach(([m, type, a]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = f * m; g.gain.value = a;
        o.connect(g).connect(tone);
        o.start(t); o.stop(t + 2.3);
      });
    };
    const press = (midi) => { sound(midi); light(midi, 220); piano.classList.add("played"); };

    keysEl.addEventListener("pointerdown", (e) => {
      const k = e.target.closest(".key");
      if (!k) return;
      e.preventDefault();
      press(Number(k.dataset.midi));
    });

    // computer keys, as in the game: A S D F G H J ... play C D E F G A B ..., W E T Y U the black keys
    const MAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ";": 16 };
    let heroOn = true;
    if (seen) new IntersectionObserver((l) => l.forEach((e) => { heroOn = e.isIntersecting; })).observe(piano);
    addEventListener("keydown", (e) => {
      if (!heroOn || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
      const off = MAP[e.key.toLowerCase()];
      if (off === undefined) return;
      press(60 + off);
    });

    // notes falling onto the keys: Ode to Joy, quietly, until someone plays
    if (!reduce && "animate" in Element.prototype) {
      const SONG = [["E", 1], ["E", 1], ["F", 1], ["G", 1], ["G", 1], ["F", 1], ["E", 1], ["D", 1], ["C", 1], ["C", 1], ["D", 1], ["E", 1], ["E", 1.5], ["D", 0.5], ["D", 2],
        ["E", 1], ["E", 1], ["F", 1], ["G", 1], ["G", 1], ["F", 1], ["E", 1], ["D", 1], ["C", 1], ["C", 1], ["D", 1], ["E", 1], ["D", 1.5], ["C", 0.5], ["C", 2], [null, 4]];
      const BEAT = 0.46, FALL = 1.7;
      let i = 0, timer = 0;
      const spawn = () => {
        const [name, beats] = SONG[i];
        i = (i + 1) % SONG.length;
        timer = setTimeout(tick, beats * BEAT * 1000);
        if (!name || !heroOn || document.hidden) return;
        const midi = 60 + STEP[name];
        const k = byMidi.get(midi);
        if (!k) return;
        const H = lanes.clientHeight;
        const speed = H / FALL;
        const len = Math.max(16, beats * BEAT * speed - 8);
        const kr = k.getBoundingClientRect(), lr = lanes.getBoundingClientRect();
        const n = document.createElement("i");
        n.className = "fall";
        n.style.setProperty("--c", COLOR[name]);
        n.style.left = kr.left - lr.left + kr.width * 0.12 + "px";
        n.style.width = kr.width * 0.76 + "px";
        n.style.height = len + "px";
        lanes.appendChild(n);
        const total = (H + len) / speed;
        n.animate([{ transform: `translateY(${-len}px)` }, { transform: `translateY(${H}px)` }], { duration: total * 1000, easing: "linear" })
          .onfinish = () => n.remove();
        setTimeout(() => light(midi, Math.max(200, beats * BEAT * 1000 - 60)), FALL * 1000);
      };
      const tick = () => spawn();
      timer = setTimeout(tick, 1600);
    }
  }

  /* ---------- Confetti over the last call ---------- */
  const confetti = $(".confetti");
  if (confetti && !reduce) {
    const colors = ["#ffd23f", "#ff3d9a", "#6fe6ff", "#8a3dff", "#ff7a1a", "#3fd67a"];
    for (let i = 0; i < 34; i++) {
      const c = document.createElement("i");
      c.style.left = Math.random() * 100 + "%";
      c.style.background = colors[i % colors.length];
      c.style.animationDuration = 7 + Math.random() * 7 + "s";
      c.style.animationDelay = -Math.random() * 14 + "s";
      c.style.setProperty("--dx", (Math.random() * 8 - 4).toFixed(1) + "rem");
      c.style.setProperty("--rot", Math.round(360 + Math.random() * 720) + "deg");
      c.style.scale = (0.6 + Math.random() * 0.7).toFixed(2);
      confetti.appendChild(c);
    }
  }
})();
