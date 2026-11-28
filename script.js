/* ==========================================================
   ONE DAY ONLY — script
   Modul: Util · Confetti · Toast · Music · Intro · Reveal/Nav ·
          Poster · Announce · Notes · Moments · Random · Surprise · Closing
   ========================================================== */
(() => {
  'use strict';

  const C = window.ODO_CONFIG || {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const NAME = (typeof C.name === 'string' && C.name.trim()) || 'Teman';

  /* ---------- isi nama & judul ---------- */
  $$('[data-name]').forEach((el) => { el.textContent = NAME; });
  document.title = `One Day Only · ${NAME}`;

  /* ==========================================================
     Confetti (canvas ringan, loop hanya jalan saat ada partikel)
     ========================================================== */
  const Confetti = (() => {
    const canvas = $('#confetti');
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    const MAX = 220;
    let parts = [];
    let raf = 0;
    let w = 0;
    let h = 0;

    function resize() {
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    const palette = () => {
      const s = getComputedStyle(document.documentElement);
      return ['--accent', '--butter', '--sky', '--mint', '--ink']
        .map((v) => s.getPropertyValue(v).trim())
        .filter(Boolean);
    };

    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 0.16;
        p.vx *= 0.992;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= 1;
        if (p.y > h + 30 || p.life <= 0) { parts.splice(i, 1); continue; }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life / 30);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
        ctx.restore();
      }
      if (parts.length) {
        raf = requestAnimationFrame(frame);
      } else {
        raf = 0;
        ctx.clearRect(0, 0, w, h);
      }
    }

    function burst(x, y, count = 60) {
      if (!ctx || reduceMotion.matches) return;
      const colors = palette();
      const room = Math.max(0, MAX - parts.length);
      const n = Math.min(count, room);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 3 + Math.random() * 7;
        parts.push({
          x, y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - 4,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 0.35,
          size: 6 + Math.random() * 6,
          color: colors[(Math.random() * colors.length) | 0],
          life: 90 + Math.random() * 60
        });
      }
      if (!raf && parts.length) raf = requestAnimationFrame(frame);
    }

    function burstFrom(el, count) {
      const r = el.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, count);
    }

    return { burst, burstFrom };
  })();

  /* ==========================================================
     Toast
     ========================================================== */
  const Toast = (() => {
    const el = $('#toast');
    let t = 0;
    return {
      show(msg, ms = 2800) {
        if (!el) return;
        el.textContent = msg;
        el.classList.add('is-show');
        clearTimeout(t);
        t = setTimeout(() => el.classList.remove('is-show'), ms);
      }
    };
  })();

  /* ==========================================================
     Music — YouTube IFrame API
     ========================================================== */
  const Music = (() => {
    const btn = $('#music-btn');
    const label = $('#music-label');

    function extractId(input) {
      if (!input || typeof input !== 'string') return '';
      const s = input.trim();
      if (/^[\w-]{11}$/.test(s)) return s;
      try {
        const u = new URL(s);
        if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0];
        const v = u.searchParams.get('v');
        if (v) return v;
        const m = u.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/);
        if (m) return m[2];
      } catch (e) { /* bukan URL */ }
      return '';
    }

    const videoId = extractId(C.youtube || C.youtubeId || '');
    let player = null;
    let ready = false;
    let failed = false;
    let wantPlay = false;
    let started = false;
    let isPlaying = false;
    let guard = 0;

    // Jika browser menahan autoplay, jangan pura-pura sedang memutar.
    function armGuard() {
      clearTimeout(guard);
      guard = setTimeout(() => {
        if (isPlaying || failed) return;
        wantPlay = false;
        setUI(false);
        Toast.show('Browser menahan musik otomatis. Ketuk tombol Musik untuk memutar.', 4200);
      }, 3500);
    }

    function setUI(on) {
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? 'Jeda musik' : 'Putar musik');
      if (label) label.textContent = on ? 'Jeda' : 'Musik';
    }

    function disable(reason) {
      failed = true;
      wantPlay = false;
      setUI(false);
      if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-label', 'Musik tidak tersedia');
        btn.title = reason || 'Musik tidak tersedia';
      }
      if (label) label.textContent = 'Off';
    }

    function loadApi() {
      if (started) return;
      started = true;
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === 'function') prev();
        createPlayer();
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => disable('Tidak bisa memuat pemutar YouTube');
      document.head.appendChild(s);
      // jaring pengaman bila API tidak pernah siap
      setTimeout(() => { if (!ready && !failed) disable('Pemutar YouTube tidak merespons'); }, 12000);
    }

    function createPlayer() {
      if (player || !window.YT || !window.YT.Player) return;
      player = new window.YT.Player('yt-player', {
        width: '1',
        height: '1',
        videoId,
        playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, loop: 1, playlist: videoId, disablekb: 1 },
        events: {
          onReady() {
            ready = true;
            if (wantPlay) { player.playVideo(); armGuard(); }
          },
          onStateChange(e) {
            const S = window.YT.PlayerState;
            if (e.data === S.PLAYING) { isPlaying = true; clearTimeout(guard); setUI(true); }
            else if (e.data === S.PAUSED) { isPlaying = false; setUI(false); }
            else if (e.data === S.ENDED) player.playVideo();
          },
          onError(e) {
            disable('Video tidak bisa diputar');
            const code = e && e.data;
            const msg = (code === 153 || window.location.protocol === 'file:')
              ? 'Buka lewat localhost atau hosting (bukan klik file langsung) agar musik bisa diputar.'
              : (code === 101 || code === 150)
              ? 'Pemilik video mematikan embed. Coba link video lain.'
              : (code === 2 || code === 100)
                ? 'Link video tidak valid atau videonya sudah dihapus.'
                : 'Video tidak bisa diputar. Coba buka lewat hosting, bukan file langsung.';
            Toast.show(msg, 5000);
          }
        }
      });
    }

    function play() {
      if (failed) return;
      wantPlay = true;
      setUI(true);
      if (ready && player) { player.playVideo(); armGuard(); }
      else loadApi();
    }

    function pause() {
      wantPlay = false;
      clearTimeout(guard);
      setUI(false);
      if (ready && player) player.pauseVideo();
    }

    function toggle() {
      if (failed) return;
      if (btn.getAttribute('aria-pressed') === 'true') pause();
      else play();
    }

    if (!videoId) {
      // belum ada link: sembunyikan kontrol agar tidak ada tombol mati
      if (btn) btn.hidden = true;
    } else {
      if (btn) btn.addEventListener('click', toggle);
      // Muat pemutar sejak halaman dibuka, supaya saat "Buka Acara" ditekan
      // perintah play langsung jalan di dalam klik (syarat autoplay browser).
      loadApi();
    }

    return { play, hasMusic: !!videoId };
  })();

  /* ==========================================================
     Intro → main
     ========================================================== */
  const intro = $('#intro');
  const app = $('#app');
  let opened = false;

  function openEvent() {
    if (opened) return;
    opened = true;

    Music.play(); // harus di dalam gesture klik agar diizinkan browser

    app.removeAttribute('inert');
    document.body.classList.remove('is-locked');
    window.scrollTo(0, 0);
    intro.classList.add('is-leaving');
    initReveal();

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      intro.hidden = true;
      const h = $('#poster-title');
      if (h) h.focus({ preventScroll: true });
    };
    intro.addEventListener('transitionend', (e) => { if (e.target === intro) finish(); });
    setTimeout(finish, 1200);

    setTimeout(() => Confetti.burst(window.innerWidth / 2, window.innerHeight * 0.55, 80), 350);
  }
  $('#open-btn').addEventListener('click', openEvent);

  /* ==========================================================
     Reveal on scroll + nav aktif
     ========================================================== */
  function initReveal() {
    const items = $$('.reveal');
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    items.forEach((el) => io.observe(el));

    const links = $$('.nav__links a');
    const map = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((a) => { a.classList.remove('is-active'); a.removeAttribute('aria-current'); });
        const a = map.get(en.target.id);
        if (a) { a.classList.add('is-active'); a.setAttribute('aria-current', 'true'); }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['poster', 'announce', 'inside', 'closing'].forEach((id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

    // konfeti kecil sekali saat penutup terlihat
    const closing = $('#closing');
    if (closing) {
      const once = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
          once.disconnect();
          Confetti.burst(window.innerWidth / 2, window.innerHeight * 0.4, 50);
        }
      }, { threshold: 0.6 });
      once.observe(closing);
    }
  }

  /* ==========================================================
     A. Poster: stiker (easter egg) & balon
     ========================================================== */
  (() => {
    const sticker = $('#sticker');
    let taps = 0;
    let tapTimer = 0;
    sticker.addEventListener('click', () => {
      taps += 1;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { taps = 0; }, 1500);
      if (taps >= 5) {
        taps = 0;
        sticker.classList.remove('is-spin');
        void sticker.offsetWidth; // restart animasi
        sticker.classList.add('is-spin');
        Confetti.burstFrom(sticker, 70);
        Toast.show('Easter egg ketemu! Kamu teliti juga ternyata.');
      }
    });

    // Foto bulat di poster (opsional): config.posterPhoto = "foto/nama-file.jpg"
    const posterPhoto = typeof C.posterPhoto === 'string' ? C.posterPhoto.trim() : '';
    if (posterPhoto) {
      const frame = $('.poster__frame');
      const wrap = document.createElement('div');
      wrap.className = 'poster__photo';
      wrap.hidden = true; // tampil hanya jika fotonya berhasil dimuat
      const img = new Image();
      img.alt = `Foto ${NAME}`;
      img.decoding = 'async';
      img.addEventListener('load', () => { wrap.hidden = false; frame.classList.add('has-photo'); });
      img.addEventListener('error', () => wrap.remove());
      img.src = posterPhoto;
      wrap.appendChild(img);
      frame.prepend(wrap);
    }

    const balloons = $$('.balloon');
    balloons.forEach((b) => {
      let timer = 0;
      b.addEventListener('click', () => {
        if (b.classList.contains('is-popped')) return;
        Confetti.burstFrom(b, 24);
        b.classList.add('is-popped');
        clearTimeout(timer);
        timer = setTimeout(() => b.classList.remove('is-popped'), 5000);
        if (balloons.every((x) => x.classList.contains('is-popped'))) {
          Toast.show('Semua balon pecah. Tenang, nanti ditiup lagi.');
        }
      });
    });
  })();

  /* ==========================================================
     B. Announcement: catatan tersembunyi
     ========================================================== */
  (() => {
    const btn = $('#psst-btn');
    const note = $('#psst-note');
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      note.hidden = open;
      btn.textContent = open ? 'Ada catatan kecil, mau baca?' : 'Tutup catatan';
    });
  })();

  /* ==========================================================
     C1. Birthday Notes — satu surat per halaman.
     Item: teks biasa, atau { from: "Nama", text: "Isi surat" }.
     Surat panjang: tampil ringkas + "Baca selengkapnya" (layar baca penuh).
     ========================================================== */
  (() => {
    const raw = Array.isArray(C.notes) && C.notes.length ? C.notes : ['Selamat ulang tahun!'];
    const letters = raw
      .map((n) => (typeof n === 'string'
        ? { from: '', text: n }
        : { from: String((n && n.from) || '').trim(), text: String((n && n.text) || '') }))
      .filter((n) => n.text.trim())
      .map((n) => ({
        from: n.from,
        paras: n.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
        words: n.text.trim().split(/\s+/).length
      }));
    if (!letters.length) letters.push({ from: '', paras: ['Selamat ulang tahun!'], words: 3 });

    const fmt = (n) => n.toLocaleString('id-ID');
    const mk = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return e;
    };
    const fillParas = (box, paras) => {
      box.textContent = '';
      paras.forEach((t) => box.appendChild(mk('p', '', t)));
    };
    const fromLabel = (L) => (L.from ? `Dari: ${L.from}` : 'Ucapan');

    const openBtn = $('#note-open');
    const body = $('#note-body');
    let idx = 0;
    let built = false;
    let reader = null;

    /* ----- viewer di kartu ----- */
    const count = mk('p', 'note__count');
    count.setAttribute('aria-live', 'polite');
    const paper = mk('article', 'letter');
    paper.tabIndex = -1;
    const from = mk('p', 'letter__from');
    const meta = mk('p', 'letter__meta');
    const preview = mk('div', 'letter__preview');
    const more = mk('button', 'btn btn--ghost letter__more', 'Baca selengkapnya');
    more.type = 'button';
    paper.append(from, meta, preview, more);

    const pager = mk('div', 'pager');
    const prev = mk('button', 'round', '←');
    const next = mk('button', 'round', '→');
    const pos = mk('span', 'pager__pos');
    prev.type = next.type = 'button';
    prev.setAttribute('aria-label', 'Surat sebelumnya');
    next.setAttribute('aria-label', 'Surat berikutnya');
    pager.append(prev, pos, next);
    pager.hidden = letters.length < 2;

    function measure() {
      if (body.hidden) return;
      const over = preview.scrollHeight > preview.clientHeight + 2;
      preview.classList.toggle('is-clamped', over);
      more.hidden = !over;
    }

    function render() {
      const L = letters[idx];
      count.textContent = letters.length > 1 ? `Surat ${idx + 1} dari ${letters.length}` : `Surat untuk ${NAME}`;
      from.textContent = fromLabel(L);
      meta.textContent = L.words > 120 ? `${fmt(L.words)} kata` : '';
      meta.hidden = !meta.textContent;
      fillParas(preview, L.paras);
      pos.textContent = `${idx + 1} / ${letters.length}`;
      paper.classList.remove('is-in');
      void paper.offsetWidth;
      paper.classList.add('is-in');
      requestAnimationFrame(measure);
    }

    function go(step) {
      idx = (idx + step + letters.length) % letters.length;
      render();
      if (reader && reader.dlg.open) fillReader();
    }
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

    /* ----- layar baca penuh ----- */
    function buildReader() {
      const dlg = mk('dialog', 'reader');
      dlg.setAttribute('aria-labelledby', 'reader-title');
      const progress = mk('div', 'reader__progress');
      const head = mk('header', 'reader__head');
      const who = mk('div', 'reader__who');
      const rcount = mk('p', 'reader__count');
      const title = mk('h3', 'reader__title');
      title.id = 'reader-title';
      who.append(rcount, title);
      const close = mk('button', 'reader__close', '✕');
      close.type = 'button';
      close.setAttribute('aria-label', 'Tutup surat');
      head.append(who, close);
      const scroller = mk('div', 'reader__body');
      scroller.tabIndex = 0;
      const text = mk('div', 'reader__text');
      scroller.appendChild(text);
      const foot = mk('footer', 'reader__foot');
      const rprev = mk('button', 'round', '←');
      const rnext = mk('button', 'round', '→');
      const rpos = mk('span', 'pager__pos');
      rprev.type = rnext.type = 'button';
      rprev.setAttribute('aria-label', 'Surat sebelumnya');
      rnext.setAttribute('aria-label', 'Surat berikutnya');
      foot.append(rprev, rpos, rnext);
      foot.hidden = letters.length < 2;
      dlg.append(progress, head, scroller, foot);
      document.body.appendChild(dlg);

      let ticking = false;
      scroller.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          const max = scroller.scrollHeight - scroller.clientHeight;
          progress.style.transform = `scaleX(${max > 0 ? Math.min(1, scroller.scrollTop / max) : 1})`;
          ticking = false;
        });
      }, { passive: true });

      const closeReader = () => {
        if (typeof dlg.close === 'function') dlg.close();
        else { dlg.removeAttribute('open'); onClosed(); }
      };
      const onClosed = () => {
        document.body.classList.remove('reader-open');
        more.focus({ preventScroll: true });
      };
      close.addEventListener('click', closeReader);
      dlg.addEventListener('close', onClosed);
      dlg.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && typeof dlg.close !== 'function') closeReader();
      });
      rprev.addEventListener('click', () => go(-1));
      rnext.addEventListener('click', () => go(1));

      reader = { dlg, rcount, title, text, scroller, progress, rpos };
    }

    function fillReader() {
      const L = letters[idx];
      reader.title.textContent = fromLabel(L);
      reader.rcount.textContent = (letters.length > 1 ? `Surat ${idx + 1} dari ${letters.length}` : 'Surat') + (L.words > 120 ? ` · ${fmt(L.words)} kata` : '');
      fillParas(reader.text, L.paras);
      reader.rpos.textContent = `${idx + 1} / ${letters.length}`;
      reader.scroller.scrollTop = 0;
      reader.progress.style.transform = 'scaleX(0)';
    }

    more.addEventListener('click', () => {
      if (!reader) buildReader();
      fillReader();
      document.body.classList.add('reader-open');
      if (typeof reader.dlg.showModal === 'function') reader.dlg.showModal();
      else reader.dlg.setAttribute('open', '');
    });

    openBtn.addEventListener('click', () => {
      if (!built) {
        built = true;
        body.textContent = '';
        body.append(count, paper, pager);
      }
      openBtn.setAttribute('aria-expanded', 'true');
      openBtn.hidden = true;
      body.hidden = false;
      render();
      paper.focus({ preventScroll: true });
    });
  })();

  /* ==========================================================
     C2. Moments (foto dari config, atau frame bawaan)
     ========================================================== */
  (() => {
    const host = $('#polaroids');
    const fallback = [
      { caption: 'Tawa tanpa alasan', glyph: '☺', c: 'var(--butter)' },
      { caption: 'Makan dulu, rencana belakangan', glyph: '✦', c: 'var(--mint)' },
      { caption: 'Foto blur terbaik', glyph: '◐', c: 'var(--accent)' },
      { caption: 'Plot twist hari Selasa', glyph: '↯', c: 'var(--paper-2)' }
    ];
    const photos = Array.isArray(C.photos) && C.photos.length ? C.photos.slice(0, 6) : fallback;
    const rot = ['-3deg', '2.5deg', '2deg', '-2.5deg', '1.5deg', '-1.5deg'];
    const frag = document.createDocumentFragment();

    function art(p, container) {
      container.textContent = '';
      container.style.setProperty('--c1', p.c || 'var(--butter)');
      container.textContent = p.glyph || '✦';
    }

    photos.forEach((p, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'polaroid';
      b.style.setProperty('--r', rot[idx % rot.length]);
      b.setAttribute('aria-pressed', 'false');

      const a = document.createElement('span');
      a.className = 'polaroid__art';
      if (p.src) {
        const img = document.createElement('img');
        img.src = p.src;
        img.alt = p.caption || `Momen ${idx + 1}`;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.addEventListener('error', () => art(fallback[idx % fallback.length], a));
        a.appendChild(img);
      } else {
        art(p, a);
        a.setAttribute('aria-hidden', 'true');
      }

      const cap = document.createElement('span');
      cap.className = 'polaroid__cap';
      cap.textContent = p.caption || '';

      b.append(a, cap);
      frag.appendChild(b);
    });
    host.appendChild(frag);

    host.addEventListener('click', (e) => {
      const b = e.target.closest('.polaroid');
      if (!b) return;
      const was = b.classList.contains('is-active');
      $$('.polaroid', host).forEach((x) => { x.classList.remove('is-active'); x.setAttribute('aria-pressed', 'false'); });
      if (!was) { b.classList.add('is-active'); b.setAttribute('aria-pressed', 'true'); }
    });
  })();

  /* ==========================================================
     C3. Random Things (shuffle-bag: tidak mengulang sebelum habis)
     ========================================================== */
  (() => {
    const items = Array.isArray(C.pesanrandom) && C.pesanrandom.length ? C.pesanrandom : ['Selamat ulang tahun!'];
    const text = $('#random-text');
    const countEl = $('#random-count');
    const btn = $('#random-btn');
    let bag = [];
    let last = -1;
    let n = 0;

    function refill() {
      bag = items.map((_, i) => i);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag.length > 1 && bag[bag.length - 1] === last) bag.unshift(bag.pop());
    }
    btn.addEventListener('click', () => {
      if (!bag.length) refill();
      last = bag.pop();
      n += 1;
      text.textContent = items[last];
      countEl.textContent = `#${n}`;
      text.classList.remove('is-new');
      void text.offsetWidth;
      text.classList.add('is-new');
      btn.textContent = 'Acak lagi';
    });
  })();

  /* ==========================================================
     C4. Surprise (ketuk 3 kali)
     ========================================================== */
  (() => {
    const gift = $('#gift-btn');
    const dots = $$('#gift-dots i');
    const msg = $('#gift-msg');
    const label = $('#gift-label');
    const hint = $('#gift-hint');
    const NEED = dots.length;
    let taps = 0;

    gift.addEventListener('click', () => {
      if (taps >= NEED) return;
      taps += 1;
      dots.forEach((d, i) => d.classList.toggle('is-on', i < taps));
      gift.classList.remove('is-shake');
      void gift.offsetWidth;
      gift.classList.add('is-shake');

      if (taps < NEED) {
        label.textContent = `Lagi ${NEED - taps}x`;
      } else {
        gift.classList.add('is-open');
        gift.setAttribute('aria-disabled', 'true');
        label.textContent = 'Terbuka!';
        hint.hidden = true;
        msg.hidden = false;
        Confetti.burstFrom(gift, 90);
      }
    });
  })();

  /* ==========================================================
     E. Closing
     ========================================================== */
  (() => {
    const tear = $('#tear-btn');
    const stub = $('#stub');
    const note = $('#stub-note');
    tear.addEventListener('click', () => {
      const torn = stub.classList.toggle('is-torn');
      tear.setAttribute('aria-pressed', String(torn));
      note.hidden = !torn;
      if (torn) Confetti.burstFrom(stub, 40);
    });
    $('#replay-btn').addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    });
  })();
})();