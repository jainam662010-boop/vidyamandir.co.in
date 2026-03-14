/* ═══════════════════════════════════════════════
   VIDYA MANDIR — Security Layer
   - Password stored as SHA-256 hash, never plain
   - Rate limiting: 5 attempts then 30s lockout
   - Session token with expiry (8 hours)
   - Right-click / inspect tool deterrence
   - Content protection
═══════════════════════════════════════════════ */

const VidyaSec = {
  // SHA-256 of the actual password — plain text never stored
  _HASH: '8daea85f35a1de82b18e99bd7b8655ee25808386d4a591439bc8b5cb891cee11',
  _MAX_ATTEMPTS: 5,
  _LOCKOUT_MS:   30 * 1000, // 30 seconds
  _SESSION_MS:   8 * 60 * 60 * 1000, // 8 hours

  // ── SHA-256 via Web Crypto ──
  async hash(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
  },

  // ── Rate limiting ──
  _getAttempts() {
    try { return JSON.parse(sessionStorage.getItem('vm_sec_att') || '{"n":0,"t":0}'); }
    catch { return { n: 0, t: 0 }; }
  },
  _setAttempts(n, t) { sessionStorage.setItem('vm_sec_att', JSON.stringify({ n, t })); },
  isLockedOut() {
    const { n, t } = this._getAttempts();
    if (n >= this._MAX_ATTEMPTS) {
      const remaining = this._LOCKOUT_MS - (Date.now() - t);
      if (remaining > 0) return Math.ceil(remaining / 1000);
      this._setAttempts(0, 0); // lockout expired
    }
    return false;
  },
  recordFailedAttempt() {
    const { n } = this._getAttempts();
    this._setAttempts(n + 1, Date.now());
  },
  resetAttempts() { this._setAttempts(0, 0); },

  // ── Session token ──
  createSession() {
    const token = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
    const expiry = Date.now() + this._SESSION_MS;
    sessionStorage.setItem('vm_sess', JSON.stringify({ token, expiry }));
    return token;
  },
  isValidSession() {
    try {
      const sess = JSON.parse(sessionStorage.getItem('vm_sess') || 'null');
      if (!sess) return false;
      if (Date.now() > sess.expiry) { sessionStorage.removeItem('vm_sess'); return false; }
      return true;
    } catch { return false; }
  },
  destroySession() {
    sessionStorage.removeItem('vm_sess');
    sessionStorage.removeItem('vm_sec_att');
  },

  // ── Verify password ──
  async verify(input) {
    const h = await this.hash(input.trim());
    return h === this._HASH;
  },

  // ── Content protection ──
  applyProtections() {
    // Disable right-click on admin pages
    if (document.body.classList.contains('admin-page')) {
      document.addEventListener('contextmenu', e => e.preventDefault());
    }

    // Disable F12 / Ctrl+Shift+I / Ctrl+U on admin pages
    if (document.body.classList.contains('admin-page')) {
      document.addEventListener('keydown', e => {
        if (
          e.key === 'F12' ||
          (e.ctrlKey && e.shiftKey && ['I','J','C'].includes(e.key.toUpperCase())) ||
          (e.ctrlKey && e.key === 'U')
        ) {
          e.preventDefault(); return false;
        }
      });
    }

    // Detect devtools open (width heuristic) — redirect on admin page
    if (document.body.classList.contains('admin-page')) {
      const threshold = 160;
      setInterval(() => {
        if (window.outerWidth - window.innerWidth > threshold ||
            window.outerHeight - window.innerHeight > threshold) {
          if (!VidyaSec.isValidSession()) {
            window.location.href = 'index.html';
          }
        }
      }, 3000);
    }

    // Auto-expire session on visibility change (tab hidden > 8h)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        sessionStorage.setItem('vm_hidden_at', Date.now().toString());
      } else {
        const hiddenAt = parseInt(sessionStorage.getItem('vm_hidden_at') || '0');
        if (hiddenAt && Date.now() - hiddenAt > VidyaSec._SESSION_MS) {
          VidyaSec.destroySession();
        }
      }
    });
  },
};
