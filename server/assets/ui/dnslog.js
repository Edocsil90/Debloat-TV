// The Privacy tab's "Who the TV contacts": each name the TV and its apps look
// up (lib/dnslog.js), with a block per name. Read while the section is open.

let dnslogData = null;
let dnslogTimer = null;
const DNSLOG_POLL_MS = 5000;
const DNSLOG_SHOWN = 300;

function dnslogOpen() {
  const d = q('pv-dnslog');
  return !!d && d.open && !q('privpane').hidden;
}

async function loadDnslog() {
  clearTimeout(dnslogTimer);
  if (!dnslogOpen()) return;
  try {
    const r = await fetch(api('/api/dnslog'), { cache: 'no-store' });
    const d = await r.json();
    if (d && d.ok) { dnslogData = d; renderDnslog(); }
  } catch (e) { /* the next poll tries again */ }
  dnslogTimer = setTimeout(loadDnslog, DNSLOG_POLL_MS);
}

function dnslogAgo(at) {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return t('pv.dnslog.ago.seconds', '{n}s ago', { n: s });
  if (s < 3600) return t('pv.dnslog.ago.minutes', '{n} min ago', { n: Math.round(s / 60) });
  if (s < 86400) return t('pv.dnslog.ago.hours', '{n} h ago', { n: Math.round(s / 3600) });
  return t('pv.dnslog.ago.days', '{n} d ago', { n: Math.round(s / 86400) });
}

function dnslogAppName(id, titles) {
  if (id === 'system') return t('pv.dnslog.system', 'LG\'s software and web apps');
  return (titles && titles[id]) || id;
}

function renderDnslog() {
  const d = dnslogData;
  if (!d) return;
  const on = d.enabled;
  q('dl-switch').innerHTML = renderToggle({
    id: 'dl-toggle', cls: on ? 'good' : 'idle',
    label: on ? t('common.on', 'On') : t('common.off', 'Off'),
    onclick: 'setDnslogEnabled(' + (on ? 'false' : 'true') + ')'
  });
  let state;
  if (on && !d.active) state = t('pv.dnslog.notRunning', 'Switched on, but not logging: {error}', { error: d.error || '?' });
  else if (on) state = d.since
    ? t('pv.dnslog.since', 'Logging since {time}. Names not looked up for {n} days drop off.', { time: new Date(d.since).toLocaleString(), n: d.keepDays })
    : t('pv.dnslog.logging', 'Logging.');
  else state = t('pv.dnslog.offNote', 'Off: the TV looks names up as it always has. Blocks below only apply while it is on.');
  q('dl-state').textContent = state;
  q('dl-state').className = 'pv-sub' + (on && !d.active ? ' warn' : '');

  const filter = (q('dl-filter').value || '').trim().toLowerCase();
  const names = d.names.filter(function (n) {
    if (!filter) return true;
    if (n.name.indexOf(filter) !== -1) return true;
    return n.apps.some(function (a) { return dnslogAppName(a.id, d.titles).toLowerCase().indexOf(filter) !== -1; });
  });
  q('dl-count').textContent = names.length === d.names.length
    ? t('pv.dnslog.count', '{n} names', { n: d.names.length })
    : t('pv.dnslog.countOf', '{n} of {total} names', { n: names.length, total: d.names.length });

  if (!names.length) {
    q('dl-list').innerHTML = '<div class="sub">' + esc(d.names.length
      ? t('pv.dnslog.noMatch', 'No name matches.')
      : t('pv.dnslog.empty', 'Nothing logged yet.')) + '</div>';
  } else {
    q('dl-list').innerHTML = names.slice(0, DNSLOG_SHOWN).map(function (n) {
      const apps = n.apps.map(function (a) {
        return esc(dnslogAppName(a.id, d.titles)) + ' <span class="cnt">×' + a.count + '</span>';
      }).join(', ');
      const types = Object.keys(n.types || {}).join(' ');
      const reverse = n.name.indexOf('*.') === 0;
      let detail = apps + '<br>' + esc(t('pv.dnslog.seen', '{n} lookups, last {ago}', { n: n.count, ago: dnslogAgo(n.last) })) +
        (types ? ' <span class="k">' + esc(types) + '</span>' : '');
      if (reverse) detail += '<br>' + esc(t('pv.dnslog.reverse', 'Reverse lookups: which name an address on the network has.'));
      let pill;
      if (n.rule) {
        detail += '<br><span class="k">' + esc(t('pv.dnslog.blockedBy', 'Blocked by {rule}', { rule: n.rule })) + '</span>';
        pill = renderToggle({ cls: 'warn', label: t('pv.dnslog.unblock', 'Unblock'),
          attrs: 'data-unblock="' + esc(n.rule) + '"' });
      } else {
        pill = renderToggle({ cls: 'idle', label: t('pv.dnslog.block', 'Block'),
          attrs: 'data-block="' + esc(n.name) + '"' });
        if (!reverse && n.name.indexOf('.') !== -1) {
          pill += ' ' + renderToggle({ cls: 'idle', label: t('pv.dnslog.blockAll', 'Block with subdomains'),
            attrs: 'data-block="*.' + esc(n.name) + '"' });
        }
      }
      return pvRow('<span translate="no">' + esc(n.name) + '</span>', detail, '<div class="dl-acts">' + pill + '</div>');
    }).join('') + (names.length > DNSLOG_SHOWN
      ? '<div class="sub">' + esc(t('pv.dnslog.more', '{n} more: narrow the filter to see them.', { n: names.length - DNSLOG_SHOWN })) + '</div>'
      : '');
  }

  q('dl-blocked').innerHTML = d.blocked.length
    ? d.blocked.map(function (p) {
      return pvRow('<span translate="no">' + esc(p) + '</span>',
        esc(p.indexOf('*.') === 0
          ? t('pv.dnslog.ruleAll', 'This name and every name under it')
          : t('pv.dnslog.ruleOne', 'This name only')),
        renderToggle({ cls: 'warn', label: t('pv.dnslog.unblock', 'Unblock'), attrs: 'data-unblock="' + esc(p) + '"' }));
    }).join('')
    : '<div class="sub">' + esc(t('pv.dnslog.noBlocks', 'Nothing blocked here.')) + '</div>';
}

async function postDnslog(body) {
  q('dl-msg').textContent = '';
  try {
    const r = await fetch(api('/api/dnslog'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const d = await r.json().catch(function () { return {}; });
    if (!d.ok) q('dl-msg').textContent = d.error || t('pv.dnslog.failed', 'That did not work.');
  } catch (e) {
    q('dl-msg').textContent = t('pv.dnslog.failed', 'That did not work.');
  }
  loadDnslog();
}

function setDnslogEnabled(on) {
  if (q('dl-toggle')) q('dl-toggle').disabled = true;
  postDnslog({ enabled: on });
}

function clearDnslog() {
  if (!confirm(t('pv.dnslog.clearConfirm', 'Empty the record? What is blocked stays blocked.'))) return;
  postDnslog({ clear: true });
}

document.addEventListener('click', function (e) {
  const b = e.target.closest && e.target.closest('#pv-dnslog [data-block], #pv-dnslog [data-unblock]');
  if (!b) return;
  b.disabled = true;
  if (b.dataset.block) postDnslog({ block: b.dataset.block });
  else postDnslog({ unblock: b.dataset.unblock });
});

document.addEventListener('DOMContentLoaded', function () {
  const d = q('pv-dnslog');
  if (d) d.addEventListener('toggle', loadDnslog);
});
