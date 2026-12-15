// Foco — Nube: login con tu cuenta de Supabase y sincronización de datos.
// Funciona "primero en local": todo se guarda al instante en el móvil y se sube a Supabase
// un momento después. Sin conexión sigue funcionando y sube lo pendiente al volver.

const SUPABASE_URL = 'https://hloguitnfhiatvwnsbos.supabase.co';
const SUPABASE_KEY = 'sb_publishable_mtFZV-I9R0h6La04pWZJ_g_nnm1sKBG';
const db = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const nube = {
  usuario: null,
  modo: localStorage.getItem('foco2-modo'), // 'local' = probar sin cuenta
  estadoSync: 'ok', // ok | subiendo | error | sin-conexion
  // Copia de lo último que está en Supabase, para saber qué ha cambiado
  snap: JSON.parse(localStorage.getItem('foco2-snap') || '{"dias":{},"ajustes":null}'),
};
const guardarSnap = () => localStorage.setItem('foco2-snap', JSON.stringify(nube.snap));
const docAjustes = () => JSON.stringify({ ajustes: estado.ajustes || {}, semanas: estado.semanas || {} });

/* ---------- Subir cambios ---------- */
let temporizadorSubida;
function programarSubida() {
  if (!nube.usuario) return;
  clearTimeout(temporizadorSubida);
  temporizadorSubida = setTimeout(subir, 1500);
}

async function subir() {
  if (!nube.usuario || !db) return;
  const dias = [];
  for (const [f, d] of Object.entries(estado.dias)) {
    const s = JSON.stringify(d);
    if (s !== nube.snap.dias[f]) dias.push({ fecha: f, datos: d, s });
  }
  const aj = docAjustes();
  const ajCambio = aj !== nube.snap.ajustes;
  if (!dias.length && !ajCambio) return;
  marcarSync('subiendo');
  try {
    if (dias.length) {
      const { error } = await db.from('foco2_dias').upsert(
        dias.map((x) => ({ user_id: nube.usuario.id, fecha: x.fecha, datos: x.datos, updated_at: new Date().toISOString() })));
      if (error) throw error;
      dias.forEach((x) => { nube.snap.dias[x.fecha] = x.s; });
    }
    if (ajCambio) {
      const { error } = await db.from('foco2_ajustes').upsert({ user_id: nube.usuario.id, datos: JSON.parse(aj), updated_at: new Date().toISOString() });
      if (error) throw error;
      nube.snap.ajustes = aj;
    }
    guardarSnap();
    marcarSync('ok');
  } catch (e) {
    console.warn('Foco: no se pudo subir', e);
    marcarSync(navigator.onLine ? 'error' : 'sin-conexion', e.message);
  }
}

/* ---------- Bajar cambios (al abrir y al volver a la app) ---------- */
async function bajar() {
  if (!nube.usuario || !db) return;
  try {
    const [r1, r2] = await Promise.all([
      db.from('foco2_dias').select('fecha, datos'),
      db.from('foco2_ajustes').select('datos').maybeSingle(),
    ]);
    if (r1.error) throw r1.error;
    if (r2.error) throw r2.error;
    let cambio = false;
    for (const row of r1.data) {
      const remoto = JSON.stringify(row.datos);
      const local = estado.dias[row.fecha] ? JSON.stringify(estado.dias[row.fecha]) : null;
      const localSucio = local !== null && local !== nube.snap.dias[row.fecha];
      if (!localSucio && local !== remoto) { estado.dias[row.fecha] = row.datos; cambio = true; }
      if (!localSucio) nube.snap.dias[row.fecha] = remoto;
    }
    if (r2.data) {
      const remoto = JSON.stringify(r2.data.datos);
      const localSucio = nube.snap.ajustes !== null && docAjustes() !== nube.snap.ajustes;
      if (!localSucio && remoto !== docAjustes()) {
        Object.assign(estado.ajustes, r2.data.datos.ajustes || {});
        estado.semanas = r2.data.datos.semanas || {};
        cambio = true;
      }
      if (!localSucio) nube.snap.ajustes = remoto;
    }
    guardarSnap();
    if (cambio) { localStorage.setItem(CLAVE, JSON.stringify(estado)); pintar(false); }
    marcarSync('ok');
    programarSubida(); // sube lo que hiciste sin conexión
  } catch (e) {
    console.warn('Foco: no se pudo bajar', e);
    const m = e.message || '';
    marcarSync(/does not exist|schema cache|relation/i.test(m) ? 'error' : navigator.onLine ? 'error' : 'sin-conexion',
      /does not exist|schema cache|relation/i.test(m) ? 'Faltan las tablas: ejecuta crear-tablas-supabase.sql' : m);
  }
}

function marcarSync(e, msg) {
  nube.estadoSync = e;
  nube.mensaje = msg || '';
  const el = document.getElementById('estado-sync');
  if (el) el.outerHTML = indicadorSync();
}
function indicadorSync() {
  if (nube.modo === 'local') return `<span id="estado-sync" class="sync local">Sin cuenta: datos solo en este móvil</span>`;
  const t = { ok: 'Guardado en la nube', subiendo: 'Guardando…', error: 'Error al guardar', 'sin-conexion': 'Sin conexión: se guardará al volver' }[nube.estadoSync];
  return `<span id="estado-sync" class="sync ${nube.estadoSync}">${t}${nube.mensaje && nube.estadoSync === 'error' ? ` · ${nube.mensaje}` : ''}</span>`;
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { bajar(); bajarPasos(); programarAvisosPronto(); } else subir();
});
addEventListener('online', () => { bajar(); });

/* ---------- Login ---------- */
function vistaLogin(error) {
  document.body.classList.add('sin-sesion');
  document.getElementById('vista').innerHTML = `
    <section class="login">
      <div class="login-marca">
        <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" stroke="var(--estudio)"/><circle cx="24" cy="24" r="13" stroke="var(--entreno)"/><circle cx="24" cy="24" r="7" stroke="var(--rutinas)"/></svg>
        <h1>Foco</h1>
        <p>Estudio, entreno y rutinas, cada día.</p>
      </div>
      <form data-form="login" class="login-form">
        <label><span>Email</span><input name="email" type="email" autocomplete="username" required></label>
        <label><span>Contraseña</span><input name="pass" type="password" autocomplete="current-password" required></label>
        ${error ? `<p class="login-error">${error}</p>` : ''}
        <button class="boton" style="--area:var(--texto)">Entrar</button>
      </form>
      <p class="login-nota">Es la misma cuenta que usas en Reto 90.</p>
      <button class="enlace" data-login="local">Probar sin cuenta</button>
    </section>`;
}

async function entrar(usuario) {
  nube.usuario = usuario;
  document.body.classList.remove('sin-sesion');
  // Si en este móvil había datos de otra cuenta, se empieza limpio
  const prev = localStorage.getItem('foco2-usuario');
  if (usuario && prev && prev !== usuario.id) {
    estado.dias = {}; nube.snap = { dias: {}, ajustes: null }; guardarSnap(); localStorage.setItem(CLAVE, JSON.stringify(estado));
  }
  if (usuario) localStorage.setItem('foco2-usuario', usuario.id);
  comprobarSalida();
  location.hash ||= '#hoy';
  pintar();
  await bajar();
  bajarPasos();
  programarAvisos(); // avisos de los próximos 7 días
}

async function salir() {
  if (!confirm('¿Cerrar sesión? Los datos siguen guardados en la nube.')) return;
  if (nube.modo === 'local') { localStorage.removeItem('foco2-modo'); nube.modo = null; }
  else if (db) await db.auth.signOut();
  nube.usuario = null;
  vistaLogin();
}

async function iniciar() {
  if (nube.modo === 'local') return entrar(null);
  if (db) {
    const { data } = await db.auth.getSession();
    if (data.session) return entrar(data.session.user);
  }
  vistaLogin(db ? '' : 'Sin conexión: no se pudo cargar el inicio de sesión.');
}

document.addEventListener('submit', async (e) => {
  if (e.target.dataset.form !== 'login') return;
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector('button');
  btn.disabled = true; btn.textContent = 'Entrando…';
  const { data, error } = await db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.pass.value });
  if (error) return vistaLogin(/invalid/i.test(error.message) ? 'Email o contraseña incorrectos.' : error.message);
  entrar(data.user);
});
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-login],[data-cuenta]');
  if (!t) return;
  if (t.dataset.login === 'local') { localStorage.setItem('foco2-modo', 'local'); nube.modo = 'local'; entrar(null); }
  if (t.dataset.cuenta === 'salir') salir();
});

// Bloque "Cuenta" (al final de Progreso)
function panelCuenta() {
  return `
    <section class="panel cuenta-panel">
      <p class="titulo-seccion">Cuenta</p>
      <p class="cuenta-email">${nube.usuario?.email || 'Sin cuenta'}</p>
      ${indicadorSync()}
      <button class="mini" data-cuenta="salir">${nube.modo === 'local' ? 'Entrar con mi cuenta' : 'Cerrar sesión'}</button>
    </section>`;
}
