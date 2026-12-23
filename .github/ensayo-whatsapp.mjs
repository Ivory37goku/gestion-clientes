import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const APP = 'com.ivory37.gestionclientes.prueba';
const abrir = () => adb('shell', 'am', 'start', '-n', APP + '/com.ivory37.gestionclientes.MainActivity');
let ws, n = 0; const waits = new Map();
async function conectar() {
  for (let i = 0; i < 40; i++) {
    try {
      const pid = adb('shell', 'pidof', APP);
      adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + pid);
      const [page] = await (await fetch('http://127.0.0.1:9222/json')).json();
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      ws.onmessage = e => { const m = JSON.parse(e.data); waits.get(m.id)?.(m); };
      return;
    } catch { await sleep(1500); }
  }
  throw new Error('No se pudo conectar con la pantalla');
}
const js = async f => {
  const id = ++n;
  const r = await new Promise(ok => { waits.set(id, ok); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(${f})()`, awaitPromise: true, returnByValue: true } })); });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 800));
  return r.result.result.value;
};
const hasta = async (nombre, f, ok = v => v) => {
  let v; for (let i = 0; i < 40; i++) { try { v = await js(f); if (ok(v)) { console.log('OK', nombre); return v; } } catch (e) { v = e.message; } await sleep(500); }
  throw new Error(nombre + ': ' + JSON.stringify(v));
};
const foto = nombre => fs.writeFileSync(nombre + '.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7 }));
const inbox = () => JSON.parse(localStorage.getItem('gestion_clientes_data_v1') || '{}').inbox?.filter(x => x.text) || [];

abrir(); await conectar();
await hasta('se abre la app', () => !!document.querySelector('[data-view="inbox"]'));
assert.equal(JSON.parse(await js(() => AndroidBridge.getWhatsAppState())).allowed, false);
await js(() => { const k = 'gestion_clientes_data_v1'; const e = { version: 1, company: { name: 'Prueba' } };
  for (const c of ['leads', 'clients', 'works', 'tasks', 'quotes', 'invoices', 'payments', 'expenses', 'events', 'documents', 'team', 'inbox']) e[c] = [];
  e.clients = [{ id: 'ana', name: 'Ana López', phone: '600111222' }]; localStorage.setItem(k, JSON.stringify(e)); location.reload(); });
await sleep(3000);
await hasta('sin permiso ofrece activar', () => { document.querySelector('.bottom-nav [data-view="inbox"]').click(); return !!document.querySelector('[data-action="inbox-phone-access"]'); });
adb('shell', 'cmd', 'notification', 'allow_listener', APP + '/com.ivory37.gestionclientes.WhatsAppNotifications');
adb('shell', 'am', 'start', '-n', 'com.whatsapp.w4b/.Falso'); await sleep(3000); abrir();
let m = await hasta('llegan los de Ana', inbox, v => v.length === 2);
assert.deepEqual(m.map(x => [x.contactId, x.text]), [['ana', 'Primero de 1'], ['ana', 'Segundo de 1']]);
const espera = JSON.parse(await js(() => AndroidBridge.getWhatsAppMessages()));
assert.deepEqual(espera.map(x => [x.phone, x.name, x.text]), [['+34 611 22 23 33', '', 'Primero de 2'], ['+34 611 22 23 33', '', 'Segundo de 2']]);
console.log('OK ignora grupo y llamada; el desconocido queda solo en el móvil');
foto('bandeja');
adb('shell', 'am', 'start', '-n', 'com.whatsapp.w4b/.Falso'); await sleep(3000); abrir(); await sleep(2000);
assert.equal((await js(inbox)).length, 2); console.log('OK no repite mensajes');
await js(() => [...document.querySelectorAll('.inbox-row')].find(x => x.textContent.includes('Ana')).click());
await js(() => { const i = document.querySelector('#inbox-text'); i.value = '¿Mañana a las 9? ñ €'; document.querySelector('[data-action="inbox-phone-send"]').click(); });
await hasta('queda como enviado', () => document.querySelector('.inbox-message.is-sent')?.textContent || '', v => v.includes('Enviado'));
await sleep(1500);
assert.match(adb('logcat', '-d', '-s', 'FALSO'), /RESPUESTA 1 ¿Mañana a las 9\? ñ €/); console.log('OK WhatsApp recibe la respuesta en el chat correcto');
assert.equal((await js(inbox)).length, 3); console.log('OK la respuesta propia no se duplica');
await js(() => { const i = document.querySelector('#inbox-text'); i.value = 'Segundo envío'; document.querySelector('[data-action="inbox-phone-send"]').click(); });
await hasta('segundo envío seguido', () => document.querySelectorAll('.inbox-message.is-sent').length, v => v === 2);
foto('chat');
assert.equal((adb('logcat', '-d', '-s', 'FALSO').match(/RESPUESTA/g) || []).length, 2);
adb('shell', 'am', 'start', '-n', 'com.whatsapp.w4b/.Falso', '--es', 'paso', 'quitar'); await sleep(2000); abrir();
await hasta('sin notificación vuelve a abrir WhatsApp', () => !!document.querySelector('.inbox-composer a[data-action="inbox-open-whatsapp"]'));
adb('shell', 'am', 'start', '-n', 'com.whatsapp.w4b/.Falso'); await sleep(2000);
adb('install', '-r', process.env.APK); abrir(); ws.close(); await conectar();
await hasta('sigue activo tras actualizar', () => { const s = JSON.parse(AndroidBridge.getWhatsAppState()); return s.allowed && s.canReply.length; }, v => v === 2);
adb('shell', 'cmd', 'notification', 'disallow_listener', APP + '/com.ivory37.gestionclientes.WhatsAppNotifications'); await sleep(1500);
await hasta('al quitar el permiso deja de leer', () => { const s = JSON.parse(AndroidBridge.getWhatsAppState()); return !s.allowed && !s.canReply.length; });
console.log('TODO OK'); process.exit(0);
