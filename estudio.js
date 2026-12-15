// Foco — Estudio: tareas del plan, pomodoro estricto, objetivo y distracciones aparcadas.
// Usa funciones de app.js y entreno.js (dia, guardar, pintar, pitar…).

const pomo = () => ({ ...CONFIG.pomodoro, ...(ajustes.pomodoro || {}) });
const tareasDe = (f) => CONFIG.plan[f] || [];
const bloquesDe = (f) => estado.dias[f]?.bloques || [];
const minutosEstudio = (f) => bloquesDe(f).filter((b) => b.estado === 'ok').reduce((s, b) => s + b.min, 0);
const metaEstudio = (f) => { const t = tareasDe(f); return t.length ? t.reduce((s, x) => s + x.min, 0) : CONFIG.metaEstudioMin; };
const minutosTarea = (f, i) => bloquesDe(f).filter((b) => b.estado === 'ok' && b.tarea === i).reduce((s, b) => s + b.min, 0);
const siguienteTarea = (f) => tareasDe(f).findIndex((t, i) => minutosTarea(f, i) < t.min);
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const horaDe = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

// Texto de la siguiente tarea (para la agenda de Hoy)
function textoEstudio(f) {
  const t = tareasDe(f);
  if (!t.length) return 'Plan pendiente de cargar';
  const i = siguienteTarea(f);
  if (i < 0) return 'Plan del día completado';
  return `${t[i].asig} · ${t[i].que} (${minutosTarea(f, i)} de ${t[i].min} min)`;
}

/* ---------- Ciclo del bloque ---------- */
let preparando = null; // tarea (número) o 'libre' cuyo formulario de inicio está abierto
let apuntando = false;  // formulario de distracción abierto

function empezarBloque(f, tarea, objetivo) {
  const t = tarea === 'libre' ? null : tareasDe(f)[tarea];
  const min = pomo().bloque;
  estado.bloque = {
    f, tarea: tarea === 'libre' ? null : tarea, asig: t?.asig || 'Bloque libre', que: t?.que || '',
    objetivo: objetivo.trim(), inicio: Date.now(), fin: Date.now() + min * 60000, min,
    fase: 'enCurso', distracciones: [], salidas: 0,
  };
  delete estado.pausa;
  delete estado.roto;
  preparando = null;
  guardar();
  location.hash = '#estudio';
  pintar();
}

function guardarBloque(b, extra) {
  const reg = dia(b.f);
  (reg.bloques ||= []).push({
    tarea: b.tarea, asig: b.asig, que: b.que, objetivo: b.objetivo, inicio: b.inicio,
    distracciones: b.distracciones, salidas: b.salidas, ...extra,
  });
}

function romperBloque(b, motivo) {
  const min = Math.floor((Date.now() - b.inicio) / 60000);
  guardarBloque(b, { estado: 'roto', min: 0, minHechos: min, motivo });
  estado.roto = motivo;
  delete estado.bloque;
  guardar();
}

function terminarBloque(cumplido) {
  const b = estado.bloque;
  guardarBloque(b, { estado: 'ok', min: b.min, cumplido });
  delete estado.bloque;
  const p = pomo();
  const hechosHoy = bloquesDe(b.f).filter((x) => x.estado === 'ok').length;
  const largo = hechosHoy % p.largoCada === 0;
  const min = largo ? p.largo : p.descanso;
  estado.pausa = { hasta: Date.now() + min * 60000, total: min * 60000, largo };
  guardar();
  pintar(false);
}

// Pomodoro estricto: si sales de la app más de X segundos, el bloque se rompe
function comprobarSalida() {
  const b = estado.bloque;
  if (!b || b.fase !== 'enCurso' || !b.salidaEn) return;
  const fuera = Math.min(Date.now(), b.fin) - b.salidaEn;
  delete b.salidaEn;
  if (fuera > pomo().margenSalida * 1000) {
    romperBloque(b, `Saliste de la app ${Math.round(fuera / 1000)} s`);
  } else {
    b.salidas++;
    guardar();
  }
  pintar(false);
}
document.addEventListener('visibilitychange', () => {
  const b = estado.bloque;
  if (!b || b.fase !== 'enCurso') return;
  if (document.hidden) { b.salidaEn = Date.now(); guardar(); } else comprobarSalida();
});
addEventListener('pagehide', () => { const b = estado.bloque; if (b?.fase === 'enCurso' && !b.salidaEn) { b.salidaEn = Date.now(); guardar(); } });

// Reloj: actualiza la cuenta atrás y detecta el final del bloque o del descanso
setInterval(() => {
  if (document.hidden) return;
  const b = estado.bloque;
  const ahoraMs = Date.now();
  if (b?.fase === 'enCurso') {
    if (ahoraMs >= b.fin) { b.fase = 'cierre'; guardar(); pitar(); pintar(false); return; }
    const el = document.getElementById('cuenta-estudio');
    if (el) {
      el.textContent = mmss(b.fin - ahoraMs);
      document.getElementById('arco-estudio')?.style.setProperty('--p', (b.fin - ahoraMs) / (b.min * 60000));
    }
  }
  const p = estado.pausa;
  if (p) {
    const el = document.getElementById('cuenta-pausa');
    if (ahoraMs >= p.hasta && !p.avisado) { p.avisado = true; guardar(); pitar(); pintar(false); return; }
    if (el) el.textContent = ahoraMs >= p.hasta ? '0:00' : mmss(p.hasta - ahoraMs);
  }
}, 250);

/* ---------- Vistas ---------- */
function vistaBloque(b) {
  const p = b.fin - Date.now();
  const r = 92, c = 2 * Math.PI * r;
  return `
  <section class="enfoque">
    <p class="enfoque-asig">${b.asig}</p>
    ${b.que ? `<p class="enfoque-que">${b.que}</p>` : ''}
    <div class="reloj">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="${r}" class="reloj-pista"/>
        <circle cx="100" cy="100" r="${r}" class="reloj-arco" id="arco-estudio" style="--c:${c};--p:${p / (b.min * 60000)}"/>
      </svg>
      <div class="reloj-centro"><strong id="cuenta-estudio">${mmss(p)}</strong><small>de ${b.min} min</small></div>
    </div>
    ${b.objetivo ? `<p class="enfoque-obj"><span>Objetivo</span>${b.objetivo}</p>` : ''}
    ${apuntando ? `
      <form class="aparcar" data-form="distraccion">
        <input name="t" placeholder="¿Qué se te ha pasado por la cabeza?" autocomplete="off" enterkeyhint="done" autofocus>
        <button class="mini">Aparcar</button>
      </form>` : `
      <button class="boton secundario" data-est="apuntar">Aparcar una distracción${b.distracciones.length ? ` · ${b.distracciones.length}` : ''}</button>`}
    <p class="enfoque-nota">Si sales de la app más de ${pomo().margenSalida} s, el bloque se rompe.${b.salidas ? ` Salidas cortas: ${b.salidas}.` : ''}</p>
    <button class="enlace-peligro" data-est="abandonar">Abandonar bloque</button>
  </section>`;
}

function vistaCierre(b) {
  return `
  <section class="enfoque cierre">
    <p class="enfoque-asig">Bloque completado</p>
    <h2>${b.min} min de ${b.asig}</h2>
    ${b.objetivo ? `<p class="enfoque-obj"><span>Tu objetivo</span>${b.objetivo}</p>` : ''}
    <p class="pregunta">¿Lo cumpliste?</p>
    <div class="tres">
      <button class="mini" data-cumplido="si">Sí</button>
      <button class="mini" data-cumplido="medias">A medias</button>
      <button class="mini" data-cumplido="no">No</button>
    </div>
    ${b.distracciones.length ? `
      <div class="aparcadas">
        <p class="titulo-seccion">Lo que aparcaste</p>
        <ul>${b.distracciones.map((d) => `<li>${d.t}</li>`).join('')}</ul>
        <small>Míralo en el descanso, no ahora.</small>
      </div>` : ''}
  </section>`;
}

function vistaEstudio() {
  const b = estado.bloque;
  if (b?.fase === 'enCurso') return vistaBloque(b);
  if (b?.fase === 'cierre') return vistaCierre(b);

  const { f } = hoyLogico();
  const ctx = contexto(f);
  const tareas = tareasDe(f);
  const hechos = minutosEstudio(f);
  const meta = metaEstudio(f);
  const bloques = bloquesDe(f);
  const p = pomo();
  const pausa = estado.pausa;
  const sig = siguienteTarea(f);
  const distracciones = bloques.flatMap((x, bi) => (x.distracciones || []).map((d, di) => ({ ...d, bi, di }))).filter((d) => !d.hecha);

  const formInicio = (tarea) => `
    <form class="inicio" data-form="empezar" data-tarea="${tarea}">
      <input name="objetivo" placeholder="Objetivo del bloque (ej. 4 ejercicios del T3)" autocomplete="off" enterkeyhint="go">
      <button class="boton">Empezar ${p.bloque} min</button>
    </form>`;

  const tarjetaTarea = (t, i) => {
    const m = minutosTarea(f, i);
    const ok = m >= t.min;
    return `
      <li class="tarea ${ok ? 'hecha' : ''}" style="--p:${Math.min(1, m / t.min)}">
        <div class="tarea-cab">
          <div><small>${t.asig}</small><strong>${t.que}</strong></div>
          <span>${m} / ${t.min} min</span>
        </div>
        <div class="barra-tarea"><span></span></div>
        ${ok ? '' : preparando === i ? formInicio(i) : `<button class="mini" data-preparar="${i}">Empezar bloque</button>`}
      </li>`;
  };

  return `
  <header class="cabecera">
    <p class="fecha">${DIAS[ctx.sem]}, ${ctx.d.getDate()} ${MESES[ctx.d.getMonth()]}</p>
    <h1>Estudio</h1>
    <p class="sub">${hechos} de ${meta} min · ${bloques.filter((x) => x.estado === 'ok').length} bloques</p>
    <div class="barra-prog estudio" style="--p:${Math.min(1, hechos / meta)}"><span></span></div>
  </header>

  <div class="examenes">
    ${CONFIG.examenes.filter((e) => e.f >= f).map((e) => `
      <div class="ex ${e.prioridad ? 'prio' : ''}"><strong>${diasEntre(f, e.f)}</strong><span>${e.n.split(' ')[0]}</span></div>`).join('')}
  </div>

  ${estado.roto ? `
    <section class="aviso-roto">
      <div><strong>Bloque roto.</strong> ${estado.roto}. Esos minutos no cuentan.</div>
      <button class="mini" data-est="cerrar-roto">Vale</button>
    </section>` : ''}

  ${pausa ? `
    <section class="panel pausa">
      <p class="titulo-seccion">${pausa.largo ? 'Descanso largo' : 'Descanso'}</p>
      <strong id="cuenta-pausa">${Date.now() >= pausa.hasta ? '0:00' : mmss(pausa.hasta - Date.now())}</strong>
      <p class="suave">${Date.now() >= pausa.hasta ? 'Se acabó el descanso.' : 'Levántate, agua, mira lejos.'}${sig >= 0 ? ` Siguiente: ${tareas[sig].asig}.` : ''}</p>
      <button class="mini" data-est="fin-pausa">${Date.now() >= pausa.hasta ? 'Cerrar' : 'Saltar descanso'}</button>
    </section>` : ''}

  ${tareas.length ? `
    <section class="panel">
      <p class="titulo-seccion">Plan de hoy</p>
      <ul class="tareas">${tareas.map(tarjetaTarea).join('')}</ul>
    </section>` : `
    <section class="panel">
      <p class="titulo-seccion">Plan de hoy</p>
      <p>Todavía no hay plan para este día.</p>
      <p class="suave" style="font-size:14px;margin-top:4px">Cuando pases el plan de estudio, aquí verás qué estudiar y cuánto tiempo.</p>
    </section>`}

  <section class="panel">
    ${preparando === 'libre' ? `<p class="titulo-seccion">Bloque libre</p>${formInicio('libre')}` : `<button class="mini" data-preparar="libre">Bloque libre (fuera del plan)</button>`}
  </section>

  ${distracciones.length ? `
    <section class="panel">
      <p class="titulo-seccion">Distracciones aparcadas</p>
      <ul class="pasos" style="--area:var(--estudio)">
        ${distracciones.map((d) => `
          <li class="paso"><button class="paso-btn" data-distraccion="${d.bi}|${d.di}">
            <span class="caja"><svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.2 2.2 4.8-4.9"/></svg></span>
            <span class="paso-txt"><strong>${d.t}</strong><small>${horaDe(d.ts)}</small></span>
          </button></li>`).join('')}
      </ul>
    </section>` : ''}

  ${bloques.length ? `
    <section class="panel">
      <p class="titulo-seccion">Bloques de hoy</p>
      <ul class="historial">
        ${bloques.map((x) => `
          <li class="${x.estado}">
            <time>${horaDe(x.inicio)}</time>
            <div><strong>${x.asig}</strong><span>${x.estado === 'roto' ? 'Roto · ' + (x.motivo || '') : `${x.min} min${x.objetivo ? ' · ' + x.objetivo : ''}`}</span></div>
            <em>${x.estado === 'roto' ? 'Roto' : { si: 'Cumplido', medias: 'A medias', no: 'No cumplido' }[x.cumplido] || ''}</em>
          </li>`).join('')}
      </ul>
    </section>` : ''}

  <details class="panel cambiar">
    <summary>Duración de los bloques</summary>
    <div class="ajustes-pomo">
      <label>Bloque<input type="number" inputmode="numeric" min="5" max="120" value="${p.bloque}" data-pomo="bloque"><small>min</small></label>
      <label>Descanso<input type="number" inputmode="numeric" min="1" max="30" value="${p.descanso}" data-pomo="descanso"><small>min</small></label>
      <label>Largo<input type="number" inputmode="numeric" min="5" max="60" value="${p.largo}" data-pomo="largo"><small>min</small></label>
      <label>Cada<input type="number" inputmode="numeric" min="2" max="8" value="${p.largoCada}" data-pomo="largoCada"><small>bloques</small></label>
    </div>
  </details>

  <details class="panel cambiar guia">
    <summary>Bloquear redes en el iPhone (Modo concentración)</summary>
    <ol>
      <li><strong>Crear el modo:</strong> Ajustes → Concentración → + → Personalizado → nombre «Estudio».</li>
      <li><strong>Apps permitidas:</strong> en «Apps», elige «Permitir notificaciones de» y deja solo Foco y Teléfono.</li>
      <li><strong>Esconder las redes:</strong> en «Personalizar pantallas», elige una pantalla de inicio sin Instagram, TikTok ni YouTube.</li>
      <li><strong>Que se active solo:</strong> «Añadir programación» → Hora → 11:30 a 20:00, todos los días (el fin de semana, 9:30).</li>
      <li><strong>Límite extra (opcional):</strong> Ajustes → Tiempo de uso → Límites de uso de apps → Redes sociales → 30 min al día, y que te pida el código.</li>
    </ol>
    <p class="suave" style="font-size:13px">Mientras hay un bloque en marcha, Foco mantiene la pantalla encendida: si el iPhone se bloquea, cuenta como salir de la app.</p>
  </details>`;
}

// Tarjeta para Hoy cuando hay un bloque o un descanso en marcha
function tarjetaEstudioActivo() {
  const b = estado.bloque;
  if (!b) return '';
  return `
    <section class="ahora" style="--area:var(--estudio)">
      <div class="ahora-cab"><p class="et"><span class="punto"></span>${b.fase === 'cierre' ? 'Bloque terminado' : 'Bloque en marcha'}</p><p class="area">Estudio</p></div>
      <h2>${b.asig}</h2>
      <p class="d">${b.fase === 'cierre' ? 'Falta decir si cumpliste el objetivo.' : `Quedan ${mmss(b.fin - Date.now())}`}</p>
      <a class="boton" href="#estudio">Volver al bloque</a>
    </section>`;
}

/* ---------- Toques y formularios ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-preparar],[data-est],[data-cumplido],[data-distraccion]');
  if (!t) return;
  if (t.dataset.preparar !== undefined) {
    preparando = t.dataset.preparar === 'libre' ? 'libre' : Number(t.dataset.preparar);
    pintar(false);
    document.querySelector('.inicio input')?.focus();
    return;
  }
  if (t.dataset.cumplido) { terminarBloque(t.dataset.cumplido); return; }
  if (t.dataset.distraccion) {
    const [bi, di] = t.dataset.distraccion.split('|').map(Number);
    const { f } = hoyLogico();
    bloquesDe(f)[bi].distracciones[di].hecha = true;
    t.closest('.paso').classList.add('hecho');
    guardar(); repintarPronto();
    return;
  }
  const a = t.dataset.est;
  if (a === 'apuntar') { apuntando = true; pintar(false); document.querySelector('.aparcar input')?.focus(); }
  else if (a === 'abandonar') { if (confirm('¿Abandonar el bloque? Contará como roto.')) { romperBloque(estado.bloque, 'Lo abandonaste'); pintar(false); } }
  else if (a === 'cerrar-roto') { delete estado.roto; guardar(); pintar(false); }
  else if (a === 'fin-pausa') { delete estado.pausa; guardar(); pintar(false); }
});

document.addEventListener('submit', (e) => {
  const form = e.target;
  if (!form.dataset.form) return;
  e.preventDefault();
  if (form.dataset.form === 'empezar') {
    const tarea = form.dataset.tarea === 'libre' ? 'libre' : Number(form.dataset.tarea);
    empezarBloque(hoyLogico().f, tarea, form.objetivo.value);
  } else if (form.dataset.form === 'distraccion') {
    const txt = form.t.value.trim();
    if (txt && estado.bloque) estado.bloque.distracciones.push({ t: txt, ts: Date.now() });
    apuntando = false; guardar(); pintar(false);
  }
});

document.addEventListener('change', (e) => {
  const k = e.target.dataset?.pomo;
  if (!k) return;
  const v = parseInt(e.target.value, 10);
  if (!v) return;
  (ajustes.pomodoro ||= {})[k] = v;
  guardar(); pintar(false);
});
