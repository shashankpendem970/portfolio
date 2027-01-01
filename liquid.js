(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer = window.matchMedia('(pointer: fine)').matches;

  /* ========================================================================
     1. Real-Time WebGL Liquid Glass Caustics & Specular Refraction Overlay
     ======================================================================== */
  function initLiquidCaustics() {
    if (prefersReducedMotion) return;
    const canvas = document.getElementById('liquid-caustics');
    if (!canvas) return;
    if (window.innerWidth <= 480) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power'
    });
    if (!gl) return;

    const vertSrc = `
      attribute vec2 a_pos;
      varying vec2 v_uv;
      void main() {
        v_uv = a_pos * 0.5 + 0.5;
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;

    // Pure icy-blue & crystal-white optical specular caustics matching the wave ribbon path
    const fragSrc = `
      precision mediump float;
      varying vec2 v_uv;
      uniform float u_time;
      uniform vec2 u_res;
      uniform vec2 u_mouse;

      float waveRibbon(vec2 uv, float t) {
        // Horizontal lower S-wave path (y ~ 0.28..0.40 in WebGL bottom-up coords)
        float curveY = 0.31 + 0.048 * sin(uv.x * 4.3 - 1.15) + 0.022 * cos(uv.x * 7.2 + t * 0.38);
        float dLine = abs(uv.y - curveY);
        float ridge = exp(-dLine * 44.0) * (0.55 + 0.45 * sin(uv.x * 8.0 - t * 0.75));

        // Right-side swirling arc behind circular portrait (centered near x=0.74, y=0.61)
        vec2 p = (uv - vec2(0.75, 0.62)) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);
        float r = length(p);
        float ang = atan(p.y, p.x);
        float ringDist = abs(r - (0.31 + 0.03 * sin(ang * 2.0 - t * 0.45)));
        float arcMask = smoothstep(-0.2, 0.55, p.x + 0.16);
        float arcGlow = exp(-ringDist * 32.0) * arcMask * (0.5 + 0.5 * sin(ang * 3.0 - t * 0.6));

        return clamp(ridge * 0.62 + arcGlow * 0.52, 0.0, 1.0);
      }

      void main() {
        vec2 uv = v_uv;
        float t = u_time * 0.55;
        vec2 mOffset = (u_mouse - 0.5) * 0.015;
        float causticA = waveRibbon(uv + mOffset, t);
        float causticB = waveRibbon(uv * vec2(1.01, 1.015) - vec2(0.004, 0.008) + mOffset * 0.6, t + 1.4);

        // Keep upper-left typography region completely clean
        float textClear = smoothstep(0.08, 0.62, uv.x) + smoothstep(0.55, 0.25, uv.y);
        textClear = clamp(textClear, 0.0, 1.0);

        float spec = pow(causticA, 1.9) * 0.22 + pow(causticB, 2.4) * 0.14;
        spec *= textClear;

        // Strict icy-blue (#60A5FA / #0055FF) and pure crystal white highlights — zero pink/purple
        vec3 colBlue = vec3(0.32, 0.64, 1.0);
        vec3 colWhite = vec3(1.0, 1.0, 1.0);
        vec3 color = mix(colBlue, colWhite, clamp(causticA * 1.15, 0.0, 1.0));

        gl_FragColor = vec4(color * spec, spec);
      }
    `;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    }

    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');

    let mouseX = 0.5;
    let mouseY = 0.5;
    let targetX = 0.5;
    let targetY = 0.5;
    let rafId = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.floor(window.innerWidth * dpr * 0.75);
      const h = Math.floor(window.innerHeight * dpr * 0.75);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    if (isFinePointer) {
      window.addEventListener('pointermove', (e) => {
        targetX = e.clientX / window.innerWidth;
        targetY = 1 - e.clientY / window.innerHeight;
      }, { passive: true });
    }

    const start = performance.now();
    function frame(now) {
      mouseX += (targetX - mouseX) * 0.05;
      mouseY += (targetY - mouseY) * 0.05;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTime, (now - start) * 0.001);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mouseX, mouseY);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      rafId = requestAnimationFrame(frame);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    });

    rafId = requestAnimationFrame(frame);
  }

  /* ========================================================================
     2. Subtle Parallax on Liquid Glass Waves + Cursor Reflections & 3D Tilt
     ======================================================================== */
  function initGlassInteractions() {
    if (prefersReducedMotion || !isFinePointer) return;

    const wavesEl = document.getElementById('liquid-waves');
    if (wavesEl) {
      let curX = 0, curY = 0, dstX = 0, dstY = 0;
      window.addEventListener('pointermove', (e) => {
        dstX = ((e.clientX / window.innerWidth) - 0.5) * -10;
        dstY = ((e.clientY / window.innerHeight) - 0.5) * -8;
      }, { passive: true });

      const tickParallax = () => {
        curX += (dstX - curX) * 0.06;
        curY += (dstY - curY) * 0.06;
        wavesEl.style.setProperty('--px', curX.toFixed(2) + 'px');
        wavesEl.style.setProperty('--py', curY.toFixed(2) + 'px');
        requestAnimationFrame(tickParallax);
      };
      requestAnimationFrame(tickParallax);
    }

    // Dynamic cursor-following specular sheen on all reactive glass surfaces (rAF-throttled delegation)
    let pendingTarget = null;
    let pendingX = 0;
    let pendingY = 0;
    let sheenRaf = 0;

    document.addEventListener('pointermove', (e) => {
      const target = e.target instanceof Element ? e.target.closest('[data-glass-reactive]') : null;
      if (!target) return;
      pendingTarget = target;
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (!sheenRaf) {
        sheenRaf = requestAnimationFrame(() => {
          sheenRaf = 0;
          if (!pendingTarget) return;
          const rect = pendingTarget.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const x = ((pendingX - rect.left) / rect.width) * 100;
            const y = ((pendingY - rect.top) / rect.height) * 100;
            pendingTarget.style.setProperty('--mx', x.toFixed(1) + '%');
            pendingTarget.style.setProperty('--my', y.toFixed(1) + '%');
          }
        });
      }
    }, { passive: true });

    // Subtle 3D perspective tilt on Project Cards (delegated for dynamic cards)
    document.addEventListener('pointermove', (e) => {
      const card = e.target instanceof Element ? e.target.closest('[data-tilt]') : null;
      if (!(card instanceof HTMLElement)) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      const strength = document.documentElement.dataset.theme === 'shyra-phoenix' ? 2.5 : 5.5;
      const rx = (-ny * strength).toFixed(2);
      const ry = (nx * strength).toFixed(2);
      card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
    }, { passive: true });

    document.addEventListener('pointerout', (e) => {
      const card = e.target instanceof Element ? e.target.closest('[data-tilt]') : null;
      if (!(card instanceof HTMLElement)) return;
      if (e.relatedTarget instanceof Node && card.contains(e.relatedTarget)) return;
      card.style.transform = '';
    });

    // Subtle magnetic response on buttons
    document.querySelectorAll('.magnetic').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const rect = btn.getBoundingClientRect();
        const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 6;
        const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 4;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${(dy - 2.5).toFixed(1)}px, 0) scale(1.015)`;
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.transform = '';
      });
    });
  }

  /* ========================================================================
     3. Sliding Active Liquid Glass Navbar Pill, Scrollspy & Mobile Menu
     ======================================================================== */
  function initNavigation() {
    const navLinks = [...document.querySelectorAll('.nav-links .nav-link')];
    const mobileLinks = [...document.querySelectorAll('.mobile-nav-link')];
    const pill = document.querySelector('.nav-active-pill');
    const toggleBtn = document.querySelector('.nav-menu-toggle');
    const mobileNav = document.getElementById('mobile-nav');

    const sections = [
      { id: 'home', el: document.getElementById('home') },
      { id: 'about', el: document.getElementById('about') },
      { id: 'skills', el: document.getElementById('skills') },
      { id: 'problem-solving', el: document.getElementById('problem-solving') },
      { id: 'projects', el: document.getElementById('projects') }
    ].filter((s) => s.el);

    function positionPill(activeLink) {
      if (!pill || !activeLink || !activeLink.offsetWidth) return;
      pill.style.setProperty('--pill-x', activeLink.offsetLeft + 'px');
      pill.style.setProperty('--pill-w', activeLink.offsetWidth + 'px');
      pill.classList.add('ready');
    }

    function setActiveSection(id) {
      let matchedLink = navLinks[0];
      navLinks.forEach((link) => {
        const isCurrent = link.dataset.section === id;
        link.classList.toggle('current', isCurrent);
        if (isCurrent) matchedLink = link;
      });
      mobileLinks.forEach((link) => {
        link.classList.toggle('current', link.dataset.section === id);
      });
      positionPill(matchedLink);
    }

    function onScroll() {
      document.body.classList.toggle('scrolled', window.scrollY > 24);
      if (window.scrollY < 160) {
        setActiveSection('home');
        return;
      }
      let currentId = 'home';
      const triggerY = window.innerHeight * 0.38;
      // Check DOM vertical positions for sections represented in top nav
      for (const s of sections) {
        if (s.id === 'home') continue;
        if (s.el.getBoundingClientRect().top <= triggerY) {
          currentId = s.id;
        }
      }
      // If user scrolled all the way to bottom near skills/freelance/contact, keep last visible nav item
      setActiveSection(currentId);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', () => {
      const current = navLinks.find((l) => l.classList.contains('current')) || navLinks[0];
      positionPill(current);
    }, { passive: true });
    window.addEventListener('portfolio-theme-change', () => {
      const current = navLinks.find((l) => l.classList.contains('current')) || navLinks[0];
      positionPill(current);
    });

    // Wait for fonts to settle so pill width matches exact rendered font metrics
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => onScroll());
    }
    onScroll();

    if (toggleBtn && mobileNav) {
      toggleBtn.addEventListener('click', () => {
        const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
        toggleBtn.setAttribute('aria-expanded', String(!expanded));
        mobileNav.hidden = expanded;
      });

      mobileLinks.forEach((link) => {
        link.addEventListener('click', () => {
          toggleBtn.setAttribute('aria-expanded', 'false');
          mobileNav.hidden = true;
        });
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !mobileNav.hidden) {
          toggleBtn.setAttribute('aria-expanded', 'false');
          mobileNav.hidden = true;
        }
      });
    }
  }

  /* ========================================================================
     4. Smooth Scroll-Based Reveal Animations
     ======================================================================== */
  function initReveals() {
    const items = document.querySelectorAll('.reveal');
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    items.forEach((el) => observer.observe(el));
  }

  /* ========================================================================
     5. Resume Modal & Shared Dialog Close Handlers
     ======================================================================== */
  function initModals() {
    const projectModal = document.getElementById('project-modal');
    const resumeModal = document.getElementById('resume-modal');
    const resumeTrigger = document.getElementById('resume-trigger');
    const resumePrintBtn = document.getElementById('resume-print-btn');

    if (resumeTrigger && resumeModal) {
      resumeTrigger.addEventListener('click', () => resumeModal.showModal());
    }
    if (resumePrintBtn) {
      resumePrintBtn.addEventListener('click', () => window.print());
    }

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => btn.closest('dialog')?.close());
    });

    [projectModal, resumeModal].forEach((dlg) => {
      if (!dlg) return;
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
    });
  }

  /* ========================================================================
     6. Live IST Clock, Clipboard Copy & Freelance Enquiry Form
     ======================================================================== */
  function initUtilities() {
    const address = 'shashankpendem@gmail.com';
    const clock = document.getElementById('clock');
    if (clock) {
      const updateTime = () => {
        clock.textContent = new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Kolkata'
        }).format(new Date());
      };
      updateTime();
      setInterval(updateTime, 15000);
    }

    document.querySelectorAll('[data-copy]').forEach((button) => {
      const original = button.textContent;
      button.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(address);
          button.textContent = 'Copied';
          setTimeout(() => {
            button.textContent = original;
          }, 1800);
        } catch {
          window.prompt('Copy email address', address);
        }
      });
    });

    const brief = document.getElementById('brief');
    const notice = document.getElementById('notice');
    const manual = document.getElementById('manual');
    const chosen = document.getElementById('chosen');
    if (!brief || !notice || !manual) return;

    brief.elements.kind.addEventListener('change', (e) => {
      if (chosen) chosen.textContent = e.target.value;
    });

    brief.addEventListener('input', () => {
      manual.hidden = true;
      notice.textContent = 'Review and send the enquiry in your email app.';
      brief.elements.details.setCustomValidity('');
    });

    brief.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { client, email, kind, budget, details } = Object.fromEntries(new FormData(brief));
      if (!details.trim()) {
        brief.elements.details.setCustomValidity('Describe your project.');
        brief.reportValidity();
        return;
      }
      const subject = 'Project enquiry — ' + kind;
      const body = [
        'Hi Shashank,',
        '',
        details.trim(),
        '',
        'Project type: ' + kind,
        'Budget: ' + budget,
        '',
        'From: ' + client.trim(),
        'Email: ' + email
      ].join('\r\n');

      if (event.submitter?.value === 'copy') {
        try {
          await navigator.clipboard.writeText(subject + '\n\n' + body);
          notice.textContent = 'Enquiry copied. Paste it into an email to ' + address + '.';
        } catch {
          manual.hidden = false;
          manual.value = subject + '\n\n' + body;
          manual.select();
          notice.textContent = 'Copy the text below and email it to ' + address + '.';
        }
      } else {
        notice.textContent = 'Send the draft in your email app. If it didn’t open, use Copy enquiry.';
        window.location.href =
          'mailto:' + address + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      }
    });
  }

  initLiquidCaustics();
  initGlassInteractions();
  initNavigation();
  initReveals();
  initModals();
  initUtilities();
})();
