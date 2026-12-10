const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { app, BrowserWindow, dialog, ipcMain, shell, Notification } = require('electron');

const APP_ID = 'com.ivory37.gestionclientes.desktop';
const APP_NAME = 'Gestión Clientes';
const APP_INTERNAL_NAME = 'GestionClientes';
const APP_DATA_DIR = 'Gestión Clientes';
const HOSTED_HOST = 'ivory37goku.github.io';
const HOSTED_PREFIX = '/gestion-clientes/';
const HOSTED_URL = 'https://' + HOSTED_HOST + HOSTED_PREFIX;

// Mantén el identificador que Electron añade al User-Agent en ASCII. Algunos
// servidores interpretan
// las cabeceras HTTP con UTF-8 estricto y rechazan la "ó" de "Gestión".
app.setName(APP_INTERNAL_NAME);
app.userAgentFallback = String(app.userAgentFallback || '').replace(/[^\x20-\x7E]/g, '?');
app.setAppUserModelId(APP_ID);

// Mantiene la carpeta de datos de usuario estable entre las actualizaciones.
app.setPath('userData', path.join(app.getPath('appData'), APP_DATA_DIR));

const appRoot = app.getAppPath();
const indexPath = path.resolve(appRoot, 'index.html');
const iconPath = process.platform === 'linux' ? path.resolve(appRoot, 'icon-512.png') : path.resolve(appRoot, 'desktop', 'assets', 'icon.ico');
const userDataPath = app.getPath('userData');
const storageShadowPath = path.join(userDataPath, 'web-storage-shadow.json');
const hostedBootstrapPath = path.join(userDataPath, 'hosted-app-enabled');
const localMode = process.argv.includes('--local-app');

function isHostedApp(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === HOSTED_HOST && url.pathname.startsWith(HOSTED_PREFIX);
  } catch (_) { return false; }
}

function isLocalApp(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'file:' && path.resolve(fileURLToPath(url)) === indexPath;
  } catch (_) { return false; }
}

function isTrustedAppDocument(value) { return isHostedApp(value) || isLocalApp(value); }

let whatsapp;
let sendingWhatsApp = false;
function isLocalMainFrame(event) {
  return event.senderFrame === event.sender.mainFrame && isTrustedAppDocument(event.senderFrame?.url);
}

function getWhatsApp() {
  if (!whatsapp) {
    whatsapp = import('./whatsapp.mjs').then(({ createWhatsApp }) =>
      createWhatsApp(path.join(userDataPath, 'whatsapp-session'))).catch(error => {
      whatsapp = undefined;
      throw error;
    });
  }
  return whatsapp;
}

ipcMain.handle('gestionclientes:whatsapp', async (event, connect) => {
  if (!isLocalMainFrame(event)) return null;
  if (connect) return (await getWhatsApp()).connect();
  if (!whatsapp) return { status: 'idle', qr: '' };
  const service = await whatsapp;
  return connect ? service.connect() : service.snapshot();
});

ipcMain.handle('gestionclientes:whatsapp-send', async (event, phone, message) => {
  if (!isLocalMainFrame(event) || !whatsapp || sendingWhatsApp ||
      typeof phone !== 'string' || !/^[1-9]\d{6,14}$/.test(phone) ||
      typeof message !== 'string' || !message.trim() || message.length > 4000) return false;
  sendingWhatsApp = true;
  try {
    const service = await whatsapp;
    if (service.snapshot().status !== 'connected') return false;
    const result = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: 'question',
      title: 'Enviar por WhatsApp',
      message: '¿Enviar a +' + phone + '?',
      detail: message,
      buttons: ['Cancelar', 'Enviar'],
      defaultId: 0,
      cancelId: 0
    });
    return result.response === 1 ? await service.send(phone, message) : null;
  } finally {
    sendingWhatsApp = false;
  }
});

const shadowKeys = new Set([
  'gestion_clientes_data_v1', 'gestion_clientes_data_v1_owner', 'gestion_clientes_data_v1_theme',
  'gestion_clientes_data_v1_reminders', 'gestion_clientes_data_v1_reminders_shown',
  'gestion_clientes_data_v1_sync_base', 'gestion_clientes_data_v1_replace_cloud_pending',
  'gestion_clientes_data_v1_cloud_at', 'gestion_clientes_inbox_v1'
]);

function sanitizeStorageShadow(raw) {
  if (typeof raw !== 'string' || raw.length > 12 * 1024 * 1024) return '';
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return '';
  return JSON.stringify(Object.fromEntries(Object.entries(saved).filter(([key, value]) =>
    typeof value === 'string' && (shadowKeys.has(key) || key.startsWith('gestion-clientes.quote-draft.')))));
}

function readStorageShadow() {
  try {
    const raw = fs.readFileSync(storageShadowPath, 'utf8');
    const sanitized = sanitizeStorageShadow(raw);
    if (sanitized && sanitized !== raw) void writeStorageShadow(sanitized);
    return sanitized;
  } catch (_) { return ''; }
}

let shadowQueue = Promise.resolve();
function writeStorageShadow(raw) {
  shadowQueue = shadowQueue.then(async () => {
    const snapshot = sanitizeStorageShadow(raw);
    if (!snapshot) return;
    await fsp.mkdir(userDataPath, { recursive: true });
    const tempPath = storageShadowPath + '.' + process.pid + '.tmp';
    await fsp.writeFile(tempPath, snapshot, 'utf8');
    await fsp.rename(tempPath, storageShadowPath);
  }).catch(() => {});
  return shadowQueue;
}

ipcMain.on('gestionclientes:read-storage-shadow', (event) => {
  event.returnValue = isTrustedAppDocument(event.senderFrame?.url || '') ? readStorageShadow() : '';
});

ipcMain.on('gestionclientes:write-storage-shadow', (event, raw) => {
  if (isTrustedAppDocument(event.senderFrame?.url || '')) void writeStorageShadow(raw);
});

ipcMain.handle('gestionclientes:show-reminder', (event, title, body) => {
  if (!isTrustedAppDocument(event.senderFrame?.url) || typeof title !== 'string' ||
      typeof body !== 'string' || title.length > 120 || body.length > 480 || !Notification.isSupported()) return false;
  const notice = new Notification({ title, body });
  notice.on('click', () => {
    const target = BrowserWindow.fromWebContents(event.sender);
    if (!target || target.isDestroyed()) return;
    if (target.isMinimized()) target.restore();
    target.show();
    if (isTrustedAppDocument(target.webContents.getURL())) {
      void target.webContents.executeJavaScript("window.__gcOpenReminders?.()").catch(() => {});
    }
  });
  notice.show();
  return true;
});

ipcMain.handle('gestionclientes:save-file', async (event, fileName, mimeType, encoded) => {
  if (!isTrustedAppDocument(event.senderFrame?.url || '') || typeof encoded !== 'string'
    || encoded.length > (12 * 1024 * 1024 * 4 / 3) + 16 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) return false;
  const mime = String(mimeType || '').split(';', 1)[0].trim().toLowerCase();
  if (!['application/json', 'text/csv', 'text/plain'].includes(mime)) return false;
  const safeName = String(fileName || 'backup.json').replace(/[\u0000-\u001f\\/:*?"<>|]/g, '_').trim().slice(0, 120) || 'backup.json';
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > 12 * 1024 * 1024) return false;
  const extension = mime === 'application/json' ? 'json' : mime === 'text/csv' ? 'csv' : 'sql';
  const defaultName = safeName.toLowerCase().endsWith('.' + extension) ? safeName : safeName + '.' + extension;
  const options = {
    title: 'Guardar archivo de Gestión Clientes',
    defaultPath: path.join(app.getPath('downloads'), defaultName),
    filters: [{ name: extension.toUpperCase() + ' (' + extension + ')', extensions: [extension] }]
  };
  try {
    const owner = BrowserWindow.fromWebContents(event.sender);
    const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return false;
    await fsp.writeFile(result.filePath, bytes);
    return true;
  } catch (_) { return false; }
});

function localAppUrl(forceRestore) {
  return pathToFileURL(indexPath).href + (forceRestore ? '?nativeRestore=1' : '');
}

function createWindow() {
  const window = new BrowserWindow({
    title: APP_NAME,
    width: 1440,
    height: 960,
    minWidth: 760,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0b1015',
    icon: iconPath,
    webPreferences: {
      preload: path.join(appRoot, 'desktop', 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });

  window.once('ready-to-show', () => window.show());

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url) && !isHostedApp(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, destination) => {
    if (isLocalApp(destination) || isHostedApp(destination)) return;
    event.preventDefault();
    if (/^https:\/\//i.test(destination)) void shell.openExternal(destination);
  });

  let localStateCaptured = fs.existsSync(hostedBootstrapPath);
  let hostedFallbackStarted = false;
  let localCaptureStarted = false;

  window.webContents.on('did-finish-load', async () => {
    if (localMode) return;
    const currentUrl = window.webContents.getURL();
    if (localStateCaptured || localCaptureStarted || !isLocalApp(currentUrl)) return;
    localCaptureStarted = true;
    try {
      const raw = await window.webContents.executeJavaScript(
        "JSON.stringify((function(){var s={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k)s[k]=localStorage.getItem(k)}return s})())"
      );
      await writeStorageShadow(raw);
      await fsp.mkdir(userDataPath, { recursive: true });
      await fsp.writeFile(hostedBootstrapPath, 'enabled', 'utf8');
      localStateCaptured = true;
      await window.loadURL(HOSTED_URL);
    } catch (_) {
      // Si la primera migración no puede terminar, conserva abierta la copia local.
      localCaptureStarted = false;
    }
  });

  window.webContents.on('did-fail-load', (_event, _code, _description, failedUrl, isMainFrame) => {
    if (!isMainFrame || !isHostedApp(failedUrl) || hostedFallbackStarted) return;
    hostedFallbackStarted = true;
    void window.loadURL(localAppUrl(true));
  });

  if (localMode) window.loadURL(localAppUrl(false));
  else if (localStateCaptured) window.loadURL(HOSTED_URL);
  else window.loadURL(localAppUrl(false));
  return window;
}

app.whenReady().then(() => {
  const relayToken = process.env.GC_WHATSAPP_RELAY_TOKEN;
  if (relayToken && /^[A-Za-z0-9_-]{32,128}$/.test(relayToken)) {
    const { startWhatsAppRelay } = require('./whatsapp-relay.cjs');
    startWhatsAppRelay(relayToken, 47125, getWhatsApp).on('error', () => {
      console.error('No se pudo abrir el puerto local 47125 para WhatsApp.');
    });
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
