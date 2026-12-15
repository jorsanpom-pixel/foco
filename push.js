// Foco — Notificaciones push y pasos de Salud.
// La app programa en Supabase los avisos de los próximos 7 días; Supabase los envía a su hora
// (función "foco2" + pg_cron), y se salta los de bloques que ya hayas marcado.

const VAPID_PUBLICA = 'BOTcChpDaOuTjOm86wgdXHbRbVztOKi8EYDR4Wkl6m7XeM7A4nLSLhKJoJbZQespVq-axBQsU1UnCPCNe0Vp9IY';
const URL_FUNCION = 'https://hloguitnfhiatvwnsbos.supabase.co/functions/v1/quick-processor';

const push = {
  soportado: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  instalada: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  suscrito: localStorage.getItem('foco2-push') === '1',
  hasta: localStorage.getItem('foco2-push-hasta') || '',
  mensaje: '',
};
const base64aBytes = (b64) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/* ---------- Activar (tiene que ser con un toque tuyo) ---------- */
// Espera a que el service worker esté activo (máximo 15 s)
async function swActivo() {
  let reg = await navigator.serviceWorker.getRegistration();
  if (!reg) reg = await navigator.serviceWorker.register('sw.js');
  if (reg.active) return reg;
  const w = reg.installing || reg.waiting;
  await new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error('el service worker no termina de instalarse')), 15000);
    w?.addEventListener('statechange', () => { if (w.state === 'activated') { clearTimeout(t); ok(); } });
    if (!w) { clearTimeout(t); ok(); }
  });
  return navigator.serviceWorker.getRegistration();
}

async function activarNotificaciones() {
  let paso = 'pedir permiso';
  try {
    push.mensaje = 'Activando…'; pintar(false);
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') {
      push.mensaje = permiso === 'denied'
        ? 'Permiso denegado. Ve a Ajustes del iPhone → Notificaciones → Foco → Permitir notificaciones, y vuelve a pulsar.'
        : 'No has dado permiso. Vuelve a pulsar y elige «Permitir».';
      return pintar(false);
    }
    paso = 'preparar el service worker';
    const reg = await swActivo();
    paso = 'suscribirse';
    const sub = (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64aBytes(VAPID_PUBLICA) }));
    const j = sub.toJSON();
    const { error } = await db.from('foco2_subs').upsert({ endpoint: j.endpoint, user_id: nube.usuario.id, p256dh: j.keys.p256dh, auth: j.keys.auth });
    paso = 'guardar la suscripción en Supabase';
    if (error) throw error;
    push.suscrito = true; localStorage.setItem('foco2-push', '1');
    push.mensaje = '';
    await programarAvisos();
  } catch (e) {
    const m = e?.message || String(e);
    push.mensaje = /does not exist|schema cache|relation/i.test(m) ? 'Faltan las tablas en Supabase: ejecuta activar-notificaciones.sql.'
      : `Falló al ${paso}: ${m}`;
  }
  pintar(false);
}

/* ---------- Programar los avisos de los próximos 7 días ---------- */
let tProgramar;
function programarAvisosPronto() { clearTimeout(tProgramar); tProgramar = setTimeout(programarAvisos, 2000); }

async function programarAvisos() {
  if (!push.soportado || !nube.usuario || !push.suscrito || Notification.permission !== 'granted') return;
  const hoy = hoyReal().f;
  const desde = hoy < CONFIG.temporadaInicio ? CONFIG.temporadaInicio : hoy;
  const ahoraMs = Date.now();
  const filas = [];
  for (let i = 0; i < 7; i++) {
    const d = deClave(desde); d.setDate(d.getDate() + i);
    const f = claveFecha(d);
    for (const a of avisosDelDia(f)) {
      const [h, m] = a.h.split(':').map(Number);
      const cuando = deClave(f);
      cuando.setHours(h, m, 0, 0);
      if (h < 5) cuando.setDate(cuando.getDate() + 1); // 0:30 es la noche de ese día
      if (cuando.getTime() <= ahoraMs) continue;
      filas.push({
        user_id: nube.usuario.id, fecha: f, cuando: cuando.toISOString(), titulo: a.titulo, cuerpo: a.cuerpo,
        url: `./#rutinas/${a.bloque}`, tag: `${f}-${a.bloque}`, requiere: a.requiere,
      });
    }
  }
  try {
    const { error: e1 } = await db.from('foco2_avisos').delete().eq('user_id', nube.usuario.id).eq('enviado', false).gt('cuando', new Date().toISOString());
    if (e1) throw e1;
    if (filas.length) { const { error: e2 } = await db.from('foco2_avisos').insert(filas); if (e2) throw e2; }
    push.hasta = claveFecha((() => { const d = deClave(desde); d.setDate(d.getDate() + 6); return d; })());
    localStorage.setItem('foco2-push-hasta', push.hasta);
  } catch (e) { console.warn('Foco: no se pudieron programar los avisos', e); }
}

async function avisoDePrueba() {
  const { error } = await db.from('foco2_avisos').insert({
    user_id: nube.usuario.id, fecha: hoyReal().f, cuando: new Date().toISOString(),
    titulo: 'Foco', cuerpo: 'Así te llegarán los avisos. Bloquea el móvil y espera.', url: './#rutinas', tag: 'prueba',
  });
  push.mensaje = error ? 'Error: ' + error.message : 'Enviado: llegará en menos de 1 minuto.';
  pintar(false);
}

function panelNotificaciones() {
  if (nube.modo === 'local') return '';
  let cuerpo;
  if (!push.instalada) cuerpo = `<p class="suave">Abre Foco desde el icono de la pantalla de inicio para activar los avisos (en Safari no se puede).</p>`;
  else if (!push.soportado) cuerpo = `<p class="suave">Este iPhone no admite avisos web. Hace falta iOS 16.4 o posterior.</p>`;
  else if (push.suscrito && Notification.permission === 'granted') cuerpo = `
      <p class="push-ok">Activadas en este iPhone${push.hasta ? ` · programadas hasta el ${deClave(push.hasta).getDate()} ${MESES[deClave(push.hasta).getMonth()]}` : ''}</p>
      <p class="suave">Se reprograman solas cada vez que abres la app. Si ya has marcado un bloque, su aviso no llega.</p>
      <button class="mini" data-push="prueba">Enviar aviso de prueba</button>`;
  else cuerpo = `
      <p class="suave">Te avisa a la hora de cada rutina y de los suplementos, y otra vez a los 30 min si sigue sin marcar.</p>
      <button class="boton" data-push="activar" style="--area:var(--rutinas)">Activar notificaciones</button>`;
  const diag = `iOS app: ${push.instalada ? 'sí' : 'no'} · push: ${push.soportado ? 'sí' : 'no'} · permiso: ${'Notification' in window ? Notification.permission : '—'} · sw: ${navigator.serviceWorker?.controller ? 'activo' : 'no'}`;
  return `<section class="panel activar-push"><p class="titulo-seccion">Notificaciones</p>${cuerpo}${push.mensaje ? `<p class="push-msg">${push.mensaje}</p>` : ''}<p class="diag">${diag}</p></section>`;
}

/* ---------- Pasos de Salud (Atajo del iPhone) ---------- */
const pasosGuardados = JSON.parse(localStorage.getItem('foco2-pasos') || '{}');
const pasosDe = (f) => pasosGuardados[f] || 0;
let tokenPasos = localStorage.getItem('foco2-token') || '';

async function bajarPasos() {
  if (!nube.usuario) return;
  const { data, error } = await db.from('foco2_pasos').select('fecha, pasos');
  if (error || !data) return;
  let cambio = false;
  for (const r of data) if (pasosGuardados[r.fecha] !== r.pasos) { pasosGuardados[r.fecha] = r.pasos; cambio = true; }
  if (cambio) { localStorage.setItem('foco2-pasos', JSON.stringify(pasosGuardados)); pintar(false); }
}

async function prepararToken() {
  if (tokenPasos || !nube.usuario) return;
  const { data } = await db.from('foco2_tokens').select('token').maybeSingle();
  tokenPasos = data?.token || crypto.randomUUID().replace(/-/g, '');
  if (!data) await db.from('foco2_tokens').upsert({ user_id: nube.usuario.id, token: tokenPasos });
  localStorage.setItem('foco2-token', tokenPasos);
  pintar(false);
}

let guiaAbierta = false;
function guiaAtajo() {
  if (nube.modo === 'local') return '';
  return `
    <details class="panel cambiar guia" data-guia-pasos ${guiaAbierta ? 'open' : ''}>
      <summary>Configurar el Atajo de pasos</summary>
      ${tokenPasos ? `
      <p class="suave" style="font-size:13px;margin-bottom:10px">Cada noche el iPhone mandará a Foco tus pasos del día. Se hace una vez.</p>
      <div class="copiar"><span>URL</span><code>${URL_FUNCION}?accion=pasos</code><button class="mini" data-copiar="${URL_FUNCION}?accion=pasos">Copiar</button></div>
      <div class="copiar"><span>Token</span><code>${tokenPasos}</code><button class="mini" data-copiar="${tokenPasos}">Copiar</button></div>
      <ol>
        <li>Abre <strong>Atajos</strong> → pestaña <strong>Automatización</strong> → <strong>+</strong> → <strong>Hora del día</strong>: 23:30, Diariamente, <strong>Ejecutar inmediatamente</strong> → Siguiente → <strong>Nueva automatización en blanco</strong>.</li>
        <li>Añade <strong>Buscar muestras de salud</strong>: toca «Tipo» y elige <strong>Pasos</strong>; añade el filtro <strong>Fecha de inicio · es hoy</strong>.</li>
        <li>Añade <strong>Calcular estadísticas</strong>: <strong>Suma</strong> de «Muestras de salud».</li>
        <li>Añade <strong>Obtener contenido de URL</strong>: pega la URL de arriba. Toca la flecha: Método <strong>POST</strong>, Cuerpo <strong>JSON</strong>, y añade dos campos:
          <br>· Texto <strong>token</strong> = pega el token
          <br>· Número <strong>pasos</strong> = variable «Estadísticas».</li>
        <li>Pruébalo con el botón ▶ abajo: si sale <code>{"ok":true…}</code>, ya está. Los pasos aparecerán en Progreso.</li>
      </ol>` : '<p class="suave">Preparando tu token…</p>'}
    </details>`;
}

/* ---------- Toques ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-push],[data-copiar]');
  if (!t) return;
  if (t.dataset.push === 'activar') activarNotificaciones();
  else if (t.dataset.push === 'prueba') avisoDePrueba();
  else if (t.dataset.copiar) {
    navigator.clipboard?.writeText(t.dataset.copiar).then(() => { t.textContent = 'Copiado'; setTimeout(() => { t.textContent = 'Copiar'; }, 1500); });
  }
});
document.addEventListener('toggle', (e) => {
  if (!e.target.matches?.('[data-guia-pasos]')) return;
  guiaAbierta = e.target.open;
  if (guiaAbierta) prepararToken();
}, true);
