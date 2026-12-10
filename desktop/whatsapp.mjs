import makeSocket, { DisconnectReason, useMultiFileAuthState } from 'baileys';
import QRCode from 'qrcode';
import { setTimeout as wait } from 'node:timers/promises';

export async function createWhatsApp(sessionPath) {
  const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
  let socket;
  let status = 'idle';
  let qr = '';
  let canPair = false;
  let pairing = false;
  let saved = Promise.resolve();
  const snapshot = () => ({ status, qr });

  function connect() {
    if (socket) return snapshot();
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
    const [recipient] = await active.onWhatsApp(phone);
    if (!recipient?.exists || socket !== active || status !== 'connected') return false;
    return Boolean(await active.sendMessage(recipient.jid, { text }));
  }

  return { connect, snapshot, send, pair };
}
