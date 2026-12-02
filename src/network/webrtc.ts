import { Peer, DataConnection } from 'peerjs';
import { ControllerInput, NetworkPacket, RoomConnectionState } from '../types';
import { derivePeerId } from '../utils/room';
import { RttCollector } from './rtt';

export type MessageHandler = (data: NetworkPacket) => void;
export type StateChangeHandler = (state: RoomConnectionState) => void;

/**
 * Verified ICE Servers Configuration:
 * Uses Google Public STUN servers with proven global uptime and sub-second DNS resolution.
 * Unverified, dead, or rate-limited third-party TURN servers are excluded to prevent ICE candidate gathering delays.
 */
const STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }
];

/**
 * Optional TURN relay (no Wi-Fi needed): when phone and laptop are on different
 * networks (mobile data vs campus Wi-Fi), a direct link is often blocked and the
 * relay carries the tiny input packets instead. Set in .env.local / Base44 env:
 *   VITE_TURN_URLS=turn:global.relay.metered.ca:80,turn:global.relay.metered.ca:443,turns:global.relay.metered.ca:443?transport=tcp
 *   VITE_TURN_USERNAME=...
 *   VITE_TURN_CREDENTIAL=...
 */
function turnServers(): RTCIceServer[] {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const urls = (env.VITE_TURN_URLS ?? '').split(',').map((u) => u.trim()).filter(Boolean);
  if (!urls.length || !env.VITE_TURN_USERNAME || !env.VITE_TURN_CREDENTIAL) return [];
  return [{ urls, username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }];
}

export const VERIFIED_ICE_SERVERS: RTCIceServer[] = [...STUN, ...turnServers()];
export const HAS_TURN = VERIFIED_ICE_SERVERS.length > STUN.length;

let ephemeralIcePromise: Promise<RTCIceServer[]> | null = null;

/**
 * Resolves ICE servers for PeerJS. Uses static env TURN if configured, otherwise
 * attempts to fetch short-lived ephemeral credentials from the Base44 backend
 * function `/api/functions/ice-servers` with a 1.5s timeout and safe STUN fallback.
 */
export function resolveIceServers(): Promise<RTCIceServer[]> {
  if (HAS_TURN || typeof fetch === 'undefined') {
    return Promise.resolve(VERIFIED_ICE_SERVERS);
  }
  if (!ephemeralIcePromise) {
    ephemeralIcePromise = (async () => {
      try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 1500) : null;
        const res = await fetch('/api/functions/ice-servers', {
          method: 'GET',
          signal: controller?.signal
        });
        if (timer) clearTimeout(timer);
        if (!res.ok) return VERIFIED_ICE_SERVERS;
        const body = (await res.json()) as { iceServers?: RTCIceServer[] };
        if (Array.isArray(body?.iceServers) && body.iceServers.length > 0) {
          return [...STUN, ...body.iceServers];
        }
      } catch {
        /* fallback to STUN */
      }
      return VERIFIED_ICE_SERVERS;
    })();
  }
  return ephemeralIcePromise;
}

/**
 * Host Manager for /game route (Laptop)
 * Creates and registers the room on PeerJS cloud (0.peerjs.com) and accepts incoming connections.
 */
export class GameHostNetwork {
  private peer: Peer | null = null;
  private connection: DataConnection | null = null;
  private onMessage: MessageHandler;
  private onStateChange: StateChangeHandler;
  private roomCode: string;
  private pingInterval: number | null = null;
  private pingSeq = 0;
  private isDestroyed = false;
  private startTimer: number | null = null;
  private idRetries = 0;
  private rttCollector = new RttCollector(60);

  private state: RoomConnectionState = {
    status: 'disconnected',
    roomId: null,
    pingMs: 0,
    packetsReceived: 0,
    lastPacketTime: 0
  };

  constructor(roomCode: string, onMessage: MessageHandler, onStateChange: StateChangeHandler) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.onMessage = onMessage;
    this.onStateChange = onStateChange;
  }

  public init() {
    this.isDestroyed = false;
    this.updateState({ status: 'connecting', roomId: this.roomCode, errorMessage: undefined });
    // Deferred one tick: React StrictMode (dev) mounts, unmounts and re-mounts
    // instantly. Registering twice with the same ID made the signaling server
    // reject the second registration ("unavailable-id"), so the room vanished
    // and the phone got "Couldn't reach that room".
    this.startTimer = window.setTimeout(() => {
      this.startTimer = null;
      if (!this.isDestroyed) this.register();
    }, 60);
  }

  private register() {
    resolveIceServers().then((iceServers) => {
      if (this.isDestroyed) return;
      const hostPeerId = derivePeerId(this.roomCode);
      const turnActive = iceServers.length > STUN.length;
      console.log(`[WebRTC Host] Attempting registration on signaling server with Peer ID: "${hostPeerId}" (Room: ${this.roomCode})`);

      this.peer = new Peer(hostPeerId, {
        debug: 2,
        config: {
          iceServers
        }
      });

      this.peer.on('open', (id) => {
        if (this.isDestroyed) return;
        this.idRetries = 0;
        console.log(`[WebRTC Host] SUCCESS: Host Peer ID "${id}" is live and registered on signaling server. TURN relay: ${turnActive ? 'on' : 'off'}`);
        this.updateState({ status: 'connecting', roomId: this.roomCode, errorMessage: undefined });
      });

    this.peer.on('connection', (conn) => {
      if (this.isDestroyed) {
        conn.close();
        return;
      }
      console.log(`[WebRTC Host] INCOMING connection request from Controller Peer: "${conn.peer}"`);

      // Close previous stale connection if present
      if (this.connection) {
        try {
          this.connection.close();
        } catch {
          /* safe ignore */
        }
      }

      this.connection = conn;
      this.setupConnection(conn);
    });

    this.peer.on('error', (err: any) => {
      if (this.isDestroyed) return;
      console.error(`[WebRTC Host] Peer Error [${err?.type}]:`, err?.message);

      if (err?.type === 'unavailable-id' && this.idRetries < 6) {
        // a just-closed session still holds the ID on the server for a moment: retry
        this.idRetries++;
        console.warn(`[WebRTC Host] Room ID busy, retrying registration (${this.idRetries}/6)...`);
        try {
          this.peer?.destroy();
        } catch {
          /* ignore */
        }
        this.peer = null;
        this.startTimer = window.setTimeout(() => {
          this.startTimer = null;
          if (!this.isDestroyed) this.register();
        }, 1500);
        return;
      }
      if (err?.type === 'unavailable-id') {
        this.updateState({
          status: 'error',
          errorMessage: `Room ID "${this.roomCode}" is currently locked by a previous session on the signaling server. Reload to acquire a fresh room.`
        });
      } else if (err?.type === 'network' || err?.type === 'server-error') {
        this.updateState({
          status: 'error',
          errorMessage: 'Unable to reach the PeerJS signaling server. Verify internet connection.'
        });
      } else {
        this.updateState({
          status: 'error',
          errorMessage: err?.message || 'Signaling error occurred'
        });
      }
    });

    this.peer.on('disconnected', () => {
      if (this.isDestroyed) return;
      console.warn('[WebRTC Host] Disconnected from signaling server. Attempting reconnect...');
      this.updateState({ status: 'reconnecting' });
      try {
        this.peer?.reconnect();
      } catch (e) {
        console.error('[WebRTC Host] Reconnect failed:', e);
      }
    });
    });
  }

  private setupConnection(conn: DataConnection) {
    const pc = conn.peerConnection;
    if (pc) {
      pc.oniceconnectionstatechange = () => {
        console.log(`[WebRTC Host] ICE Connection State: "${pc.iceConnectionState}"`);
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          console.log('[WebRTC Host] WebRTC P2P link established.');
          this.logActiveCandidatePair(pc);
        } else if (pc.iceConnectionState === 'failed') {
          console.warn('[WebRTC Host] ICE negotiation failed. Attempting ICE restart...');
          if (pc.restartIce) pc.restartIce();
        }
      };

      pc.addEventListener('icecandidate', (e) => {
        if (e.candidate) {
          console.log(`[WebRTC Host] Gathered ICE candidate: type=${e.candidate.type}, protocol=${e.candidate.protocol}${e.candidate.type === 'relay' ? ' [TURN RELAY ACTIVE]' : ''}`);
        }
      });

      pc.onconnectionstatechange = () => {
        console.log(`[WebRTC Host] Connection State: "${pc.connectionState}"`);
      };
    }

    conn.on('open', () => {
      if (this.isDestroyed) return;
      console.log(`[WebRTC Host] DataChannel OPENED with phone controller "${conn.peer}".`);
      this.updateState({ status: 'connected', errorMessage: undefined });
      this.startPingLoop();
    });

    conn.on('data', (rawData) => {
      const packet = rawData as NetworkPacket;
      this.state.packetsReceived++;
      this.state.lastPacketTime = Date.now();

      // Handle pong from phone
      if ('type' in packet && packet.type === 'pong') {
        const rtt = Math.max(1, Date.now() - packet.timestamp);
        const metrics = this.rttCollector.record(rtt);
        this.updateState({ pingMs: rtt, rttMetrics: metrics });
        return;
      }

      this.onMessage(packet);
    });

    conn.on('close', () => {
      console.log('[WebRTC Host] Controller DataChannel closed.');
      this.stopPingLoop();
    this.rttCollector.reset();
      this.connection = null;
      if (!this.isDestroyed) {
        this.updateState({ status: 'connecting', pingMs: 0 });
      }
    });

    conn.on('error', (err) => {
      console.error('[WebRTC Host] DataChannel Error:', err);
      if (!this.isDestroyed) {
        this.updateState({ status: 'error', errorMessage: err?.message || 'DataChannel error' });
      }
    });
  }

  private async logActiveCandidatePair(pc: RTCPeerConnection) {
    try {
      const stats = await pc.getStats();
      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && (report.state === 'succeeded' || report.nominated)) {
          const local = stats.get(report.localCandidateId);
          const remote = stats.get(report.remoteCandidateId);
          const isRelay = local?.candidateType === 'relay' || remote?.candidateType === 'relay';
          console.log(`[WebRTC Host] Active Candidate Pair: Local=[${local?.candidateType} ${local?.protocol}] <--> Remote=[${remote?.candidateType} ${remote?.protocol}] (TURN Relay in use: ${isRelay ? 'YES' : 'NO (direct)'})`);
        }
      });
    } catch {
      /* safe ignore */
    }
  }

  private startPingLoop() {
    this.stopPingLoop();
    this.rttCollector.reset();
    this.pingInterval = window.setInterval(() => {
      if (this.connection && this.connection.open) {
        this.pingSeq++;
        this.connection.send({
          type: 'ping',
          seq: this.pingSeq,
          timestamp: Date.now()
        });
      }
    }, 1000);
  }

  private stopPingLoop() {
    if (this.pingInterval !== null) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private updateState(partial: Partial<RoomConnectionState>) {
    this.state = { ...this.state, ...partial };
    this.onStateChange({ ...this.state });
  }

  public destroy() {
    this.isDestroyed = true;
    if (this.startTimer !== null) {
      clearTimeout(this.startTimer);
      this.startTimer = null;
    }
    this.stopPingLoop();
    this.rttCollector.reset();
    if (this.connection) {
      try {
        this.connection.close();
      } catch {
        /* safe ignore */
      }
      this.connection = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        /* safe ignore */
      }
      this.peer = null;
    }
    this.updateState({ status: 'disconnected', roomId: null });
  }
}

/**
 * Controller Client Manager for /controller route (Android)
 * Connects to the host peer via room code over WebRTC DataChannel.
 */
export class ControllerNetwork {
  private peer: Peer | null = null;
  private connection: DataConnection | null = null;
  private onStateChange: StateChangeHandler;
  private roomCode: string;
  private watchdogTimer: number | null = null;
  private isDestroyed = false;
  private attempts = 0;

  private state: RoomConnectionState = {
    status: 'disconnected',
    roomId: null,
    pingMs: 0,
    packetsReceived: 0,
    lastPacketTime: 0
  };

  constructor(roomCode: string, onStateChange: StateChangeHandler) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.onStateChange = onStateChange;
  }

  public connect() {
    this.isDestroyed = false;
    this.updateState({ status: 'connecting', roomId: this.roomCode, errorMessage: undefined });

    console.log(`[WebRTC Controller] Initializing client peer to connect to room: "${this.roomCode}"`);

    resolveIceServers().then((iceServers) => {
      if (this.isDestroyed) return;
      this.peer = new Peer({
        debug: 2,
        config: {
          iceServers
        }
      });

    this.peer.on('open', (clientId) => {
      if (this.isDestroyed) return;
      const hostPeerId = derivePeerId(this.roomCode);
      console.log(`[WebRTC Controller] Registered with signaling server (Client ID: "${clientId}"). Connecting to Host ID: "${hostPeerId}"...`);

      const conn = this.peer!.connect(hostPeerId, {
        reliable: true,
        serialization: 'json'
      });

      this.setupConnection(conn);
      this.startWatchdog(conn);
    });

    this.peer.on('error', (err: any) => {
      if (this.isDestroyed) return;
      console.error(`[WebRTC Controller] Peer Error [${err?.type}]:`, err?.message);
      this.stopWatchdog();

      if (err?.type === 'peer-unavailable' && this.attempts < 3) {
        // the laptop may still be (re)registering the room — try again shortly
        this.attempts++;
        console.warn(`[WebRTC Controller] Room not found yet, retry ${this.attempts}/3...`);
        window.setTimeout(() => {
          if (this.isDestroyed || !this.peer || this.peer.destroyed) return;
          const conn = this.peer.connect(derivePeerId(this.roomCode), { reliable: true, serialization: 'json' });
          this.setupConnection(conn);
          this.startWatchdog(conn);
        }, 2000);
        return;
      }
      if (err?.type === 'peer-unavailable') {
        this.updateState({
          status: 'error',
          errorMessage: `Room "${this.roomCode}" was not found on the signaling server. Verify the room code on your laptop screen.`
        });
      } else if (err?.type === 'network' || err?.type === 'server-error') {
        this.updateState({
          status: 'error',
          errorMessage: 'Unable to reach the PeerJS signaling server. Check your phone internet connection.'
        });
      } else {
        this.updateState({
          status: 'error',
          errorMessage: err?.message || 'Connection error occurred'
        });
      }
    });

    this.peer.on('disconnected', () => {
      if (this.isDestroyed) return;
      console.warn('[WebRTC Controller] Disconnected from signaling server.');
      try {
        this.peer?.reconnect();
      } catch {
        /* safe ignore */
      }
    });
    });
  }

  private setupConnection(conn: DataConnection) {
    this.connection = conn;

    const pc = conn.peerConnection;
    if (pc) {
      pc.oniceconnectionstatechange = () => {
        console.log(`[WebRTC Controller] ICE Connection State: "${pc.iceConnectionState}"`);
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          console.log('[WebRTC Controller] WebRTC P2P link established.');
          this.logActiveCandidatePair(pc);
        } else if (pc.iceConnectionState === 'failed') {
          console.warn('[WebRTC Controller] ICE negotiation failed. Attempting ICE restart...');
          if (pc.restartIce) pc.restartIce();
        }
      };

      pc.addEventListener('icecandidate', (e) => {
        if (e.candidate) {
          console.log(`[WebRTC Controller] Gathered ICE candidate: type=${e.candidate.type}, protocol=${e.candidate.protocol}${e.candidate.type === 'relay' ? ' [TURN RELAY ACTIVE]' : ''}`);
        }
      });

      pc.onconnectionstatechange = () => {
        console.log(`[WebRTC Controller] Connection State: "${pc.connectionState}"`);
      };
    }

    conn.on('open', () => {
      if (this.isDestroyed) return;
      this.stopWatchdog();
      console.log(`[WebRTC Controller] SUCCESS: DataChannel OPENED to host room "${this.roomCode}".`);
      this.updateState({ status: 'connected', errorMessage: undefined });
    });

    conn.on('data', (rawData) => {
      const packet = rawData as NetworkPacket;
      if ('type' in packet && packet.type === 'ping') {
        if (conn.open) {
          conn.send({
            type: 'pong',
            seq: packet.seq,
            timestamp: packet.timestamp
          });
        }
      }
    });

    conn.on('close', () => {
      console.log('[WebRTC Controller] DataChannel closed.');
      this.stopWatchdog();
      if (!this.isDestroyed) {
        this.updateState({ status: 'disconnected', pingMs: 0 });
      }
    });

    conn.on('error', (err) => {
      console.error('[WebRTC Controller] DataChannel Error:', err);
      this.stopWatchdog();
      if (!this.isDestroyed) {
        this.updateState({ status: 'error', errorMessage: err?.message || 'DataChannel error' });
      }
    });
  }

  private startWatchdog(conn: DataConnection) {
    this.stopWatchdog();
    // 9-second connection watchdog: detects signaling/ICE stalls and provides exact diagnostics
    this.watchdogTimer = window.setTimeout(() => {
      if (!this.isDestroyed && (!conn.open || this.state.status !== 'connected')) {
        const iceState = conn.peerConnection?.iceConnectionState;
        console.warn(`[WebRTC Controller] Connection timed out after 9s. ICE State: "${iceState}"`);

        if (iceState === 'checking' || iceState === 'failed') {
          this.updateState({
            status: 'error',
            errorMessage: HAS_TURN
              ? 'Connection timed out. Check that both devices have internet access and try again.'
              : 'Your network blocked the direct link (no relay configured). Add the free TURN relay — see README "Phone pairing".'
          });
        } else {
          this.updateState({
            status: 'error',
            errorMessage: `Room "${this.roomCode}" did not respond. Check that the laptop game is open and active.`
          });
        }
      }
    }, 9000);
  }

  private stopWatchdog() {
    if (this.watchdogTimer !== null) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private async logActiveCandidatePair(pc: RTCPeerConnection) {
    try {
      const stats = await pc.getStats();
      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && (report.state === 'succeeded' || report.nominated)) {
          const local = stats.get(report.localCandidateId);
          const remote = stats.get(report.remoteCandidateId);
          const isRelay = local?.candidateType === 'relay' || remote?.candidateType === 'relay';
          console.log(`[WebRTC Controller] Active Candidate Pair: Local=[${local?.candidateType} ${local?.protocol}] <--> Remote=[${remote?.candidateType} ${remote?.protocol}] (TURN Relay in use: ${isRelay ? 'YES' : 'NO (direct)'})`);
        }
      });
    } catch {
      /* safe ignore */
    }
  }

  public sendInput(input: ControllerInput): boolean {
    if (this.connection && this.connection.open) {
      try {
        const dc = (this.connection as any).dataChannel as RTCDataChannel | undefined;
        // Congestion guard: If SCTP send queue has backlog (> 1024 bytes), drop intermediate
        // frame to prevent bufferbloat and guarantee latest-input-wins responsiveness over mobile networks
        if (dc && typeof dc.bufferedAmount === 'number' && dc.bufferedAmount > 1024) {
          return false;
        }
        this.connection.send(input);
        return true;
      } catch (err) {
        console.error('[WebRTC Controller] Error sending input:', err);
        return false;
      }
    }
    return false;
  }

  private updateState(partial: Partial<RoomConnectionState>) {
    this.state = { ...this.state, ...partial };
    this.onStateChange({ ...this.state });
  }

  public destroy() {
    this.isDestroyed = true;
    this.stopWatchdog();
    if (this.connection) {
      try {
        this.connection.close();
      } catch {
        /* safe ignore */
      }
      this.connection = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        /* safe ignore */
      }
      this.peer = null;
    }
    this.updateState({ status: 'disconnected', roomId: null });
  }
}
