import makeSocket, { DisconnectReason, useMultiFileAuthState } from 'baileys';
import QRCode from 'qrcode';

export async function createWhatsApp(sessionPath) {
  const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
  let socket;
  let status = 'idle';
  let qr = '';
  let saved = Promise.resolve();
  const snapshot = () => ({ status, qr });

  function connect() {
    if (socket) return snapshot();
    status = 'connecting';
    const active = makeSocket({ auth: state, markOnlineOnConnect: false, syncFullHistory: false });
    socket = active;
    active.ev.on('creds.update', () => {
      saved = saved.catch(() => {}).then(saveCreds);
      void saved.catch(() => {
        status = 'error';
        active.end(new Error('No se pudo guardar la sesión'));
      });
    });
    active.ev.on('connection.update', async (update) => {
      if (socket !== active) return;
      if (update.qr) {
        const image = await QRCode.toDataURL(update.qr, { width: 320 });
        if (socket === active && status === 'connecting') qr = image;
      }
      if (update.connection === 'open') {
        qr = '';
        status = 'connected';
      }
      if (update.connection === 'close') {
        qr = '';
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
        status = 'error';
      }
    });
    return snapshot();
  }

  async function send(phone, text) {
    if (status !== 'connected' || !socket) return false;
    const active = socket;
    const [recipient] = await active.onWhatsApp(phone);
    if (!recipient?.exists || socket !== active || status !== 'connected') return false;
    return Boolean(await active.sendMessage(recipient.jid, { text }));
  }

  return { connect, snapshot, send };
}
