export class NetClient {
  constructor(handlers) {
    this.handlers = handlers;
    this.ws = null;
    this.playerId = null;
    this.roomCode = null;
    this.shouldReconnect = false;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
  }

  getSocketUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = location.port === '5173' ? `${location.hostname}:3000` : location.host;
    return `${proto}//${host}`;
  }

  connect(onOpen) {
    this.shouldReconnect = true;
    clearTimeout(this.reconnectTimer);

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.ws.close();
    }

    const ws = new WebSocket(this.getSocketUrl());
    this.ws = ws;

    ws.onopen = () => {
      const wasReconnect = this.reconnectAttempts > 0;
      this.reconnectAttempts = 0;

      if (wasReconnect && this.roomCode) {
        this.send({ type: 'join', roomCode: this.roomCode });
      } else {
        onOpen?.();
      }
    };

    ws.onmessage = (e) => {
      let data;
      try {
        data = JSON.parse(e.data);
      } catch {
        return;
      }

      if (data.type === 'joined') {
        this.playerId = data.playerId;
        this.roomCode = data.roomCode;
        this.handlers.onJoined?.(data);
      } else if (data.type === 'error') {
        this.handlers.onError?.(data.message);
      } else if (data.type === 'player_update') {
        this.handlers.onPlayerUpdate?.(data.id, data.state);
      } else if (data.type === 'player_left') {
        this.handlers.onPlayerLeft?.(data.id);
      } else if (data.type === 'buggy_update') {
        this.handlers.onBuggyUpdate?.(data.buggy);
      } else if (data.type === 'pet_update') {
        this.handlers.onPetUpdate?.(data.pet);
      } else if (data.type === 'resource_depleted') {
        this.handlers.onResourceDepleted?.(data.index);
      } else if (data.type === 'resource_respawn') {
        this.handlers.onResourceRespawn?.(data.index);
      }
    };

    ws.onclose = () => {
      if (!this.shouldReconnect || !this.roomCode) return;
      if (this.reconnectAttempts >= 6) {
        this.handlers.onError?.('Verbindung verloren. Bitte Seite neu laden.');
        return;
      }

      const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), 8000);
      this.reconnectAttempts += 1;
      this.reconnectTimer = setTimeout(() => this.connect(), delay);
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  disconnect() {
    this.shouldReconnect = false;
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }
}
