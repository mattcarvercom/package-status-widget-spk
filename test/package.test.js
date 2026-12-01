'use strict';
// Checks that need no DSM: the config names what the script defines, and the logic behaves against sample Package Center data.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const APP = path.join(__dirname, '..', 'recipe', 'spk', 'package-status-widget', 'src', 'app');
const read = (f) => fs.readFileSync(path.join(APP, f), 'utf8');

function load() {
  const defs = {}, ctx = { Ext: { define: (n, c) => { defs[n] = c; }, apply: Object.assign, emptyFn() {} }, SYNO: { SDS: { _SystemTray: { Component: function () {} } } } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(read('package-widget.js'), ctx);
  return { PW: ctx.PackageWidget, defs };
}
const pkg = (id, status, name = id, version = '1.0') => ({ id, name, version, additional: { status } });
const ids = (rows) => JSON.stringify(rows.map((r) => r.id));
const LIST = [pkg('Tailscale', 'stop', 'Tailscale'), pkg('FileStation', 'running', 'File Station'), pkg('wetty', 'stop', 'wetty'), pkg('Broken', 'broken', 'Broken one'), pkg('SMB', 'running', 'SMB')];

test('the config registers a widget whose class the script defines, depending on the widget host and opening Package Center', () => {
  const cfg = JSON.parse(read('config'))['package-widget.js'], { defs } = load();
  for (const id of Object.keys(cfg)) { assert.equal(cfg[id].type, 'widget'); assert.ok(defs[id], id + ' is defined'); assert.ok(cfg[id].depend.includes('SYNO.SDS._Widget.GridPanel')); }
  assert.equal(cfg['SYNO.SDS.PackageWidget.Widget'].appInstance, 'SYNO.SDS.PkgManApp.Instance');
});

test('classification: running, stopped, and anything else is a problem', () => {
  const { PW } = load();
  assert.equal(PW.classify(pkg('a', 'running')), 'running'); assert.equal(PW.classify(pkg('a', 'stop')), 'stopped'); assert.equal(PW.classify(pkg('a', 'STOPPED')), 'stopped');
  assert.equal(PW.classify(pkg('a', 'broken')), 'problem'); assert.equal(PW.classify({ id: 'a' }), 'problem', 'no status is not a pass'); assert.equal(PW.classify(undefined), 'problem');
  assert.equal(PW.label(pkg('a', 'stop')), 'stopped'); assert.equal(PW.label(pkg('a', 'Broken')), 'broken'); assert.equal(PW.label({ id: 'a' }), 'problem');
});

test('summary: only what is not running is listed, problems before stopped, then by name', () => {
  const { PW } = load(), s = PW.summarize(LIST);
  assert.equal(s.total, 5); assert.equal(s.running, 2); assert.equal(s.stopped, 2); assert.equal(s.problems, 1); assert.equal(s.tone, 'bad');
  assert.equal(ids(s.rows), JSON.stringify(['Broken', 'Tailscale', 'wetty']), 'running packages are never rows');
  assert.equal(PW.headline(s), '1 with a problem, 2 stopped');
  assert.equal(PW.headline(PW.summarize([pkg('a', 'stop'), pkg('b', 'stop')])), '2 stopped'); assert.equal(PW.summarize([pkg('a', 'stop')]).tone, 'warn');
  const ok = PW.summarize([pkg('a', 'running'), pkg('b', 'running')]); assert.equal(PW.headline(ok), 'All 2 running'); assert.equal(ok.tone, 'ok'); assert.equal(ok.rows.length, 0);
  assert.equal(PW.headline(PW.summarize([])), 'No packages'); assert.equal(PW.summarize(undefined).total, 0);
  assert.equal(PW.summarize([{ name: 'no id' }, null, pkg('a', 'running')]).total, 1, 'junk entries are skipped');
});

test('at most five rows, and the rest are still counted', () => {
  const { PW } = load(), many = 'abcdefgh'.split('').map((n) => pkg(n, 'stop'));
  const s = PW.summarize(many); assert.equal(s.rows.length, 5); assert.equal(s.stopped, 8); assert.equal(PW.headline(s), '8 stopped');
});

test('mute: not counted and not alerting, but still listed dimmed when stopped; hide: gone entirely; hiding wins', () => {
  const { PW } = load();
  const m = PW.summarize(LIST, { muted: ['Tailscale', 'wetty', 'Broken'] });
  assert.equal(m.tone, 'ok'); assert.equal(PW.headline(m), 'All 2 running'); assert.equal(m.attention.length, 0);
  assert.equal(ids(m.rows), JSON.stringify(['Broken', 'Tailscale', 'wetty']), 'muted stopped ones are still listed'); assert.ok(m.rows.every((r) => r.muted));
  assert.equal(PW.summarize(LIST, { muted: ['FileStation'] }).rows.length, 3, 'muting a running package changes nothing on the card');
  const mixed = PW.summarize(LIST, { muted: ['Tailscale'] }); assert.equal(ids(mixed.rows), JSON.stringify(['Broken', 'wetty', 'Tailscale']), 'real alerts first, muted ones after');
  const h = PW.summarize(LIST, { hidden: ['Tailscale', 'wetty', 'Broken'] }); assert.equal(h.rows.length, 0); assert.equal(PW.headline(h), 'All 2 running'); assert.equal(h.names.length, 5, 'the settings list still has every package');
  const both = PW.prefs({ muted: ['a', 'b'], hidden: ['b'] }); assert.equal(JSON.stringify(both.muted), JSON.stringify(['a']));
  assert.equal(PW.prefs(null).muted.length, 0); assert.equal(PW.prefs({ muted: 'x', hidden: [1, 'ok'] }).hidden[0], 'ok');
});

test('the collapsed card says who in one line, and the open card has a calm message when nothing is stopped', () => {
  const { PW } = load(), s = PW.summarize(LIST);
  assert.equal(PW.compact(s), '1 with a problem, 2 stopped: Broken one, Tailscale, wetty'); assert.equal(PW.compact(PW.summarize([pkg('a', 'running')])), 'All 1 running');
  assert.match(PW.render(s, true), /Broken one, Tailscale, wetty/); assert.doesNotMatch(PW.render(s, true), /height:22px/, 'no rows when collapsed');
  assert.match(PW.render(PW.summarize([pkg('a', 'running')]), false), /Nothing is stopped/);
  assert.match(PW.render(s, false), /data-act="settings"/); assert.match(PW.render(s, true), /data-act="settings"/);
  assert.match(PW.render(null, false, 'Package Center is not available'), /not available/);
});

test('drawing: names are escaped, rows carry hover text with status and version, the gear says Customize Widget', () => {
  const { PW } = load(), s = PW.summarize([pkg('x', 'stop', '<img src=x onerror=1>', '2.1-9')]);
  const html = PW.render(s, false);
  assert.doesNotMatch(html, /<img/); assert.match(html, /&lt;img/); assert.match(html, /ext:qtip="&lt;img src=x onerror=1&gt; - stopped - 2.1-9"/);
  assert.match(html, /ext:qtip="Customize Widget"/); assert.match(html, /ext:qtip="Open Package Center"/);
  const q = PW.render(PW.summarize([pkg('x', 'stop', 'Qui')], { muted: ['x'] }), false); assert.match(q, /opacity:\.55/); assert.match(q, /stopped, muted/);
  assert.equal((PW.render(PW.summarize([pkg('a', 'running')]), false).match(/height:22px/g) || []).length, 0);
});

test('settings: a table with Package, Mute and Hide, sticky header, hover text; read back; hide unticks mute', () => {
  const { PW } = load(), names = PW.summarize(LIST).names;
  const html = PW.settingsHtml(names, { muted: ['wetty'], hidden: ['SMB'] });
  assert.match(html, /data-mute="wetty" checked/); assert.match(html, /data-hide="SMB" checked/); assert.match(html, /data-hide="Tailscale"><\/td>/);
  assert.match(html, /<th title="Mute:/); assert.match(html, /<th title="Hide:/); assert.match(html, /th\{position:sticky;top:0/); assert.doesNotMatch(html, /data-pin|Sort|Pin/);
  assert.doesNotMatch(PW.settingsHtml([{ id: 'x', name: '<b>' }], null), /data-mute="x"><\/td><td>[^]*<b>/); assert.match(PW.settingsHtml([{ id: 'x', name: '<b>' }], null), /&lt;b&gt;/);
  const fake = (sel) => ({ 'input[data-mute]:checked': [{ getAttribute: () => 'a' }, { getAttribute: () => 'b' }], 'input[data-hide]:checked': [{ getAttribute: () => 'b' }] }[sel] || []);
  const r = PW.readSettings({ querySelectorAll: fake }); assert.equal(JSON.stringify(r.muted), JSON.stringify(['a'])); assert.equal(JSON.stringify(r.hidden), JSON.stringify(['b']));
});

test('only Package Center is read, once a minute; nothing is fetched from outside DSM; nothing is started or stopped; no service', () => {
  const js = read('package-widget.js'), { defs } = load();
  assert.doesNotMatch(js, /https?:\/\/|cdn\./i); assert.match(js, /\/webapi\/entry\.cgi/); assert.match(js, /api\("SYNO\.Core\.Package", "list"/); assert.match(js, /api\("SYNO\.Core\.Package\.Server", "list"/);
  assert.doesNotMatch(js, /Package\.Control|method: "(start|stop)"/, 'read-only');
  assert.equal(defs['SYNO.SDS.PackageWidget.Widget'].POLL, 60000);
  assert.match(fs.readFileSync(path.join(APP, '..', '..', 'Makefile'), 'utf8'), /STARTABLE = no/);
});

test('package updates: what Package Center\'s sources offer, newer than installed, noted in blue and listed by name without changing the status color', () => {
  const { PW } = load(), J = JSON.stringify;
  assert.ok(PW.newer('5.0.45-0', '5.0.44-0')); assert.ok(PW.newer('5.0.10-0', '5.0.9-0')); assert.ok(PW.newer('1.2.0-5', '1.2.0-4')); assert.ok(PW.newer('2.0', '1.9.9-999'));
  assert.ok(!PW.newer('5.0.44-0', '5.0.44-0')); assert.ok(!PW.newer('5.0.43-9', '5.0.44-0')); assert.ok(!PW.newer('weird', '1.0')); assert.ok(!PW.newer('1.0', undefined));
  assert.equal(J(PW.offered([{ id: 'a', version: '1.0-1' }, { id: 'a', version: '1.1-1' }, { id: 'b', version: '2.0-1' }, { id: 'a', version: '1.0-9' }, null, { id: 'c' }])), J({ a: '1.1-1', b: '2.0-1' }), 'the newest of every source');
  const list = [pkg('arc-control', 'running', 'Arc Control', '5.0.44-0'), pkg('FileStation', 'running', 'File Station', '1.4.4-2221'), pkg('wetty', 'running', 'WeTTY', '4.2.1-2'), pkg('Tailscale', 'stop', 'Tailscale', '1.58.2-7')];
  const offered = { 'arc-control': '5.0.45-0', FileStation: '1.4.4-2221', Tailscale: '1.60-1' };
  const s = PW.summarize(list.slice(0, 3), undefined, offered);
  assert.equal(s.updates, 1); assert.equal(s.tone, 'ok', 'an update is not a problem'); assert.equal(PW.headline(s), 'All 3 running'); assert.equal(PW.updateText(s), '↑ 1 update');
  assert.equal(s.rows.length, 1); assert.equal(s.rows[0].id, 'arc-control'); assert.equal(s.rows[0].update, '5.0.45-0');
  assert.match(PW.detail(s.rows[0]), /update available.*5\.0\.44-0 → 5\.0\.45-0/);
  const html = PW.render(s, false); assert.match(html, /↑ 1 update/); assert.match(html, /Arc Control/); assert.match(html, /5\.0\.44-0 → 5\.0\.45-0/); assert.ok(!html.includes('Nothing is stopped'));
  assert.equal(PW.compact(s), 'All 3 running'); assert.match(PW.render(s, true), /↑ 1 update/, 'the collapsed card carries the blue note too'); assert.ok(!PW.render(s, true).includes('Arc Control'), 'but not the names');
  assert.ok(PW.render(PW.summarize(list.slice(1, 3), undefined, offered), false).includes('Nothing is stopped'), 'no update, nothing stopped: the quiet card');
  const two = PW.summarize(list, undefined, { 'arc-control': '5.0.45-0', wetty: '4.3-1' }); assert.equal(two.updates, 2); assert.equal(PW.updateText(two), '↑ 2 updates');
  const stopped = PW.summarize(list, undefined, offered); assert.equal(stopped.tone, 'warn'); assert.equal(stopped.updates, 2); assert.equal(stopped.rows[0].id, 'Tailscale', 'stopped first'); assert.equal(stopped.rows[0].update, '1.60-1');
  assert.equal(PW.summarize(list.slice(0, 1), { muted: ['arc-control'] }, offered).updates, 0, 'muted is not counted'); assert.equal(PW.summarize(list.slice(0, 1), { hidden: ['arc-control'] }, offered).updates, 0, 'hidden is not counted');
  assert.equal(PW.summarize(list.slice(0, 1), undefined, undefined).updates, 0, 'no offer data: no updates and no error');
});
