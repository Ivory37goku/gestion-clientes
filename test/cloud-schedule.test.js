const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('El planificador evita duplicados y conserva la sincronización manual pendiente', () => {
  const events = {};
  const register = (name, fn) => {
    assert.equal(events[name], undefined);
    events[name] = fn;
  };
  const window = { addEventListener: register };
  const document = { addEventListener: register, hidden: true };
  const setInterval = (fn, ms) => register(ms, fn);
  vm.runInNewContext(fs.readFileSync('modules/nube.js', 'utf8'),
    { window, document, setInterval, navigator: { onLine: true } });
  const app = { cloudBusy: true, cloudAuth: {}, cloudSyncPendingForce: true };
  const cloud = window.GestionClientesModules.nube(app);
  cloud.startCloudSync();
  cloud.startCloudSync();
  events.online();
  assert.equal(app.cloudSyncPending, undefined);
  app.cloudUser = { id: 'local' };
  events[60000]();
  assert.equal(app.cloudSyncPending, undefined);
  document.hidden = false;
  events.visibilitychange();
  assert.equal(app.cloudSyncPending, true);
  assert.equal(app.cloudSyncPendingForce, true);
});
