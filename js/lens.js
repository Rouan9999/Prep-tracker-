// The two dark, full screen views of daily photos: the camera, with the last photo laid over it so every day is
// taken from the same spot, and the viewer that swipes through the days.
import { fromFile, fromVideo, shot } from './shots.js';

const KEY = 'prep-camera'; // how it was set up last time, on this phone
const TIMES = [0, 3, 10];
/* A phone's camera chip lies on its side, and sizes are asked for the way it lies, also with the phone upright. Asked
   for an upright picture, an iPhone cuts one out of the middle, which looks zoomed in by almost two. */
const SIZE = { width: { ideal: 1920 }, height: { ideal: 1440 } };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const sign = d => `<svg class="g" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const X = 'M6 6l12 12M18 6L6 18',
  TURN = 'M4 12a8 8 0 0113.700-5.600L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 01-13.700 5.600L4 15.500M4 20v-4.500h4.500',
  ROLL = 'M4 5h16v14H4zM4 16l4.500-4.500 4 4 3-3L20 17M15.500 9.500h.01';

let box = null; // the one that is open
let shut = () => {};
export const closeLens = () => {
  if (!box) return false;
  shut();
  box.remove();
  box = null;
  return true;
};
const open = (html, label, onShut = () => {}) => {
  closeLens();
  box = document.createElement('div');
  box.className = 'lens';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', label);
  box.innerHTML = html;
  shut = onShut;
  document.querySelector('#shell').append(box);
  box.querySelector('button').focus({ preventScroll: true });
  return s => box?.querySelector(s);
};

/* `lines` are photos to line up with: [{name, id}], the best one first. `done` gets the frame once it is kept */
export function openCamera({ title, tip, lines, done }) {
  let set = { front: true, time: 10, line: 0, wide: true };
  try {
    set = { ...set, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    // Nothing kept, or it can't be read: start fresh.
  }
  let stream = null,
    frame = null,
    ticking = 0,
    turn = 0, // so a camera that opens late, after a switch or after closing, is let go again
    sound = null;

  const $ = open(
    `<header><button data-do="shut" aria-label="Close">${sign(X)}</button><b>${esc(title)}</b><button data-do="flip" aria-label="Switch camera">${sign(TURN)}</button></header>
<div class="frame"><div class="glass"><video playsinline muted autoplay></video><img class="over" alt=""><button class="zoom" data-do="zoom" hidden></button></div><canvas hidden></canvas><b class="count" aria-live="assertive"></b></div>
<p class="tell">${esc(tip)}</p>
<div class="lens-set"><button data-do="line"></button><button data-do="time"></button></div>
<footer class="live"><label aria-label="Pick from your photos">${sign(ROLL)}<input type="file" accept="image/*"></label><button class="snap" data-do="snap" aria-label="Take the photo"></button><i></i></footer>
<footer class="kept" hidden><button data-do="retake">Retake</button><button class="yes" data-do="keep">Use this photo</button></footer>`,
    title,
    () => {
      turn++;
      stop();
      halt();
      sound?.close();
      document.removeEventListener('visibilitychange', hidden);
    },
  );
  const tell = t => {
    $('.tell').textContent = t;
  };
  const stop = () => {
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    $('.zoom')?.toggleAttribute('hidden', true);
  };
  const track = () => stream?.getVideoTracks()[0];
  /* as wide as this camera goes, or its normal lens. Phones without a wider one have nothing to pick */
  const widen = async () => {
    const t = track(),
      z = t?.getCapabilities?.().zoom;
    if (!z) return;
    const to = set.wide ? z.min : Math.max(1, z.min);
    if (t.getSettings().zoom !== to) await t.applyConstraints({ ...SIZE, zoom: { ideal: to } }).catch(() => {});
    if (t !== track()) return;
    $('.zoom').hidden = z.min >= 1;
    $('.zoom').textContent = `${to}×`;
    $('.zoom').setAttribute(
      'aria-label',
      set.wide ? 'Wide lens. Tap for the normal one' : 'Normal lens. Tap for the wide one',
    );
  };
  const halt = () => {
    clearTimeout(ticking);
    ticking = 0;
    const c = $('.count');
    if (c) c.textContent = '';
    $('.snap')?.classList.remove('on');
  };
  const options = [...lines, { name: 'Off' }];
  const draw = () => {
    const l = options[set.line % options.length] || options[0];
    $('.over').hidden = !l.id;
    if (l.id) {
      $('.over').dataset.large = l.id;
      const src = shot('large', l.id) || shot('small', l.id);
      if (src) $('.over').src = src;
    }
    $('[data-do=line]').hidden = !lines.length;
    $('[data-do=line]').textContent = `Line up with: ${l.name}`;
    $('[data-do=time]').textContent = set.time ? `Timer: ${set.time} s` : 'Timer: off';
    $('.glass').classList.toggle('mirror', set.front);
    try {
      localStorage.setItem(KEY, JSON.stringify(set));
    } catch {
      // It just won't be remembered.
    }
  };
  const start = async () => {
    const mine = ++turn;
    stop();
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: set.front ? 'user' : 'environment', ...SIZE },
      });
      if (mine !== turn) return s.getTracks().forEach(t => t.stop());
      stream = s;
      const v = $('video');
      v.srcObject = s;
      await v.play().catch(() => {});
      if (mine !== turn) return;
      await widen();
      if (mine !== turn) return;
      $('.snap').disabled = false;
    } catch (e) {
      if (mine !== turn) return;
      $('.snap').disabled = true;
      tell(
        e?.name === 'NotAllowedError'
          ? 'The camera is blocked. Close this and allow it, or pick a photo you already took.'
          : 'The camera won’t open here. Pick a photo you already took.',
      );
    }
  };
  /* Every new start can bring up the phone's question about the camera, so one that still runs is used again */
  const wake = () => {
    const t = track();
    if (t?.readyState !== 'live') return start();
    $('video')
      .play()
      .catch(() => {});
    if (t.muted) setTimeout(() => t === track() && t.muted && !document.hidden && start(), 1500);
  };
  const beep = high => {
    try {
      sound ??= new AudioContext();
      const o = sound.createOscillator(),
        g = sound.createGain(),
        t = sound.currentTime;
      o.frequency.value = high ? 1320 : 880;
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(sound.destination);
      o.start(t);
      o.stop(t + 0.2);
    } catch {
      // No sound is fine: the numbers are on screen.
    }
  };
  const review = c => {
    frame = c;
    const k = $('canvas');
    k.width = c.width;
    k.height = c.height;
    k.getContext('2d').drawImage(c, 0, 0);
    k.hidden = false;
    $('.glass').hidden = true;
    $('.lens-set').hidden = true;
    $('.live').hidden = true;
    $('.kept').hidden = false;
    $('[data-do=flip]').hidden = true;
    tell('');
  };
  const take = () => {
    halt();
    const v = $('video');
    if (!v.videoWidth) return;
    beep(true);
    review(fromVideo(v));
    $('.frame').classList.add('flash');
  };
  const count = n => {
    if (!n) return take();
    $('.count').textContent = n;
    beep(false);
    ticking = setTimeout(count, 1000, n - 1);
  };
  const live = () => {
    frame = null;
    $('canvas').hidden = true;
    $('.glass').hidden = false;
    $('.lens-set').hidden = false;
    $('.live').hidden = false;
    $('.kept').hidden = true;
    $('[data-do=flip]').hidden = false;
    $('.frame').classList.remove('flash');
    tell(tip);
    draw();
    wake();
  };
  /* the phone pauses the camera while the app is in the background, and gives it back after */
  const hidden = () => {
    if (document.hidden) halt();
    else if (!frame) wake();
  };
  document.addEventListener('visibilitychange', hidden);

  box.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-do]');
    if (!b) return;
    const a = b.dataset.do;
    if (a === 'shut') closeLens();
    else if (a === 'flip') {
      set.front = !set.front;
      halt();
      draw();
      start();
    } else if (a === 'line') {
      set.line = (set.line + 1) % options.length;
      draw();
    } else if (a === 'time') {
      set.time = TIMES[(TIMES.indexOf(set.time) + 1) % TIMES.length];
      draw();
    } else if (a === 'zoom') {
      set.wide = !set.wide;
      draw();
      widen();
    } else if (a === 'snap') {
      if (ticking) return halt();
      tell('');
      b.classList.add('on');
      count(set.time);
    } else if (a === 'retake') live();
    else if (a === 'keep') {
      b.disabled = true;
      try {
        await done(frame);
        closeLens();
      } catch {
        b.disabled = false;
        tell('That didn’t save. Try again.');
      }
    }
  });
  $('input').addEventListener('change', async ev => {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    halt();
    try {
      review(await fromFile(file));
    } catch {
      tell('That photo didn’t work. Try another one.');
    }
  });
  live();
}

/* `days` run from the first to the last: [{id, day, name, more}]. Swiping moves through them */
export function openViewer({ days, at, retake, remove }) {
  let sure = false;
  const $ = open(
    `<header><button data-do="shut" aria-label="Close">${sign(X)}</button><b></b><i></i></header>
<div class="reel">${days.map(x => `<figure><img data-large="${esc(x.id)}" alt="${esc(x.name)}"></figure>`).join('')}</div>
<p class="more"></p><input class="scrub" type="range" min="0" max="${days.length - 1}" aria-label="Move through the days" ${days.length > 2 ? '' : 'hidden'}>
<footer class="kept"><button data-do="retake">Retake</button><button data-do="remove">Delete</button></footer>`,
    'Daily photos',
  );
  const reel = $('.reel'),
    figures = [...reel.children];
  let now = -1;
  const land = i => {
    if (i === now || !days[i]) return;
    now = i;
    sure = false;
    $('header b').textContent = days[i].name;
    $('.more').textContent = days[i].more;
    $('.scrub').value = i;
    $('[data-do=remove]').textContent = 'Delete';
    for (const j of [i, i + 1, i - 1, i + 2, i - 2]) {
      const img = figures[j]?.firstChild;
      if (!img || img.dataset.full) continue;
      /* the small copy stands in until the large one is here */
      const large = shot('large', days[j].id),
        src = large || shot('small', days[j].id);
      if (large) img.dataset.full = 1;
      if (src) img.src = src;
    }
  };
  const to = i => (reel.scrollLeft = i * reel.clientWidth);
  reel.addEventListener('scroll', () => land(Math.round(reel.scrollLeft / reel.clientWidth)), { passive: true });
  $('.scrub').addEventListener('input', ev => to(+ev.target.value));
  box.addEventListener('keydown', ev => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (by && ev.target.type !== 'range') to(Math.min(days.length - 1, Math.max(0, now + by)));
  });
  box.addEventListener('click', ev => {
    const a = ev.target.closest('[data-do]')?.dataset.do,
      x = days[now];
    if (a === 'shut') closeLens();
    else if (a === 'retake') retake(x.day);
    else if (a === 'remove') {
      if (sure) {
        closeLens();
        remove(x);
      } else {
        sure = true;
        $('[data-do=remove]').textContent = 'Tap again to delete';
      }
    }
  });
  const first = Math.max(
    0,
    days.findIndex(x => x.day === at),
  );
  to(first);
  land(first);
}
