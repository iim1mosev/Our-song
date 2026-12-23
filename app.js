(function () {
  'use strict';

  // midnight at the end of 31 December 2026, Cairo (UTC+2)
  var TARGET = Date.UTC(2026, 11, 31, 22, 0, 0);

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  // the demo always starts from the countdown, even when the browser restores the page
  window.addEventListener('pageshow', function (e) { if (e.persisted && DEMO) location.reload(); });
  var PREVIEW = document.documentElement.getAttribute('data-mode') === 'preview';
  // preview of the zero moment: same page, same code path, only the clock is wound forward
  var MIDNIGHT = PREVIEW && /[?&]t=midnight(&|=|$)/.test(location.search);
  var DEMO = document.documentElement.getAttribute('data-mode') === 'demo';
  var lock = document.getElementById('lock');
  var site = document.getElementById('site');
  var fx = document.getElementById('fx');
  var clock = {
    d: document.getElementById('cd-d'),
    h: document.getElementById('cd-h'),
    m: document.getElementById('cd-m'),
    s: document.getElementById('cd-s')
  };

  /* ---------- snow: one layer over the whole page, on every screen ---------- */
  (function () {
    var cv = document.getElementById('snowfall');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var flakes = [], W = 0, H = 0, dpr = 1, raf = null, last = 0;

    function make(anywhere) {
      var r = 0.9 + Math.random() * 1.65;
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : -8,
        r: r,
        v: 26 + Math.random() * 58 * (1 - (r - 0.9) / 3.4 * 0.45),
        a: 0.14 + Math.random() * 0.3,
        p: Math.random() * 6.2832,
        w: 0.4 + Math.random() * 0.9
      };
    }
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var want = Math.max(60, Math.round(W * H / 2900));
      if (flakes.length !== want) {
        flakes = [];
        for (var i = 0; i < want; i++) flakes.push(make(true));
      }
    }
    function draw(dt) {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        if (dt) {
          f.y += f.v * dt;
          f.p += f.w * dt;
          f.x += (Math.sin(f.p) * 9 + 5) * dt;
          if (f.y - f.r > H + 8) { f.y = -8; f.x = Math.random() * W; }
          if (f.x > W + 10) f.x = -10;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.2832);
        ctx.fillStyle = 'rgba(255,244,230,' + f.a.toFixed(2) + ')';
        ctx.fill();
      }
    }
    function loop(t) {
      var dt = last ? Math.min((t - last) / 1000, 0.05) : 0.016;
      last = t;
      draw(dt);
      raf = requestAnimationFrame(loop);
    }
    function start() { if (!raf && !reduce) { last = 0; raf = requestAnimationFrame(loop); } }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = null; } }
    size();
    if (reduce) draw(0); else start();
    window.addEventListener('resize', function () { size(); if (reduce) draw(0); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
  })();

  /* ---------- time: trust the host's clock, fall back to the device ---------- */
  function hostTime() {
    return fetch('t.txt?x=' + Date.now(), { method: 'HEAD', cache: 'no-store' })
      .then(function (r) { var d = r.headers.get('date'); return d ? Date.parse(d) : null; })
      .catch(function () { return null; });
  }

  /* ---------- content ---------- */
  var K = ['R0lWRQ==', 'U0lURQ==', 'TllfMjdY'];
  var SALT = 'c2FsdHluaWdodA==';

  function b64bytes(b) {
    var s = atob(b), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }

  function deriveKey() {
    var pass = K.map(function (x) { return atob(x); }).join('');
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: b64bytes(SALT), iterations: 210000, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
        );
      });
  }

  function loadContent() {
    return fetch('assets/payload.bin', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('payload ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (buf) {
        var all = new Uint8Array(buf);
        var iv = all.slice(0, 12);
        var ct = all.slice(12);
        return deriveKey().then(function (key) {
          return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
        });
      })
      .then(function (plain) {
        var d = JSON.parse(new TextDecoder().decode(plain));
        // الصور من فولدر assets: sona1.jpg لحد sona12.jpg
        var files = [];
        for (var i = 1; i <= 12; i++) files.push('assets/sona' + i + '.jpg');
        d.photos = files;
        d.song = d.song || 'assets/song.m4a';
        // الكلام والشهور من ملف content.js
        if (window.MY) {
          if (window.MY.message) d.message = window.MY.message;
          if (window.MY.secret) d.secret = window.MY.secret;
          if (window.MY.months && window.MY.months.length) d.months = window.MY.months;
        }
        return d;
      });
  }

  // لو الملف المشفر مش قادر يتحمل (زي لما تفتح الصفحة بالدبل كليك)،
  // المحتوى بييجي من content.js والصور من assets/sona1..12.jpg
  function fallbackContent() {
    var files = [];
    for (var i = 1; i <= 12; i++) files.push('assets/sona' + i + '.jpg');
    var d = { photos: files, song: 'assets/song.m4a' };
    if (window.MY) {
      if (window.MY.message) d.message = window.MY.message;
      if (window.MY.secret) d.secret = window.MY.secret;
      if (window.MY.months && window.MY.months.length) d.months = window.MY.months;
    }
    return d;
  }

  /* ---------- render ---------- */
  var CAM = '<svg class="cam" viewBox="0 0 24 24" fill="none" stroke="#5a0a16" stroke-width="1.2" aria-hidden="true"><rect x="2.5" y="6.5" width="19" height="13" rx="2.5"/><circle cx="12" cy="13" r="4"/><path d="M8.5 6.5 9.8 4h4.4l1.3 2.5"/></svg>';

  /* ---------- song player ---------- */
  var audioEl = null;
  function setupPlayer(data) {
    var play = document.getElementById('play');
    if (!play) return;
    var icon = document.getElementById('playicon');
    var seek = document.getElementById('seek');
    var fill = document.getElementById('seekfill');
    var knob = document.getElementById('seekknob');
    var title = document.getElementById('songtitle');
    var hint = document.getElementById('songhint');
    var tcur = document.getElementById('tcur');
    var tdur = document.getElementById('tdur');
    function fmt(t) {
      if (!isFinite(t) || t < 0) t = 0;
      var m = Math.floor(t / 60), sec = Math.floor(t % 60);
      return m + ':' + (sec < 10 ? '0' + sec : sec);
    }
    if (data.songTitle && title) title.textContent = data.songTitle;
    if (data.song) {
      audioEl = new Audio();
      audioEl.preload = 'metadata';
      audioEl.src = data.song;
      audioEl.addEventListener('loadedmetadata', function () {
        if (tdur) tdur.textContent = fmt(audioEl.duration);
        paint();
      });
    }
    var seeking = false;
    function paint() {
      if (!audioEl || !audioEl.duration) return;
      var p = Math.max(0, Math.min(1, audioEl.currentTime / audioEl.duration));
      fill.style.width = (p * 100) + '%';
      knob.style.left = (p * 100) + '%';
      if (!seeking) seek.value = Math.round(p * 1000);
      if (tcur) tcur.textContent = fmt(audioEl.currentTime);
      if (tdur) tdur.textContent = fmt(audioEl.duration);
    }
    function tick() { if (audioEl && !audioEl.paused) { paint(); requestAnimationFrame(tick); } }
    function setIcon(playing) {
      icon.setAttribute('d', playing ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5l12 7-12 7z');
    }
    play.addEventListener('click', function () {
      if (!audioEl) return;
      if (audioEl.paused) {
        var pr = audioEl.play();
        setIcon(true);
        if (pr && pr.then) pr.then(tick).catch(function () { setIcon(false); });
        else tick();
      } else {
        audioEl.pause(); setIcon(false);
      }
    });
    document.getElementById('rew').addEventListener('click', function () {
      if (!audioEl) return;
      audioEl.currentTime = Math.max(0, audioEl.currentTime - 10); paint();
    });
    document.getElementById('fwd').addEventListener('click', function () {
      if (!audioEl) return;
      audioEl.currentTime = Math.min(audioEl.duration || 0, audioEl.currentTime + 10); paint();
    });
    seek.addEventListener('input', function () {
      seeking = true;
      var p = seek.value / 1000;
      fill.style.width = (p * 100) + '%';
      knob.style.left = (p * 100) + '%';
      if (audioEl && audioEl.duration) audioEl.currentTime = p * audioEl.duration;
    });
    seek.addEventListener('change', function () { seeking = false; });
    var mutebtn = document.getElementById('mutebtn');
    if (mutebtn) mutebtn.addEventListener('click', function () {
      if (!audioEl) return;
      audioEl.muted = !audioEl.muted;
      mutebtn.style.opacity = audioEl.muted ? '.4' : '.85';
    });
    if (audioEl) {
      audioEl.addEventListener('timeupdate', function () { if (!seeking) paint(); });
      audioEl.addEventListener('ended', function () { setIcon(false); paint(); });
    }
    var vol = document.getElementById('vol');
    if (vol) {
      if (audioEl) audioEl.volume = vol.value / 100;
      vol.addEventListener('input', function () { if (audioEl) audioEl.volume = vol.value / 100; });
    }
  }

  var playerReady = false;
  function render(data) {
    var msg = document.getElementById('msg');
    msg.textContent = data.message || '';
    // نشيل علامة > والنقطة الزيادة من آخر الرسالة السرية
    document.getElementById('secret').textContent = (data.secret || '').replace(/\s*>\s*/g, '\n').replace(/\s+\.$/, '');
    document.getElementById('secret').style.whiteSpace = 'pre-line';


    var months = data.months || ['January', 'March', 'July', 'December'];
    var items = months.map(function (label, i) {
      return { label: label, photo: (data.photos && data.photos[i]) || null };
    });
    buildCarousel(items);

    if (!playerReady && data && data.song) { playerReady = true; setupPlayer(data); }
  }


  /* ---------- photos: one at a time, sliding sideways, looping ---------- */
  var carouselStarted = false;
  function buildCarousel(items) {
    var box = document.getElementById('carousel');
    var track = document.getElementById('track');
    if (!box || !track || !items.length) return;
    track.innerHTML = '';
    var N = items.length, REPEAT = 3, k, i;
    function slide(it) {
      var s = document.createElement('div');
      s.className = 'slide';
      var f = document.createElement('div');
      f.className = 'frame';
      var sh = document.createElement('div');
      sh.className = 'shot';
      if (it.photo) {
        var img = document.createElement('img');
        img.src = it.photo;
        img.alt = it.label;
        sh.appendChild(img);
      } else {
        var ph = document.createElement('div');
        ph.className = 'ph';
        sh.appendChild(ph);
        sh.insertAdjacentHTML('beforeend', CAM);
      }
      f.appendChild(sh);
      var tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = it.label;
      f.appendChild(tag);
      s.appendChild(f);
      return s;
    }
    for (k = 0; k < REPEAT; k++) for (i = 0; i < N; i++) track.appendChild(slide(items[i]));

    if (carouselStarted) { track.style.transform = 'translate3d(' + (-N * box.clientWidth) + 'px,0,0)'; return; }
    carouselStarted = true;

    var idx = N, timer = null, dragging = false, startX = 0, delta = 0, width = box.clientWidth;

    /* the closing line belongs to the last photo: it shows under December and nowhere else */
    var closingEl = document.getElementById('closing');
    var closingTimer = null;
    function atDecember() { return ((idx % N) + N) % N === N - 1; }
    var photosSec = document.getElementById('photos');
    /* her three closing lines type themselves out, one after the other */
    var closeLines = [], typeTimer = null;
    (function () {
      if (!closingEl) return;
      var ps = closingEl.querySelectorAll('p');
      for (var j = 0; j < ps.length; j++) {
        closeLines.push({ el: ps[j], full: ps[j].textContent, speed: [58, 78, 42][j] || 55 });
        ps[j].textContent = '';
      }
    })();
    function resetClosing() {
      clearTimeout(typeTimer);
      for (var j = 0; j < closeLines.length; j++) {
        closeLines[j].el.classList.remove('typing');
        closeLines[j].el.textContent = '';
      }
    }
    function typeLine(i) {
      if (i >= closeLines.length) return;
      var L = closeLines[i], full = L.full, n = 0;
      L.el.classList.add('typing');
      (function tick() {
        n++;
        L.el.textContent = full.slice(0, n);
        if (n < full.length) {
          var ch = full.charAt(n - 1);
          var d = L.speed * (ch === ' ' ? 1.7 : 1) * (/[a-z]/i.test(ch) ? 1 : 1.4);
          typeTimer = setTimeout(tick, d);
        } else {
          L.el.classList.remove('typing');
          typeTimer = setTimeout(function () { typeLine(i + 1); }, 340);
        }
      })();
    }
    function showClosing() {
      closingEl.classList.add('on');
      if (photosSec) photosSec.classList.add('closing-on');
      resetClosing();
      typeTimer = setTimeout(function () { typeLine(0); }, 320);
    }
    function hideClosing() {
      closingEl.classList.remove('on');
      if (photosSec) photosSec.classList.remove('closing-on');
      resetClosing();
    }
    function mark() {
      if (!closingEl) return;
      clearTimeout(closingTimer);
      if (atDecember()) {
        /* the framed photo is seen first, then it steps back and the words stand alone */
        closingTimer = setTimeout(function () { if (atDecember()) showClosing(); }, 2400);
      } else {
        hideClosing();
      }
    }

    function place(anim) {
      track.style.transition = anim ? '' : 'none';
      track.style.transform = 'translate3d(' + (-idx * width) + 'px,0,0)';
      if (!anim) { void track.offsetWidth; track.style.transition = ''; }
      mark();
    }
    function normalise() {
      if (idx >= 2 * N) { idx -= N; place(false); }
      else if (idx < N) { idx += N; place(false); }
    }
    function step(dir) {
      idx += dir;
      place(true);
      setTimeout(normalise, 680);
      if (dir > 0 && atDecember()) stop();   /* the sequence ends on December */
    }
    var IDLE = 1500;
    function play() { stop(); if (atDecember()) return; timer = setInterval(function () { step(1); }, IDLE); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    place(false);

    /* it moves on by itself once the photos are on screen */
    var inView = false;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        inView = !!entries[0].isIntersecting;
        if (inView && !dragging) play(); else stop();
      }, { threshold: 0.4 }).observe(box);
    } else { inView = true; play(); }

    box.addEventListener('pointerdown', function (e) {
      dragging = true; startX = e.clientX; delta = 0; stop();
      width = box.clientWidth;
      track.style.transition = 'none';
      try { box.setPointerCapture(e.pointerId); } catch (err) {}
    });
    box.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      delta = e.clientX - startX;
      track.style.transform = 'translate3d(' + (-idx * width + delta) + 'px,0,0)';
    });
    function release() {
      if (!dragging) return;
      dragging = false;
      track.style.transition = '';
      if (Math.abs(delta) > width * 0.16) step(delta < 0 ? 1 : -1);
      else place(true);
      delta = 0;
      if (inView) play();   /* the countdown to the next photo starts again from where she landed */
    }
    box.addEventListener('pointerup', release);
    box.addEventListener('pointercancel', release);
    box.addEventListener('pointerleave', release);
    window.addEventListener('resize', function () { width = box.clientWidth; place(false); });
  }

  /* ---------- celebration ---------- */
  function celebrate(done) {
    var ctx = fx.getContext('2d');
    var W, H, parts = [], bursts = [], ribbons = [], t0 = performance.now(), DUR = 5400;
    var ny = document.getElementById('ny'), nyOn = false, nyOut = false;
    function size() {
      W = fx.width = Math.floor(window.innerWidth * Math.min(devicePixelRatio || 1, 2));
      H = fx.height = Math.floor(window.innerHeight * Math.min(devicePixelRatio || 1, 2));
    }
    size();
    var colors = ['#f7e7c8', '#c9a24b', '#e6c3b4', '#fbf6ec', '#d4555f', '#ffd9a0', '#b3122b'];
    var i;
    for (i = 0; i < 190; i++) {
      parts.push({
        x: Math.random() * W, y: -Math.random() * H * 0.9,
        vx: (Math.random() - 0.5) * 1.9, vy: 2.0 + Math.random() * 4.2,
        r: 3 + Math.random() * 6, c: colors[(Math.random() * colors.length) | 0],
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.26
      });
    }
    for (i = 0; i < 22; i++) {
      ribbons.push({
        x: Math.random() * W, y: -Math.random() * H,
        vx: (Math.random() - 0.5) * 1.1, vy: 1.7 + Math.random() * 2.6,
        len: 26 + Math.random() * 40, w: 3 + Math.random() * 3,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.16,
        c: colors[(Math.random() * colors.length) | 0]
      });
    }
    function burst(x, y) {
      var n = 64, arr = [];
      for (var k = 0; k < n; k++) {
        var ang = (k / n) * Math.PI * 2, sp = 2.4 + Math.random() * 5.6;
        arr.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, c: colors[(Math.random() * colors.length) | 0] });
      }
      bursts.push(arr);
    }
    var next = 0, finished = false, safety = null;
    function finish() {
      if (finished) return;
      finished = true;
      if (safety) clearTimeout(safety);
      if (ny) { ny.className = ''; }
      ctx.clearRect(0, 0, W, H);
      fx.classList.remove('on');
      if (done) done();
    }
    safety = setTimeout(finish, DUR + 900);
    function frame(t) {
      var el = t - t0;
      ctx.clearRect(0, 0, W, H);

      // opening flash: a warm wash over the velvet for the first half second
      if (el < 520) {
        var f = 1 - el / 520;
        var g = ctx.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, Math.max(W, H) * 0.75);
        g.addColorStop(0, 'rgba(255,246,228,' + (0.42 * f).toFixed(3) + ')');
        g.addColorStop(0.45, 'rgba(201,162,75,' + (0.18 * f).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }

      if (el > next && el < DUR - 1400) { burst(Math.random() * W, H * (0.12 + Math.random() * 0.45)); next = el + 360; }

      // the words write themselves while the bursts are going
      if (ny && !nyOn && el > 800) {
        nyOn = true;
        ny.classList.add('on');
        requestAnimationFrame(function () { ny.classList.add('writing'); });
      }
      if (ny && nyOn && !nyOut && el > 4700) { nyOut = true; ny.classList.add('out'); }

      ribbons.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.012; p.rot += p.vr;
        if (p.y > H + 60) { p.y = -60; p.x = Math.random() * W; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.globalAlpha = 0.9;
        ctx.fillRect(-p.w / 2, -p.len / 2, p.w, p.len);
        ctx.restore();
      });
      parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.rot += p.vr;
        if (p.y > H + 30) { p.y = -30; p.x = Math.random() * W; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.globalAlpha = 0.95;
        ctx.fillRect(-p.r / 2, -p.r, p.r, p.r * 2);
        ctx.restore();
      });
      bursts.forEach(function (arr) {
        arr.forEach(function (p) {
          p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.vx *= 0.985; p.vy *= 0.985; p.life -= 0.011;
          if (p.life > 0) {
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.c;
            ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, 6.2832); ctx.fill();
          }
        });
      });
      ctx.globalAlpha = 1;
      if (el < DUR) requestAnimationFrame(frame);
      else finish();
    }
    fx.classList.add('on');
    requestAnimationFrame(frame);
  }

  /* ---------- envelope-only view ---------- */
  function gateLock(on) {
    var d = document.documentElement, b = document.body;
    if (on) { d.classList.add('atgate'); b.classList.add('atgate'); }
    else { d.classList.remove('atgate'); b.classList.remove('atgate'); }
  }

  /* ---------- unlock ---------- */
  var opened = false;
  function unlock() {
    if (opened) return;
    opened = true;
    document.body.classList.remove('locked');
    lock.classList.add('gone');
    var filled = false;
    function showSite() {
      site.hidden = false;
      gateLock(true);
      window.scrollTo(0, 0);
      setTimeout(function () { lock.style.display = 'none'; }, 60);
    }
    function fill(data, real) {
      if (filled && !real) return;   /* real content always wins over a placeholder */
      if (real) filled = true;
      render(data || {});
    }
    function attempt(n) {
      loadContent().then(function (d) { fill(d, true); }, function () {
        if (n > 0) setTimeout(function () { attempt(n - 1); }, 1200);
        else fill(fallbackContent(), false);
      });
    }
    celebrate(function () {
      showSite();
      attempt(1);
    });
  }

  /* ---------- countdown ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function paint(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    clock.d.textContent = pad(d);
    clock.h.textContent = pad(h);
    clock.m.textContent = pad(m);
    clock.s.textContent = pad(s);
  }

  var skew = 0; // host clock minus device clock
  var timer = null;

  /* someone arriving after midnight still sees the countdown at zero, then it opens
     exactly as it does for someone who was on the page when the clock ran out */
  function lateOpen() {
    if (opened) return;
    document.body.classList.add('locked');
    site.hidden = true;
    paint(0);
    setTimeout(unlock, 1900);
  }

  function start(hostNow) {
    if (hostNow) skew = hostNow - Date.now();
    function tick() {
      var now = Date.now() + skew;
      var left = TARGET - now;
      if (left <= 0) {
        clearInterval(timer);
        paint(0);
        unlock();
        return;
      }
      paint(left);
    }
    tick();
    timer = setInterval(tick, 500);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  }

  if (PREVIEW && !MIDNIGHT) {
    document.body.classList.remove('locked');
    if (lock && lock.parentNode) lock.parentNode.removeChild(lock);
    site.hidden = false;
    gateLock(true);
    loadContent().then(function (d) { render(d); }, function () { render(fallbackContent()); });
  } else if (DEMO) {
    // demo copy: a real countdown of five seconds, then the real unlock
    TARGET = Date.now() + 5000;
    document.body.classList.add('locked');
    site.hidden = true;
    paint(TARGET - Date.now());
    start(null);
  } else if (MIDNIGHT) {
    // real countdown, real unlock, real celebration - TARGET moved to twelve seconds from now
    TARGET = Date.now() + 12000;
    document.body.classList.add('locked');
    site.hidden = true;
    paint(TARGET - Date.now());
    start(null);
  } else {
  document.body.classList.add('locked');
  site.hidden = true;
  paint(TARGET - Date.now());

  hostTime().then(function (hostNow) {
    if (hostNow && hostNow - Date.now() >= 0) {
      if (hostNow >= TARGET) { skew = hostNow - Date.now(); lateOpen(); return; }
      start(hostNow);
    } else {
      if (Date.now() >= TARGET) { lateOpen(); return; }
      start(null);
    }
  });
  }

  /* ---------- tear the last page, hold the heart ---------- */
  (function () {
    var leaf = document.getElementById('leaf'), day = document.getElementById('day');
    var seal = document.getElementById('seal'), t = null;
    leaf.addEventListener('click', function () {
      day.classList.add('open');
      leaf.classList.add('torn');
    });
    function reveal() {
      document.getElementById('secret').classList.add('on');
      document.getElementById('sealhint').hidden = true;
    }
    function hold() { seal.classList.add('holding'); clearTimeout(t); t = setTimeout(reveal, 1200); }
    function let_go() { seal.classList.remove('holding'); clearTimeout(t); }
    seal.addEventListener('pointerdown', hold);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { seal.addEventListener(e, let_go); });
    seal.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    seal.addEventListener('click', function (e) { if (e.detail === 0) reveal(); });
  })();

  /* ---------- interactions ---------- */
  (function () {
    var ew = document.querySelector('.envwrap');
    if (ew) ew.addEventListener('click', function () { document.getElementById('envbtn').click(); });
  })();

  document.getElementById('envbtn').addEventListener('click', function () {
    // clean page change: the envelope screen is replaced by the message screen
    var gate = document.getElementById('gate');
    var site = document.getElementById('site');
    gateLock(false);
    var prev = site.style.scrollBehavior;
    site.style.scrollBehavior = 'auto';
    if (gate) gate.style.display = 'none';
    document.getElementById('card').scrollIntoView({ behavior: 'auto', block: 'start' });
    window.scrollTo(0, 0);
    void site.offsetHeight;
    site.style.scrollBehavior = prev;
  });

  // keep a long recipient name inside the emerging card
  (function () {
    var n = document.querySelector('.envcard-name');
    if (!n) return;
    var fs = parseFloat(getComputedStyle(n).fontSize);
    while (n.scrollWidth > n.clientWidth + 1 && fs > 9) {
      fs -= 0.5;
      n.style.fontSize = fs + 'px';
    }
    if (n.scrollWidth > n.clientWidth + 1) {
      n.style.whiteSpace = 'normal';
      n.style.lineHeight = '1.3';
    }
  })();

})();
