(() => {
  if (window.__DESOLATE_BRIDGE_INIT__) return;
  window.__DESOLATE_BRIDGE_INIT__ = true;

  const IGNORED_TAGS = new Set(['HTML', 'BODY', 'SCRIPT', 'STYLE', 'HEAD', 'META', 'LINK']);
  const GLITCH_CHARS = '▓▒░█/\\#XZ01';
  let destroyedNodes = 0;
  let totalTargetable = 0;

  function countTargetable() {
    const els = document.querySelectorAll('h1,h2,h3,h4,p,a,button,img,svg,li,blockquote,td,th,input,label,span,article,section,div');
    let count = 0;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width >= 14 && r.height >= 12 && r.width < window.innerWidth * 0.96) {
        count++;
      }
    }
    return Math.max(24, count);
  }

  function pickTargetElement(x, y) {
    const stack = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint(x, y)];
    if (!stack || !stack.length) return null;

    for (const el of stack) {
      if (!el || IGNORED_TAGS.has(el.tagName)) continue;
      if (el.dataset && el.dataset.desolateShard) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      // Avoid grabbing the entire page wrapper div if smaller children exist, unless no smaller element found
      if (r.width > window.innerWidth * 0.92 && r.height > window.innerHeight * 0.85 && el.children.length > 1) {
        continue;
      }
      return el;
    }
    return null;
  }

  function glitchText(el, intensity = 0.35) {
    if (!el || el.children.length > 0) return;
    const txt = el.textContent;
    if (!txt || txt.trim().length < 2) return;
    let out = '';
    for (let i = 0; i < txt.length; i++) {
      if (txt[i] !== ' ' && Math.random() < intensity) {
        out += GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)];
      } else {
        out += txt[i];
      }
    }
    el.textContent = out;
  }

  function spawnFlyingClone(el, vx, vy, rotSpeed, clipMode) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.width > window.innerWidth * 0.8) return;

    const clone = el.cloneNode(true);
    clone.dataset.desolateShard = '1';
    clone.style.position = 'fixed';
    clone.style.left = `${rect.left}px`;
    clone.style.top = `${rect.top}px`;
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    clone.style.margin = '0';
    clone.style.zIndex = '2147483640';
    clone.style.pointerEvents = 'none';
    clone.style.transition = 'none';
    clone.style.boxShadow = '0 0 0 1px rgba(255, 42, 75, 0.35)';
    if (clipMode === 'top') {
      clone.style.clipPath = 'polygon(0 0, 100% 0, 100% 52%, 0 46%)';
    } else if (clipMode === 'bottom') {
      clone.style.clipPath = 'polygon(0 46%, 100% 52%, 100% 100%, 0 100%)';
    }
    document.body.appendChild(clone);

    let px = 0;
    let py = 0;
    let ang = 0;
    let life = 0;

    function step() {
      life++;
      vy += 0.68; // gravity
      px += vx;
      py += vy;
      ang += rotSpeed;
      const alpha = Math.max(0, 1 - life / 44);
      clone.style.transform = `translate3d(${px}px, ${py}px, 0) rotate(${ang}deg)`;
      clone.style.opacity = String(alpha);
      if (life < 44 && rect.top + py < window.innerHeight + 160) {
        requestAnimationFrame(step);
      } else {
        clone.remove();
      }
    }
    requestAnimationFrame(step);
  }

  function destroyElement(el, mode, originX, originY) {
    if (!el || el.dataset.desolateGone === '1') return false;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = cx - originX;
    const dy = cy - originY;
    const dist = Math.hypot(dx, dy) || 1;

    const hits = (parseInt(el.dataset.desolateHits || '0', 10) || 0) + 1;
    el.dataset.desolateHits = String(hits);

    if (mode === 'bullet' && hits < 2 && rect.width > 90 && rect.height > 44) {
      // First bullet hit cracks & tilts the element
      const tilt = ((Math.random() - 0.5) * 9).toFixed(2);
      el.style.transition = 'transform 120ms ease-out, filter 140ms ease-out, opacity 140ms ease-out';
      el.style.transform = `translate(${(dx / dist) * 5}px, ${(dy / dist) * 5}px) rotate(${tilt}deg)`;
      el.style.filter = 'contrast(1.25) brightness(0.75)';
      el.style.outline = '1px dashed rgba(255, 42, 75, 0.55)';
      glitchText(el, 0.22);
      return true;
    }

    if (mode === 'slice') {
      spawnFlyingClone(el, -4 - Math.random() * 4, -5 - Math.random() * 3, -4 - Math.random() * 4, 'top');
      spawnFlyingClone(el, 4 + Math.random() * 4, -2 - Math.random() * 3, 4 + Math.random() * 4, 'bottom');
      el.dataset.desolateGone = '1';
      el.style.opacity = '0.06';
      el.style.pointerEvents = 'none';
      el.style.filter = 'grayscale(1) brightness(0.25)';
      destroyedNodes++;
      return true;
    }

    if (mode === 'pull') {
      el.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease';
      el.style.transform = `translate(${-dx * 0.68}px, ${-dy * 0.68}px) rotate(${(Math.random() - 0.5) * 55}deg) scale(0.38)`;
      el.style.filter = 'hue-rotate(280deg) brightness(0.55)';
      if (hits >= 2) {
        el.dataset.desolateGone = '1';
        el.style.opacity = '0.05';
        destroyedNodes++;
      }
      return true;
    }

    // Full shatter / blast destruction
    const speed = mode === 'nuke' || mode === 'blast' ? 9 + Math.random() * 9 : 4 + Math.random() * 5;
    const vx = (dx / dist) * speed + (Math.random() - 0.5) * 5;
    const vy = (dy / dist) * speed - (4 + Math.random() * 6);
    spawnFlyingClone(el, vx, vy, (Math.random() - 0.5) * 14, null);

    el.dataset.desolateGone = '1';
    el.style.transition = 'opacity 140ms ease, filter 140ms ease';
    el.style.opacity = '0.06';
    el.style.filter = 'grayscale(1) contrast(1.4) brightness(0.2)';
    el.style.pointerEvents = 'none';
    destroyedNodes++;
    return true;
  }

  function applyStrike(payload) {
    if (!totalTargetable) totalTargetable = countTargetable();
    const { x, y, radius = 24, mode = 'bullet' } = payload;

    let hitTag = null;
    let affected = 0;

    if (radius <= 36) {
      const el = pickTargetElement(x, y);
      if (el) {
        hitTag = el.tagName.toLowerCase();
        if (destroyElement(el, mode, x, y)) affected++;
      }
    } else {
      // Sample radial points across blast/beam/singularity area
      const seen = new Set();
      const samples = mode === 'nuke' ? 28 : 14;
      for (let i = 0; i < samples; i++) {
        const ang = (i / samples) * Math.PI * 2;
        const r = i === 0 ? 0 : (0.28 + Math.random() * 0.72) * radius;
        const sx = Math.max(4, Math.min(window.innerWidth - 4, x + Math.cos(ang) * r));
        const sy = Math.max(4, Math.min(window.innerHeight - 4, y + Math.sin(ang) * r));
        const el = pickTargetElement(sx, sy);
        if (el && !seen.has(el)) {
          seen.add(el);
          if (!hitTag) hitTag = el.tagName.toLowerCase();
          if (destroyElement(el, mode, x, y)) affected++;
        }
      }
    }

    const pct = Math.min(100, Math.round((destroyedNodes / Math.max(12, totalTargetable)) * 100));
    window.parent.postMessage(
      {
        type: 'desolate:stats',
        destroyedNodes,
        integrity: Math.max(0, 100 - pct),
        affected,
        hitTag,
      },
      '*'
    );
  }

  window.addEventListener('message', (ev) => {
    const data = ev.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'desolate:strike') {
      applyStrike(data);
    } else if (data.type === 'desolate:scroll') {
      window.scrollBy({ top: data.dy || 0, behavior: 'auto' });
    } else if (data.type === 'desolate:reset') {
      window.location.reload();
    }
  });

  // Report ready when loaded
  window.addEventListener('load', () => {
    totalTargetable = countTargetable();
    window.parent.postMessage(
      { type: 'desolate:ready', title: document.title || location.hostname, totalTargetable },
      '*'
    );
  });
})();
