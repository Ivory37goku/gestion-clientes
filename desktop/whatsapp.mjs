import makeSocket, { DisconnectReason, useMultiFileAuthState } from 'baileys';
import QRCode from 'qrcode';
import { setTimeout as wait } from 'node:timers/promises';

export async function createWhatsApp(sessionPath, { onIncoming, reconnect = false } = {}) {
  const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
  let socket;
  let status = 'idle';
  let qr = '';
  let canPair = false;
  let pairing = false;
  let retry;
  let reconnectDelay = 1000;
  let saved = Promise.resolve();
  const snapshot = () => ({ status, qr });

  function connect() {
    if (socket) return snapshot();
    clearTimeout(retry);
    status = 'connecting';
    canPair = false;
    const active = makeSocket({ auth: state, markOnlineOnConnect: false, syncFullHistory: false });
    socket = active;
    active.ev.on('creds.update', () => {
      if (!state.creds.account && state.creds.pairingCode) return;
      saved = saved.catch(() => {}).then(saveCreds);
      void saved.catch(() => {
        status = 'error';
        active.end(new Error('No se pudo guardar la sesión'));
      });
    });
    active.ev.on('connection.update', async (update) => {
      if (socket !== active) return;
      if (update.qr) {
        canPair = true;
        const image = await QRCode.toDataURL(update.qr, { width: 320 });
        if (socket === active && status === 'connecting') qr = image;
      }
      if (update.connection === 'open') {
        qr = '';
        status = 'connected';
        reconnectDelay = 1000;
      }
      if (update.connection === 'close') {
        qr = '';
        canPair = false;
        const reason = update.lastDisconnect?.error?.output?.statusCode;
        if (reason === DisconnectReason.restartRequired) {
          try {
            await saved;
            socket = undefined;
            connect();
            return;
          } catch (_) {}
        }
        socket = undefined;
        if (!state.creds.account && state.creds.pairingCode) {
          delete state.creds.me;
          delete state.creds.pairingCode;
        }
        status = 'error';
        if (reconnect && state.creds.account && [
          DisconnectReason.connectionClosed, DisconnectReason.connectionLost, DisconnectReason.unavailableService
        ].includes(reason)) {
          retry = setTimeout(connect, reconnectDelay);
          reconnectDelay = Math.min(reconnectDelay * 2, 60000);
        }
      }
    });
    if (onIncoming) active.ev.on('messages.upsert', ({ type, messages }) => {
      if (type !== 'notify' || socket !== active) return;
      for (const { key, message, messageTimestamp } of messages) {
        if (key.fromMe || !key.id || !/@(s\.whatsapp\.net|lid)$/.test(key.remoteJid || '')) continue;
        const jid = [key.remoteJid, key.remoteJidAlt].find(value => /^\d+@s\.whatsapp\.net$/.test(value || ''));
        const body = message?.ephemeralMessage?.message || message;
        const text = body?.conversation || body?.extendedTextMessage?.text;
        if (jid && typeof text === 'string' && text.trim()) {
          try { onIncoming({ id: key.id, phone: jid.split('@')[0], text: text.slice(0, 4000), timestamp: Number(messageTimestamp) || Date.now() / 1000 }); }
          catch (_) { console.error('No se pudo guardar un mensaje entrante de WhatsApp.'); }
        }
      }
    });
    return snapshot();
  }

  async function pair(phone) {
    if (pairing || state.creds.account || status === 'connected') return null;
    pairing = true;
    try {
      connect();
      const active = socket;
      const deadline = Date.now() + 12000;
      while (socket === active && !canPair && Date.now() < deadline) await wait(100);
      if (socket !== active || !canPair || state.creds.account) return null;
      return await active.requestPairingCode(phone);
    } finally {
      pairing = false;
    }
  }

  async function send(phone, text) {
    if (status !== 'connected' || !socket) return false;
    const active = socket;
    const [recipient] = (await active.onWhatsApp(phone)) || [];
    if (!recipient?.exists || socket !== active || status !== 'connected') return false;
    return Boolean(await active.sendMessage(recipient.jid, { text }));
  }

  return { connect, snapshot, send, pair, resume: () => { if (state.creds.account) connect(); } };
}
