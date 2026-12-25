// Pairing this device from the TV's QR code (/?pair=<code>), and the list of paired devices on the Server tab.

const pairCode = (() => {
  const s = new URLSearchParams(location.search);
  const code = s.get('pair');
  if (code === null) return '';
  // It works once, so it has no place in the address bar or the history.
  s.delete('pair');
  history.replaceState(history.state, '', location.pathname + (s.toString() ? '?' + s : '') + location.hash);
  return code;
})();

async function pairPost(path, body) {
  const r = await fetch(api(path), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store'
  });
  return r.json();
}

function pairShow(text, number) {
  q('pairpop').hidden = false;
  q('pair-text').textContent = text;
  q('pair-number').textContent = number || '';
  q('pair-number').hidden = !number;
  q('pair-close').hidden = !!number;
}

function pairOver() {
  pairShow(t('pair.over', 'This code has expired or was already used. Show a new one on the TV and scan it again.'));
}

// The page starts again with its own token, as if it had always had it.
function pairDone(newToken) {
  try { localStorage.setItem('tvweb_k', newToken); } catch (e) {
    return location.replace('/?k=' + encodeURIComponent(newToken));
  }
  location.reload();
}

/*
 * Asked every second until the TV answers. The server ends it after two
 * minutes, and a phone that lost its Wi-Fi for a moment carries on.
 */
async function pairWait(claim) {
  let d = null;
  try { d = await pairPost('/api/pair/collect', { claim }); } catch (e) { /* tried again below */ }
  if (d && d.state === 'allowed') return pairDone(d.token);
  if (d && d.state === 'refused') return pairShow(t('pair.refused', 'This device was refused on the TV.'));
  if (d && !d.ok) return pairOver();
  setTimeout(() => pairWait(claim), 1000);
}

async function pairThisDevice() {
  if (!pairCode) return;
  let d;
  try { d = await pairPost('/api/pair/claim', { code: pairCode }); } catch (e) { return pairShow(e.message); }
  if (!d.ok) return pairOver();
  pairShow(t('pair.check', 'The TV should show this number. If it does, press OK on the remote to let this device in.'), d.number);
  pairWait(d.claim);
}
pairThisDevice();

// ---- the Server tab's list ----

const pairedDay = ms => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function renderDevices(d) {
  q('devices-row').hidden = !d.needed;
  q('devices-none').hidden = d.devices.length > 0;
  q('devices-list').innerHTML = d.devices.map(x =>
    `<div class="ssh-key"><div class="ssh-k"><div><span translate="no">${esc(x.name)}</span>${x.current ? '<span class="dev-current">' + esc(t('server.devices.current', 'This device')) + '</span>' : ''}</div>` +
    `<div class="ssh-print">${esc(t('server.devices.when', 'Paired {paired}, last used {seen}', { paired: pairedDay(x.paired), seen: pairedDay(x.seen) }))}</div></div>` +
    `<button type="button" class="link-btn" data-device="${esc(x.id)}">${esc(t('common.remove', 'Remove'))}</button></div>`
  ).join('');
  for (const b of q('devices-list').querySelectorAll('button')) {
    b.onclick = () => removeDevice(d.devices.find(x => x.id === b.dataset.device));
  }
}

function devicesMessage(text) {
  q('devices-msg').textContent = text;
  q('devices-msg').hidden = !text;
}

async function devicesRequest(body) {
  const r = await fetch(api('/api/devices'), body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : { cache: 'no-store' });
  const d = await r.json();
  if (!d.ok) throw new Error(d.error || r.status);
  return d;
}

async function loadDevices() {
  try {
    renderDevices(await devicesRequest());
    devicesMessage('');
  } catch (e) { devicesMessage(e.message); }
}

async function removeDevice(x) {
  if (!confirm(x.current
    ? t('server.devices.removeCurrent', 'Remove this device? This page will stop working here until it is paired again.')
    : t('server.devices.removeConfirm', 'Remove {name}? It will need to be paired again to use the dashboard.', { name: x.name }))) return;
  try {
    await devicesRequest({ remove: x.id });
  } catch (e) { return devicesMessage(e.message); }
  if (!x.current) return loadDevices();
  try { localStorage.removeItem('tvweb_k'); } catch (e) { /* kept in the address then */ }
  location.replace('/');
}
