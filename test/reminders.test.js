'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { reminderItems, remindersForDay, reminderPlan } = require('../core.js');

test('includes actionable deadlines and builds daily, appointment and installation reminders', () => {
  const data = {
    events: [{ id: 'visit', date: '2026-12-03', time: '10:30', kind: 'Visita de obra' }],
    works: [
      { id: 'install', status: 'Planificada', start: '2026-12-04', end: '2026-12-06' },
      { id: 'closed', status: 'Entregada', end: '2026-12-05' }
    ],
    quotes: [
      { id: 'draft', status: 'Borrador', date: '2026-12-01', sendBy: '2026-12-03' },
      { id: 'sent', status: 'Enviada', validUntil: '2026-12-07' }
    ],
    tasks: [{ id: 'task', category: 'Incidencia', due: '2026-12-01' }, { id: 'done', status: 'Hecha', due: '2026-12-02' }],
    leads: [{ id: 'lead', stage: 'Nuevo', nextDate: '2026-12-02' }],
    invoices: [{ id: 'invoice', status: 'Emitida', due: '2026-12-03', amount: 100 }, { id: 'paid', status: 'Pagada', due: '2026-12-03', amount: 100 }]
  };
  const now = new Date(2026, 11, 2, 8);
  const items = reminderItems(data, invoice => invoice.amount);
  assert.deepEqual(remindersForDay(items, '2026-12-02').map(item => item.id), ['task', 'lead']);
  const plan = reminderPlan(items, now, '09:15');
  assert.equal(plan.find(item => item.key === 'day:2026-12-02').at, +new Date(2026, 11, 2, 9, 15));
  assert.equal(plan.find(item => item.key.startsWith('event:visit:')).at, +new Date(2026, 11, 3, 9, 30));
  assert.equal(plan.find(item => item.key.startsWith('work:install:')).at, +new Date(2026, 11, 3, 18));
  assert.match(plan.find(item => item.key === 'day:2026-12-03').body, /Enviar presupuesto: 1/);
  assert.ok(remindersForDay(items, '2026-12-04').every(item => item.id !== 'visit'));
  assert.ok(items.every(item => !['closed', 'done', 'paid'].includes(item.id)));
  data.events[0].time = '12:00';
  data.quotes[0].status = 'Aceptada';
  const revised = reminderPlan(reminderItems(data, invoice => invoice.amount), now, '09:15');
  assert.equal(revised.find(item => item.key.startsWith('event:visit:')).at, +new Date(2026, 11, 3, 11));
  assert.ok(revised.every(item => !item.body.includes('Enviar presupuesto')));
});
