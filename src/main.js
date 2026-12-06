import './site.css';

const root = document.documentElement;
root.classList.add('reveal-ready');

const film = document.querySelector('#film');
const video = film.querySelector('video');
const motionButton = document.querySelector('#motion');
const readout = document.querySelector('#stage-readout');
const progressBar = document.querySelector('#scroll-progress');
const navPill = document.querySelector('#nav-pill');
const quatReadout = document.querySelector('#quat-readout');
const trackballPad = document.querySelector('#trackball-pad');
const trackballDot = document.querySelector('#trackball-dot');
const trackballReset = document.querySelector('#trackball-reset');

const presetButtons = [...document.querySelectorAll('.hud-btn')];
const railLinks = [...document.querySelectorAll('.rail-link')];
const sections = [...document.querySelectorAll('main > section')];
const navLinks = [...document.querySelectorAll('.nav-track a')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(pointer: fine)');

let paused = false;
let scene;
let activeSectionId = 'overview';
let lastActiveSectionId = '';
let lastQuatText = '';

const CHAPTER_LABELS = {
  overview: 'SF-01 · Core',
  workflow: 'SF-01 · Exploded',
  engine: 'SF-01 · Engine',
  report: 'STL-1042 · Audit',
};

const WORKFLOW_STAGES = [
  {
    tag: 'Stage 01 · Local CSV Ingest',
    chip: 'Zero upload',
    title: 'Import your records',
    desc: 'Bring your sales ledger and provider payout CSV into a private browser workspace. Schema checks reject malformed dates, duplicate headers, and missing batch payout totals.',
  },
  {
    tag: 'Stage 02 · Exact Arithmetic',
    chip: 'Integer paise',
    title: 'Parse in exact integer paise',
    desc: 'Every INR amount is converted into integer paise before summation so multi-line processing fees and partial refunds reconcile without floating-point rounding drift.',
  },
  {
    tag: 'Stage 03 · Deterministic Link',
    chip: '1:1 unique match',
    title: 'Match unique references 1:1',
    desc: 'Sales and refunds with matching transaction type, reference ID, and exact amount link automatically into the provider payout batch while preserving unlinked lines.',
  },
  {
    tag: 'Stage 04 · Ambiguity Guardrail',
    chip: 'Evidence required',
    title: 'Guard ambiguous ₹150 pairs',
    desc: 'When multiple identical sales omit reference IDs, Settleform refuses to guess silently and queues candidates for merchant confirmation with a written audit reason.',
  },
  {
    tag: 'Stage 05 · Auditable Export',
    chip: 'Idempotent log',
    title: 'Export audited reconciliation',
    desc: 'Document deductions or credits against any discrepancy and export a formula-safe CSV breakdown. Re-importing identical CSVs leaves totals and decisions intact.',
  },
];

const SIM_SCENARIOS = {
  shortfall: {
    expected: '₹830.00',
    reported: '₹800.00',
    status: '₹30 Shortfall',
    note: '4 matched lines + ₹20 fee leave an unexplained ₹30 deduction ready for memo adjustment.',
    ambiguous: false,
  },
  ambiguous: {
    expected: '₹0.00',
    reported: '₹150.00',
    status: 'Needs review',
    note: 'Two identical ₹150.00 sales (SALE-A, SALE-B) lack reference IDs — human confirmation required.',
    ambiguous: true,
  },
  balanced: {
    expected: '₹800.00',
    reported: '₹800.00',
    status: 'Balanced · ₹0',
    note: 'After recording Provider Memo D-1042 (−₹30.00), expected and reported payout match to the paisa.',
    ambiguous: false,
  },
};

const heroCopy = document.querySelector('.hero-copy');
const workflowCol = document.querySelector('.workflow-column');
const workflowRight = document.querySelector('.workflow-right');
const engineCopy = document.querySelector('.engine-copy');
const engineSim = document.querySelector('.engine-sim');
const sampleCol = document.querySelector('.sample-column');

// Cached layout coordinates to prevent forced synchronous reflows inside 60 FPS animation frames
let cachedMaxScroll = 1;
let cachedSections = [];
let cachedNavMetrics = new Map();

function measureLayout() {
  cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  cachedSections = sections.map(sec => ({
    id: sec.id,
    top: sec.offsetTop,
    mid: sec.offsetTop + sec.offsetHeight * 0.5,
  }));
  cachedNavMetrics = new Map();
  navLinks.forEach(link => {
    if (link.offsetWidth) {
      cachedNavMetrics.set(link, { left: link.offsetLeft, width: link.offsetWidth });
    }
  });
  const activeNav = navLinks.find(l => l.hash === '#' + activeSectionId) || navLinks[0];
  moveNavPill(activeNav);
}

function moveNavPill(activeLink) {
  if (!navPill || !activeLink) return;
  const metric = cachedNavMetrics.get(activeLink);
  const width = metric ? metric.width : activeLink.offsetWidth;
  const left = metric ? metric.left : activeLink.offsetLeft;
  if (!width) return;
  navPill.style.width = `${width}px`;
  navPill.style.transform = `translate3d(${left - 4}px, 0, 0)`;
}

function updateParallax(smoothProgress) {
  const clamped = Math.max(0, Math.min(1, smoothProgress));
  if (progressBar) {
    progressBar.style.transform = `scale3d(${clamped}, 1, 1)`;
  }
  if (!reduced.matches && !paused && window.innerWidth > 900) {
    const heroOffset = Math.min(clamped * 140, 44);
    if (heroCopy) heroCopy.style.transform = `translate3d(0, ${-heroOffset}px, 0)`;

    const scrollPos = clamped * cachedMaxScroll;
    const vh = window.innerHeight || 900;
    const dampCard = (el, secMetric, amp) => {
      if (!el || !secMetric) return;
      const offset = (secMetric.mid - scrollPos - vh * 0.5) / vh;
      el.style.transform = `translate3d(0, ${Math.max(-amp, Math.min(amp, offset * amp * 1.15))}px, 0)`;
    };
    dampCard(workflowCol, cachedSections[1], 24);
    dampCard(workflowRight, cachedSections[1], 18);
    dampCard(engineCopy, cachedSections[2], 22);
    dampCard(engineSim, cachedSections[2], 16);
    dampCard(sampleCol, cachedSections[3], 22);
  } else {
    [heroCopy, workflowCol, workflowRight, engineCopy, engineSim, sampleCol].forEach(el => {
      if (el && el.style.transform) el.style.transform = '';
    });
  }
}

function updateMotion() {
  const isStatic = reduced.matches || paused;
  const label = reduced.matches
    ? 'Animation paused by reduced-motion preference'
    : paused
      ? 'Resume animation'
      : 'Pause animation';
  motionButton.disabled = reduced.matches;
  motionButton.setAttribute('aria-label', label);
  motionButton.title = label;
  motionButton.querySelector('use').setAttribute('href', isStatic ? '#play' : '#pause');
  scene?.setPaused(isStatic || Boolean(document.querySelector('dialog[open]')));
}

import('./scene.js').then(({ initScene }) => {
  scene = initScene(document.querySelector('#core'), {
    onFrameTelemetry({ progress, q }) {
      updateParallax(progress);
      if (q && quatReadout && window.innerWidth > 1180) {
        const nextText = `${q.x.toFixed(2)} · ${q.y.toFixed(2)} · ${q.z.toFixed(2)} · ${q.w.toFixed(2)}`;
        if (nextText !== lastQuatText) {
          lastQuatText = nextText;
          quatReadout.textContent = nextText;
        }
      }
    },
  });
  updateMotion();
});

motionButton.addEventListener('click', () => {
  paused = !paused;
  updateMotion();
});
reduced.addEventListener('change', updateMotion);

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-launch], [data-launch-ambiguous]');
  if (!button) return;
  const { openTerminal } = await import('./terminal.js');
  openTerminal({
    sample: Boolean(button.closest('#report')) && !button.hasAttribute('data-launch-ambiguous'),
    ambiguous: button.hasAttribute('data-launch-ambiguous'),
  });
  updateMotion();
});

document.addEventListener('close', updateMotion, true);

document.querySelector('#watch').addEventListener('click', () => {
  film.showModal();
  updateMotion();
  video.currentTime = 0;
  video.play().catch(() => {});
});
film.querySelector('button').addEventListener('click', () => film.close());
film.addEventListener('close', () => {
  video.pause();
});
film.addEventListener('click', event => {
  if (event.target !== film) return;
  const box = film.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
    film.close();
  }
});

// GPU-composited scroll reveals for section cards & staggered items
const revealTargets = [
  ...document.querySelectorAll('.section-intro-panel, .step-btn, .inspector-card, .proof-item, .sim-card, .sample-copy, .receipt'),
];
if (!reduced.matches && 'IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

  revealTargets.forEach(el => {
    el.setAttribute('data-reveal', '');
    if (el.classList.contains('step-btn') || el.classList.contains('proof-item')) {
      const siblingIndex = [...el.parentElement.children].indexOf(el);
      el.style.setProperty('--stagger', `${siblingIndex * 55}ms`);
    }
    revealObserver.observe(el);
  });
} else {
  revealTargets.forEach(el => el.classList.add('is-revealed'));
}

function pulseSwap(el) {
  if (!el || reduced.matches) return;
  el.classList.remove('is-swapping');
  void el.offsetWidth;
  el.classList.add('is-swapping');
}

// Interactive 5-stage Workflow selector
const stepButtons = [...document.querySelectorAll('.step-btn')];
const inspectorCard = document.querySelector('#stage-inspector');
const inspectorTag = document.querySelector('#inspector-tag');
const inspectorChip = document.querySelector('#inspector-chip');
const inspectorTitle = document.querySelector('#inspector-title');
const inspectorDesc = document.querySelector('#inspector-desc');

stepButtons.forEach((btn, idx) => {
  const selectStep = () => {
    stepButtons.forEach((b, j) => {
      b.classList.toggle('is-active', j === idx);
      b.setAttribute('aria-selected', String(j === idx));
    });
    const stage = WORKFLOW_STAGES[idx];
    if (stage && inspectorTag && inspectorChip && inspectorTitle && inspectorDesc) {
      inspectorTag.textContent = stage.tag;
      inspectorChip.textContent = stage.chip;
      inspectorTitle.textContent = stage.title;
      inspectorDesc.textContent = stage.desc;
      pulseSwap(inspectorCard);
    }
    scene?.focusLayer(Number(btn.dataset.layer));
  };
  btn.addEventListener('click', selectStep);
  btn.addEventListener('mouseenter', () => scene?.focusLayer(Number(btn.dataset.layer)));
  btn.addEventListener('mouseleave', () => scene?.focusLayer(-1));
});

// Interactive Engine scenario preview switcher
const simTabs = [...document.querySelectorAll('.sim-tab')];
const simBody = document.querySelector('#sim-body');
const simExpected = document.querySelector('#sim-expected');
const simReported = document.querySelector('#sim-reported');
const simStatus = document.querySelector('#sim-status');
const simNote = document.querySelector('#sim-note');
const simOpenBtn = document.querySelector('#engine .sim-footer button');

simTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    const key = tab.dataset.sim;
    const data = SIM_SCENARIOS[key];
    if (!data) return;
    simTabs.forEach(t => {
      const active = t === tab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    if (simExpected) simExpected.textContent = data.expected;
    if (simReported) simReported.textContent = data.reported;
    if (simStatus) simStatus.textContent = data.status;
    if (simNote) simNote.textContent = data.note;
    if (simOpenBtn) {
      simOpenBtn.toggleAttribute('data-launch-ambiguous', data.ambiguous);
      simOpenBtn.toggleAttribute('data-launch', !data.ambiguous);
    }
    pulseSwap(simBody);
  });
});

// Live Trackball reticle interaction
if (trackballPad && trackballDot) {
  let padActive = false;
  let lastX = 0, lastY = 0;
  let padRect = null;
  trackballPad.addEventListener('pointerdown', e => {
    padActive = true;
    lastX = e.clientX;
    lastY = e.clientY;
    padRect = trackballPad.getBoundingClientRect();
    trackballPad.setPointerCapture(e.pointerId);
  });
  trackballPad.addEventListener('pointermove', e => {
    if (!padActive || !padRect) return;
    const dx = (e.clientX - lastX) * 0.02;
    const dy = (e.clientY - lastY) * 0.02;
    lastX = e.clientX;
    lastY = e.clientY;
    scene?.nudgeTrackball(dx, dy);
    const ox = Math.max(-22, Math.min(22, e.clientX - (padRect.left + padRect.width * 0.5)));
    const oy = Math.max(-22, Math.min(22, e.clientY - (padRect.top + padRect.height * 0.5)));
    trackballDot.style.transform = `translate3d(calc(-50% + ${ox}px), calc(-50% + ${oy}px), 0)`;
  });
  const endPad = () => { padActive = false; };
  trackballPad.addEventListener('pointerup', endPad);
  trackballPad.addEventListener('pointercancel', endPad);
  trackballPad.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') scene?.nudgeTrackball(-0.18, 0);
    if (e.key === 'ArrowRight') scene?.nudgeTrackball(0.18, 0);
    if (e.key === 'ArrowUp') scene?.nudgeTrackball(0, -0.14);
    if (e.key === 'ArrowDown') scene?.nudgeTrackball(0, 0.14);
  });
}
trackballReset?.addEventListener('click', () => {
  scene?.resetTrackball();
  if (trackballDot) trackballDot.style.transform = 'translate3d(-50%, -50%, 0)';
});

// Synchronized inertial wheel smoother
let wheelTarget = window.scrollY;
let wheelCurrent = window.scrollY;
let wheelRaf = 0;
let wheelLastTime = 0;
let programScrolling = false;

function stepInertialScroll(now) {
  wheelRaf = 0;
  const dt = Math.min(Math.max(wheelLastTime ? (now - wheelLastTime) / 1000 : 1 / 60, 0.001), 0.05);
  wheelLastTime = now;
  const diff = wheelTarget - wheelCurrent;
  if (Math.abs(diff) < 0.75) {
    wheelCurrent = wheelTarget;
    programScrolling = true;
    window.scrollTo(0, wheelCurrent);
    programScrolling = false;
    return;
  }
  wheelCurrent += diff * (1 - Math.exp(-11 * dt));
  programScrolling = true;
  window.scrollTo(0, wheelCurrent);
  programScrolling = false;
  wheelRaf = requestAnimationFrame(stepInertialScroll);
}

function smoothScrollToY(y) {
  wheelTarget = Math.max(0, Math.min(cachedMaxScroll, y));
  if (reduced.matches) {
    wheelCurrent = wheelTarget;
    window.scrollTo(0, wheelCurrent);
    return;
  }
  if (!wheelRaf) {
    wheelCurrent = window.scrollY;
    wheelLastTime = 0;
    wheelRaf = requestAnimationFrame(stepInertialScroll);
  }
}

window.addEventListener('wheel', e => {
  if (reduced.matches || !finePointer.matches || document.querySelector('dialog[open]')) return;
  if (e.ctrlKey) return;
  e.preventDefault();
  const deltaMultiplier = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1;
  const deltaPx = e.deltaY * deltaMultiplier;
  const base = wheelRaf ? wheelTarget : window.scrollY;
  if (!wheelRaf) wheelCurrent = window.scrollY;
  wheelTarget = Math.max(0, Math.min(cachedMaxScroll, base + deltaPx * 1.05));
  if (!wheelRaf) {
    wheelLastTime = 0;
    wheelRaf = requestAnimationFrame(stepInertialScroll);
  }
}, { passive: false });

// Smooth anchor navigation & chapter presets
function scrollToSectionId(id) {
  const metric = cachedSections.find(s => s.id === id);
  if (!metric) return;
  smoothScrollToY(id === 'overview' ? 0 : Math.max(0, metric.top - 74));
}

for (const btn of presetButtons) {
  btn.addEventListener('click', () => scrollToSectionId(btn.dataset.chapter));
}
for (const anchor of document.querySelectorAll('a[href^="#"]')) {
  anchor.addEventListener('click', e => {
    const id = anchor.getAttribute('href').slice(1);
    if (id && document.getElementById(id)) {
      e.preventDefault();
      scrollToSectionId(id);
    }
  });
}

let queued = false;
function trackScroll() {
  queued = false;
  if (!programScrolling && Math.abs(window.scrollY - wheelCurrent) > 3) {
    if (wheelRaf) {
      cancelAnimationFrame(wheelRaf);
      wheelRaf = 0;
    }
    wheelCurrent = window.scrollY;
    wheelTarget = window.scrollY;
  }

  const threshold = window.scrollY + Math.min(window.innerHeight * 0.45, 360);
  let active = cachedSections[0] || { id: 'overview' };
  for (let i = 0; i < cachedSections.length; i++) {
    if (cachedSections[i].top <= threshold) active = cachedSections[i];
  }
  activeSectionId = active.id;

  if (activeSectionId !== lastActiveSectionId) {
    lastActiveSectionId = activeSectionId;
    let activeNavEl = navLinks[0];
    navLinks.forEach(link => {
      const match = link.hash === '#' + activeSectionId;
      if (match) {
        link.setAttribute('aria-current', 'location');
        activeNavEl = link;
      } else {
        link.removeAttribute('aria-current');
      }
    });
    moveNavPill(activeNavEl);

    railLinks.forEach(link => {
      link.classList.toggle('is-active', link.dataset.rail === activeSectionId);
    });
    presetButtons.forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.chapter === activeSectionId);
    });
    if (readout && CHAPTER_LABELS[activeSectionId]) {
      readout.textContent = CHAPTER_LABELS[activeSectionId];
    }
  }

  if (!scene) {
    updateParallax(Math.max(0, Math.min(1, window.scrollY / cachedMaxScroll)));
  }
}

const layoutObserver = new ResizeObserver(() => {
  measureLayout();
  trackScroll();
});
layoutObserver.observe(document.body);

window.addEventListener('scroll', () => {
  if (!queued) {
    queued = true;
    requestAnimationFrame(trackScroll);
  }
}, { passive: true });
window.addEventListener('resize', () => {
  measureLayout();
  trackScroll();
}, { passive: true });

if (document.fonts?.ready) {
  document.fonts.ready.then(() => {
    measureLayout();
    trackScroll();
  });
}

measureLayout();
trackScroll();
