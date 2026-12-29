export class LanClient {
  constructor() {
    this.code = null;
    this.token = null;
    this.color = null; // 'w' | 'b' | 'spectator'
    this.eventSource = null;
    this._keepaliveTimer = null;
    this.networkInfo = null;
    this.onState = null;
    this.onMove = null;
    this.onRematch = null;
    this.onConnectionChange = null;
  }

  async fetchNetworkInfo() {
    const res = await fetch('/api/network');
    if (!res.ok) throw new Error('Không lấy được thông tin mạng LAN/Radmin.');
    this.networkInfo = await res.json();
    return this.networkInfo;
  }

  async fetchRooms() {
    const res = await fetch('/api/rooms', { cache: 'no-store' });
    if (!res.ok) throw new Error('Không tải được danh sách phòng.');
    const data = await res.json();
    return Array.isArray(data.rooms) ? data.rooms : [];
  }

  isPublicOrigin() {
    const h = window.location.hostname || '';
    if (!h || h === 'localhost' || h === '127.0.0.1' || h === '::1') return false;
    if (/^(10\.|192\.168\.|26\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
    return true;
  }

  getShareUrl(code = this.code) {
    if (!code) return window.location.href;
    // If opened via public tunnel (e.g. https://xxx.trycloudflare.com), ALWAYS share the public HTTPS origin!
    const base = this.isPublicOrigin()
      ? `${window.location.origin}/`
      : this.networkInfo?.radminUrl ||
        this.networkInfo?.preferredUrl ||
        `${window.location.origin}/`;
    const u = new URL(base);
    u.searchParams.set('room', code);
    return u.toString();
  }

  async createRoom({ name = 'Chủ Phòng', color = 'w' } = {}) {
    const res = await fetch('/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, color }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Tạo phòng thất bại.');
    this.code = data.code;
    this.token = data.token;
    this.color = data.color;
    this.networkInfo = data.network || this.networkInfo;
    this._saveSession();
    this.connectEvents();
    return data;
  }

  async joinRoom(code, { name = 'Phù Thủy Khách' } = {}) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) throw new Error('Mã phòng không hợp lệ.');
    const saved = this._loadSession(cleanCode);
    const res = await fetch(`/api/room/${cleanCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, token: saved?.token || null }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không thể vào phòng.');
    this.code = data.code;
    this.token = data.token;
    this.color = data.color;
    this._saveSession();
    if (!this.networkInfo) {
      this.fetchNetworkInfo().catch(() => {});
    }
    this.connectEvents();
    return data;
  }

  connectEvents() {
    this.disconnectEvents();
    if (!this.code) return;
    const es = new EventSource(`/api/room/${this.code}/events`);
    this.eventSource = es;
    // Keep free cloud hosts (e.g. Render 15m idle sleep) awake ONLY while an online room is actively open
    this._keepaliveTimer = setInterval(() => {
      if (this.eventSource) {
        fetch('/api/network', { cache: 'no-store' }).catch(() => {});
      }
    }, 4 * 60_000);

    es.onopen = () => {
      if (this.onConnectionChange) this.onConnectionChange('connected');
    };
    es.onerror = () => {
      if (this.onConnectionChange) this.onConnectionChange('reconnecting');
    };
    es.addEventListener('state', (ev) => {
      try {
        const state = JSON.parse(ev.data);
        if (this.onState) this.onState(state);
      } catch {}
    });
    es.addEventListener('move', (ev) => {
      try {
        const payload = JSON.parse(ev.data);
        if (this.onMove) this.onMove(payload);
      } catch {}
    });
    es.addEventListener('rematch', (ev) => {
      try {
        const payload = JSON.parse(ev.data);
        // After rematch server swaps sides
        if (this.color === 'w') this.color = 'b';
        else if (this.color === 'b') this.color = 'w';
        this._saveSession();
        if (this.onRematch) this.onRematch(payload);
      } catch {}
    });
  }

  async sendMove(from, to, promotion) {
    if (!this.code || !this.token) throw new Error('Chưa kết nối phòng.');
    const res = await fetch(`/api/room/${this.code}/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: this.token, from, to, promotion }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gửi nước đi thất bại.');
    return data;
  }

  async resign() {
    if (!this.code || !this.token) return null;
    const res = await fetch(`/api/room/${this.code}/resign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: this.token }),
    });
    return res.json();
  }

  async rematch() {
    if (!this.code || !this.token) return null;
    const res = await fetch(`/api/room/${this.code}/rematch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: this.token }),
    });
    return res.json();
  }

  disconnectEvents() {
    if (this._keepaliveTimer) {
      clearInterval(this._keepaliveTimer);
      this._keepaliveTimer = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  leave() {
    this.disconnectEvents();
    this.code = null;
    this.token = null;
    this.color = null;
  }

  _saveSession() {
    if (!this.code || !this.token) return;
    try {
      sessionStorage.setItem(`wc_room_${this.code}`, JSON.stringify({ token: this.token, color: this.color }));
    } catch {}
  }

  _loadSession(code) {
    try {
      const raw = sessionStorage.getItem(`wc_room_${code}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}
