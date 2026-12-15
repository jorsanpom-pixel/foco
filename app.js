// Foco — lógica de la app
// De momento los datos se guardan en este navegador (localStorage).
// En el paso 6 los pasamos a Supabase (tablas foco2_*).

/* ---------- Fechas ---------- */
const pad = (n) => String(n).padStart(2, '0');
const claveFecha = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const deClave = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const diasEntre = (a, b) => Math.round((deClave(b) - deClave(a)) / 86400000);
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return (h < 5 ? h + 24 : h) * 60 + m; };

// Permite simular otra fecha/hora para probar: ?fecha=2026-12-21&hora=11:40
const params = new URLSearchParams(location.search);
function ahora() {
  const d = new Date();
  if (params.get('fecha')) { const f = deClave(params.get('fecha')); d.setFullYear(f.getFullYear(), f.getMonth(), f.getDate()); }
  if (params.get('hora')) { const [h, m] = params.get('hora').split(':').map(Number); d.setHours(h, m, 0); }
  return d;
}

/* ---------- Datos guardados ---------- */
const CLAVE = 'foco2';
const estado = JSON.parse(localStorage.getItem(CLAVE) || '{"dias":{}}');
// Guarda al instante en el móvil y programa la subida a Supabase (nube.js)
const guardar = () => { localStorage.setItem(CLAVE, JSON.stringify(estado)); programarSubida(); };
const dia = (f) => (estado.dias[f] ||= { checks: {} });
// Ajustes que cambias desde la app (horas y avisos). Si no hay nada, manda config.js
const ajustes = (estado.ajustes ||= { horas: {}, avisos: {}, insistir: true });

/* ---------- Qué toca un día ---------- */
function contexto(f) {
  const d = deClave(f);
  const sem = d.getDay();
  const n = diasEntre(CONFIG.temporadaInicio, f);
  const libre = CONFIG.diasLibres.includes(f);
  // Sesión de gym: la del día de la semana, salvo que la hayas cambiado en Entreno
  const elegida = estado.dias[f]?.gym?.sesion;
  const sesion = elegida ? CONFIG.gym[elegida] : sem >= 1 && sem <= 5 ? CONFIG.gym[sem] : null;
  // Semana de la rutina de gym, contada desde el lunes de la semana de inicio
  const ini = deClave(CONFIG.rutinaGymInicio);
  ini.setDate(ini.getDate() - ((ini.getDay() + 6) % 7));
  const semanaGym = Math.floor(diasEntre(claveFecha(ini), f) / 7) + 1;
  const ciclo = semanaGym <= 9 ? semanaGym : 3 + ((semanaGym - 10) % 7);
  const fase = CONFIG.fases.find((x) => ciclo <= x.hasta) || CONFIG.fases.at(-1);
  const champu = CONFIG.champus[((n % 2) + 2) % 2];
  const [c0, c1] = CONFIG.creatinaCarga;
  const carga = f >= c0 && f <= c1;
  return { f, d, sem, n, libre, sesion, semanaGym, fase, champu, carga, cargaDia: carga ? diasEntre(c0, f) + 1 : 0, fecha: f };
}

// Agenda del día con tus horas personalizadas, ordenada por hora
const tipoDia = (ctx) => (ctx.sesion ? 'gym' : 'descanso');
function agendaDe(ctx) {
  const tipo = tipoDia(ctx);
  return CONFIG.agenda[tipo]
    .filter((x) => !x.si || x.si(ctx))
    .map((x) => ({ ...x, h: (x.bloque && ajustes.horas[`${tipo}:${x.bloque}`]) || x.h }))
    .sort((a, b) => minutos(a.h) - minutos(b.h));
}

// Noche libre de loción: 1 por semana (lunes a domingo). Devuelve la fecha si ya la usaste otro día.
function locionLibreUsada(f) {
  const d = deClave(f);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  for (let i = 0; i < 7; i++) {
    const k = claveFecha(d);
    if (k !== f && estado.dias[k]?.libreLocion) return k;
    d.setDate(d.getDate() + 1);
  }
  return null;
}

// Avisos del día (los usará el servidor de notificaciones en el paso 7)
function avisosDelDia(f) {
  const ctx = contexto(f);
  const lista = [];
  if (f < CONFIG.temporadaInicio) return lista; // nada antes del 21
  for (const x of agendaDe(ctx)) {
    if (!x.bloque || ajustes.avisos[x.bloque] === false) continue;
    const pasos = pasosDeRutina(x.bloque, ctx);
    const requiere = pasos.map((p) => p.id); // si ya están marcados, el aviso no se envía
    const titulo = { desayuno: 'Suplementos', noche: 'Rutina de noche', ducha: 'Ducha · SPF 50+', pre: 'Pre-entreno', comida: 'Creatina 6 g', merienda: 'Creatina 6 g', cena: 'Creatina 6 g' }[x.bloque] || CONFIG.rutinas[x.bloque].nombre;
    lista.push({ h: x.h, bloque: x.bloque, titulo, cuerpo: pasos.map((p) => p.t).join(' · '), requiere });
    if (ajustes.insistir) {
      const m = minutos(x.h) + 30;
      lista.push({ h: `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`, bloque: x.bloque, titulo: `${titulo} sin marcar`, cuerpo: 'Te falta marcarlo en Foco.', insistir: true, requiere });
    }
  }
  return lista;
}
window.avisosDelDia = avisosDelDia;

// Un bloque solo cuenta los días que está en la agenda (pre-entreno solo con gym, tomas de carga solo 21-25 dic)
function pasosDeRutina(bloque, ctx) {
  if (!agendaDe(ctx).some((x) => x.bloque === bloque)) return [];
  const r = (s) => s && s
    .replace('{champu}', ctx.champu)
    .replace('{creatina}', ctx.carga ? '6 g' : '5 g')
    .replace('{creatinaNota}', ctx.carga ? `Carga: día ${ctx.cargaDia} de 5 (1 de 4 tomas)` : 'Mantenimiento, 1 toma al día')
    .replace('{cargaDia}', ctx.cargaDia);
  return CONFIG.rutinas[bloque].pasos
    .filter((p) => !p.si || p.si(ctx))
    .map((p) => ({ ...p, t: r(p.t), d: r(p.d) }));
}

/* ---------- Sueño ---------- */
// Medio punto por levantarte a tu hora y medio por acostarte a tu hora.
// Hasta 30 min de margen cuenta entero; hasta 60 min, la mitad.
function cercania(hhmm, objetivo) {
  if (!hhmm) return 0;
  const dif = Math.abs(minutos(hhmm) - minutos(objetivo));
  return dif <= 30 ? 1 : dif <= 60 ? 0.5 : 0;
}
const valorSueno = (reg) =>
  0.5 * cercania(reg.levantado, CONFIG.sueno.levantarse) + 0.5 * cercania(reg.acostado, CONFIG.sueno.acostarse);

/* ---------- Puntuación ---------- */
function puntuacion(f) {
  const ctx = contexto(f);
  const reg = dia(f);
  // Rutinas: pasos marcados / pasos que tocan (la noche libre de loción no cuenta)
  let total = 0, hechos = 0;
  for (const b of Object.keys(CONFIG.rutinas)) {
    for (const p of pasosDeRutina(b, ctx)) {
      if (p.libre && reg.libreLocion) continue;
      total++; if (reg.checks[p.id]) hechos++;
    }
  }
  const val = {
    estudio: Math.min(1, minutosEstudio(f) / metaEstudio(f)),
    entreno: ctx.sesion ? progresoGym(f, ctx).ratio : null, // null = hoy no toca gym
    rutinas: total ? hechos / total : 0,
    sueno: valorSueno(reg),
  };
  // Si hoy no hay gym, su peso se reparte entre las demás áreas
  const activas = Object.keys(val).filter((k) => val[k] !== null);
  const suma = activas.reduce((s, k) => s + CONFIG.pesos[k], 0);
  const pct = activas.reduce((s, k) => s + val[k] * CONFIG.pesos[k], 0) / suma * 100;
  return { val, pct: Math.round(pct), rutinas: { total, hechos } };
}

/* ---------- Componentes ---------- */
function anillos(val) {
  const orden = ['estudio', 'entreno', 'rutinas', 'sueno'];
  const ancho = 11, hueco = 3, R = 88;
  let svg = '';
  orden.forEach((k, i) => {
    const r = R - i * (ancho + hueco);
    const c = 2 * Math.PI * r;
    const v = val[k] === null ? 0 : val[k];
    const color = CONFIG.areas[k].color;
    svg += `<circle class="pista" cx="100" cy="100" r="${r}" stroke="${color}" stroke-width="${ancho}"/>`;
    if (val[k] === null) {
      svg += `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${color}" stroke-width="1.5" stroke-dasharray="2 6" opacity=".55"/>`;
    } else {
      svg += `<circle class="arco" cx="100" cy="100" r="${r}" stroke="${color}" stroke-width="${ancho}"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.max(v, 0.001))}" style="--c:${c}"/>`;
    }
  });
  return `<svg class="anillos" viewBox="0 0 200 200" aria-hidden="true">${svg}</svg>`;
}

const rellenar = (txt, ctx) => txt
  .replace('{sesion}', ctx.sesion ? `${ctx.sesion.nombre} · ${ctx.fase.series}, ${ctx.fase.rir}` : '')
  .replace('{champu}', ctx.champu)
  .replace('{estudio}', textoEstudio(ctx.f))
  .replace('{noche}', pasosDeRutina('noche', ctx).length + ' pasos · omega 3, ashwagandha, loción, cara, dientes');

/* ---------- Vista: Hoy ---------- */
// "Día lógico": hasta las 5:00 sigue contando como el día anterior
function hoyReal() {
  const now = ahora();
  const d = new Date(now);
  if (now.getHours() < 5) d.setDate(d.getDate() - 1);
  const mins = now.getHours() * 60 + now.getMinutes() + (now.getHours() < 5 ? 24 * 60 : 0);
  return { f: claveFecha(d), mins, now };
}
// Antes del 21 dic la app está en "vista previa": las pestañas enseñan el lunes 21 sin poder marcar nada
function hoyLogico() {
  const r = hoyReal();
  return r.f < CONFIG.temporadaInicio ? { ...r, f: CONFIG.temporadaInicio, previa: true, fReal: r.f } : r;
}

/* ---------- Vista previa (antes del 21) ---------- */
function vistaPrevia() {
  const { f: hoy } = hoyReal();
  const ini = CONFIG.temporadaInicio;
  const faltan = diasEntre(hoy, ini);
  const ctx = contexto(ini);
  const agenda = agendaDe(ctx).map((x) => ({ ...x, d: rellenar(x.d, ctx) }));
  const frase = CONFIG.frases[((diasEntre(ini, hoy) % CONFIG.frases.length) + CONFIG.frases.length) % CONFIG.frases.length];
  const tienePlan = Object.keys(CONFIG.plan).length > 0;
  const permiso = 'Notification' in window ? Notification.permission : 'no';
  const lista = [
    ['App instalada en el iPhone', matchMedia('(display-mode: standalone)').matches || navigator.standalone, ''],
    ['Plan de estudio cargado', tienePlan, 'Pásaselo a Claude cuando lo tengas'],
    ['Suplementos que faltan', false, 'Pásaselos a Claude'],
    ['Notificaciones activadas', permiso === 'granted', permiso === 'granted' ? '' : 'Pestaña Rutinas → Activar notificaciones'],
    ['Atajo de pasos', Object.keys(pasosGuardados).length > 0, 'Progreso → Configurar el Atajo de pasos'],
  ];
  return `
  <header class="cabecera">
    <p class="fecha">${DIAS[deClave(hoy).getDay()]}, ${deClave(hoy).getDate()} ${MESES[deClave(hoy).getMonth()]}</p>
    <h1>Empieza en ${faltan} ${faltan === 1 ? 'día' : 'días'}</h1>
    <figure class="frase"><blockquote>${frase[0]}</blockquote><figcaption>${frase[1]}</figcaption></figure>
  </header>

  <section class="panel previa-hero">
    <p class="titulo-seccion">Lunes 21 dic · Benidorm</p>
    <div class="previa-num"><strong>${faltan}</strong><span>${faltan === 1 ? 'día' : 'días'}</span></div>
    <p class="suave">Hasta entonces no se puntúa nada ni hay avisos. Puedes mirar las pestañas para ver cómo será.</p>
  </section>

  <section class="panel">
    <p class="titulo-seccion">Antes de empezar</p>
    <ul class="pasos" style="--area:var(--rutinas);margin:0">
      ${lista.map(([t, ok, d]) => `
        <li class="paso ${ok ? 'hecho' : ''}"><div class="paso-btn" style="cursor:default">
          <span class="caja"><svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.2 2.2 4.8-4.9"/></svg></span>
          <span class="paso-txt"><strong>${t}</strong>${!ok && d ? `<small>${d}</small>` : ''}</span>
        </div></li>`).join('')}
    </ul>
  </section>

  <section class="panel">
    <p class="titulo-seccion">Así será el lunes 21</p>
    <ol class="agenda">
      ${agenda.map((x) => `
        <li style="--area:${CONFIG.areas[x.area].color}">
          <time>${x.h}</time><span class="nodo"></span>
          <div><strong>${x.t}</strong><span>${x.d}</span></div>
        </li>`).join('')}
    </ol>
  </section>

  <div class="examenes">
    ${CONFIG.examenes.map((e) => `<div class="ex ${e.prioridad ? 'prio' : ''}"><strong>${diasEntre(hoy, e.f)}</strong><span>${e.n.split(' ')[0]}</span></div>`).join('')}
  </div>`;
}

// Un punto de la agenda está hecho si ya lo has marcado
function hecho(x, reg, ctx) {
  const bloqueOk = () => pasosDeRutina(x.bloque, ctx).every((p) => reg.checks[p.id] || (p.libre && reg.libreLocion));
  if (x.accion === 'levantado') return !!reg.levantado && bloqueOk();
  if (x.area === 'sueno') return !!reg.acostado;
  if (x.bloque) return bloqueOk();
  if (x.area === 'estudio') return minutosEstudio(ctx.f) >= metaEstudio(ctx.f);
  if (x.area === 'entreno') { // 'Salir al gym' = ya has empezado la sesión
    const r = progresoGym(ctx.f, ctx)?.ratio || 0;
    return x.t === 'Entreno' ? r >= 1 : r > 0;
  }
  return false;
}

function vistaHoy() {
  if (hoyLogico().previa) return vistaPrevia();
  const { f, mins } = hoyLogico();
  const ctx = contexto(f);
  const reg = dia(f);
  const p = puntuacion(f);
  const agenda = agendaDe(ctx)
    .map((x) => ({ ...x, d: rellenar(x.d, ctx), accion: x.t === 'Levantarse' ? 'levantado' : x.area === 'sueno' ? 'acostado' : null }));

  // Ahora = lo que toca por hora; si ya está hecho (o estás entre dos franjas), lo siguiente sin hacer
  const finDe = (i) => agenda[i].fin ? minutos(agenda[i].fin) : agenda[i + 1] ? minutos(agenda[i + 1].h) : 29 * 60;
  let iAhora = agenda.findIndex((x, i) => mins >= minutos(x.h) && mins < finDe(i));
  if (iAhora === -1 || hecho(agenda[iAhora], reg, ctx)) {
    const desde = iAhora === -1 ? agenda.findIndex((x) => minutos(x.h) > mins) : iAhora + 1;
    iAhora = desde === -1 ? -1 : agenda.findIndex((x, i) => i >= desde && !hecho(x, reg, ctx));
  }
  const empezado = (x) => mins >= minutos(x.h);

  const saludo = mins < 13 * 60 ? 'Buenos días' : mins < 21 * 60 ? 'Buenas tardes' : 'Buenas noches';
  const frase = CONFIG.frases[((ctx.n % CONFIG.frases.length) + CONFIG.frases.length) % CONFIG.frases.length];
  const examen = CONFIG.examenes.find((e) => e.f >= f);
  const racha = calcularRacha(f);

  const etiquetas = {
    estudio: `${minutosEstudio(f)} de ${metaEstudio(f)} min`,
    entreno: ctx.sesion ? `${ctx.sesion.nombre} · ${progresoGym(f, ctx).hechos} de ${progresoGym(f, ctx).total}` : 'Descanso',
    rutinas: `${p.rutinas.hechos} de ${p.rutinas.total}`,
    sueno: `${reg.levantado || '—'} · ${reg.acostado || '—'}`,
  };

  const textoBoton = (a) => ({
    levantado: 'Me he levantado', acostado: 'Me voy a dormir',
  })[a.accion] || ({ entreno: 'Abrir sesión', estudio: 'Empezar bloque', rutinas: 'Marcar pasos' })[a.area];

  const tarjetaAhora = () => {
    if (estado.bloque) return tarjetaEstudioActivo();
    if (iAhora < 0) return `
      <section class="ahora tranquilo">
        <p class="et">Día cerrado</p>
        <h2>Nada pendiente</h2>
        <p class="d">${(() => { const m = CONFIG.gym[(ctx.sem + 1) % 7]; return `Mañana, ${DIAS[(ctx.sem + 1) % 7]}: ${m ? m.nombre + ' a las 9:00' : 'sin gym'}. Levántate a las ${CONFIG.sueno.levantarse}.`; })()}</p>
      </section>`;
    const a = agenda[iAhora];
    const ya = empezado(a);
    if (a.bloque) return tarjetaRutina(a, ya, f, ctx, reg);
    const accion = a.accion ? `data-accion="${a.accion}"` : '';
    const href = a.accion ? '' : `href="#${a.area}"`;
    return `
      <section class="ahora" style="--area:${CONFIG.areas[a.area].color}">
        <div class="ahora-cab">
          <p class="et"><span class="punto"></span>${ya ? 'Ahora' : 'Siguiente · ' + a.h}</p>
          <p class="area">${CONFIG.areas[a.area].nombre}</p>
        </div>
        <h2>${a.t}</h2>
        <p class="d">${a.d}</p>
        <a class="boton" ${href} ${accion} role="button">${textoBoton(a)}</a>
      </section>`;
  };

  return `
  <header class="cabecera">
    <p class="fecha">${DIAS[ctx.sem]}, ${ctx.d.getDate()} ${MESES[ctx.d.getMonth()]}${ctx.sesion ? ` · Semana ${ctx.semanaGym} · ${ctx.fase.nombre}` : ''}</p>
    <h1>${saludo}, ${CONFIG.nombre}</h1>
    <figure class="frase">
      <blockquote>${frase[0]}</blockquote>
      <figcaption>${frase[1]}</figcaption>
    </figure>
  </header>

  ${ctx.libre ? `<div class="aviso-libre"><strong>Día libre.</strong> No cuenta para la racha ni la rompe.</div>` : ''}

  ${tarjetaAhora()}

  <section class="panel resumen">
    <div class="resumen-cab">
      <p class="titulo-seccion">Hoy</p>
      <p class="racha"><strong>${racha}</strong> ${racha === 1 ? 'día bueno seguido' : 'días buenos seguidos'}</p>
    </div>
    <div class="resumen-cuerpo">
      <div class="anillos-caja">
        ${anillos(p.val)}
        <div class="centro">
          <span class="pct">${p.pct}</span>
          <span class="meta">de ${CONFIG.diaBueno}</span>
        </div>
      </div>
      <ul class="leyenda">
        ${Object.keys(CONFIG.areas).map((k) => `
          <li style="--area:${CONFIG.areas[k].color}">
            <span class="nom"><span class="punto"></span>${CONFIG.areas[k].nombre}</span>
            <span class="valor">${p.val[k] === null ? '—' : Math.round(p.val[k] * 100) + '%'}</span>
            <span class="dato">${etiquetas[k]}</span>
          </li>`).join('')}
      </ul>
    </div>
    <div class="sueno-botones">
      <button data-accion="levantado" class="${reg.levantado ? 'hecho' : ''}"><span>Levantado</span><strong>${reg.levantado || 'Marcar'}</strong></button>
      <button data-accion="acostado" class="${reg.acostado ? 'hecho' : ''}"><span>A dormir</span><strong>${reg.acostado || 'Marcar'}</strong></button>
    </div>
  </section>

  <section class="panel">
    <p class="titulo-seccion">Tu día</p>
    <ol class="agenda">
      ${agenda.map((x, i) => {
        const ok = hecho(x, reg, ctx);
        return `
        <li class="${ok ? 'hecho' : ''} ${i === iAhora ? 'actual' : ''} ${!ok && i !== iAhora && mins >= minutos(x.h) ? 'pasado' : ''}" style="--area:${CONFIG.areas[x.area].color}">
          <time>${x.h}</time>
          <span class="nodo">${ok ? '<svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.2 2.2 4.8-4.9"/></svg>' : ''}</span>
          ${x.bloque ? `<a href="#rutinas/${x.bloque}"><strong>${x.t}</strong><span>${x.d}</span></a>` : `<div><strong>${x.t}</strong><span>${x.d}</span></div>`}
        </li>`; }).join('')}
    </ol>
  </section>

  ${examen ? `
  <section class="panel examen">
    <div>
      <p class="titulo-seccion">Próximo examen</p>
      <strong>${examen.n}</strong>
      <span>${DIAS[deClave(examen.f).getDay()]} ${deClave(examen.f).getDate()} ${MESES[deClave(examen.f).getMonth()]} · 12:00</span>
    </div>
    <div class="cuenta"><span>${diasEntre(f, examen.f)}</span><small>días</small></div>
  </section>` : ''}
  ${hojaCierre()}`;
}

// Marcar un paso: se ve al momento; la pantalla se recoloca un instante después
let repintado;
function repintarPronto(ms = 450) { clearTimeout(repintado); repintado = setTimeout(() => pintar(false), ms); }
document.addEventListener('click', (e) => {
  const paso = e.target.closest('[data-paso]');
  const libre = e.target.closest('[data-libre]');
  const todo = e.target.closest('[data-todo]');
  if (paso) {
    const reg = dia(paso.dataset.f);
    const id = paso.dataset.paso;
    if (reg.checks[id]) delete reg.checks[id]; else reg.checks[id] = Date.now();
    const li = paso.closest('.paso');
    li.classList.toggle('hecho', !!reg.checks[id]);
    paso.setAttribute('aria-pressed', !!reg.checks[id]);
    // Si con este toque se completa el bloque, se deja ver un momento antes de pasar a lo siguiente
    const lista = paso.closest('.pasos');
    const completo = lista && [...lista.querySelectorAll('.paso')].every((x) => x.classList.contains('hecho') || x.classList.contains('libre'));
    guardar(); repintarPronto(completo ? 900 : 450);
  } else if (libre) {
    const reg = dia(libre.dataset.libre);
    if (reg.libreLocion) delete reg.libreLocion; else { reg.libreLocion = true; delete reg.checks['n-locion']; }
    guardar(); pintar(false);
  } else if (todo) {
    const f = todo.dataset.f, reg = dia(f);
    const ctx = contexto(f);
    for (const p of pasosDeRutina(todo.dataset.todo, ctx)) if (!(p.libre && reg.libreLocion)) reg.checks[p.id] ||= Date.now();
    document.querySelectorAll(`.ahora .paso`).forEach((li) => { if (!li.classList.contains('libre')) li.classList.add('hecho'); });
    guardar(); repintarPronto(900);
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.aviso) ajustes.avisos[t.dataset.aviso] = t.checked;
  else if (t.dataset.hora) { if (t.value) ajustes.horas[t.dataset.hora] = t.value; }
  else if ('insistir' in t.dataset) ajustes.insistir = t.checked;
  else return;
  guardar(); pintar(false);
  programarAvisosPronto(); // las horas nuevas se mandan a Supabase
});

// Botones que guardan algo (sueño). Tocar otra vez un botón ya marcado lo borra.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-accion]');
  if (!b) return;
  e.preventDefault();
  const { f, now } = hoyLogico();
  const reg = dia(f);
  const k = b.dataset.accion;
  if (reg[k] && b.tagName === 'BUTTON') {
    if (!confirm('¿Borrar la hora marcada?')) return;
    delete reg[k];
  } else {
    reg[k] = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    if (k === 'acostado') cierreAbierto = true; // mini cierre del día
  }
  guardar();
  pintar(false);
});

/* ---------- Rutinas ---------- */
function filaPaso(p, reg, f) {
  const ok = !!reg.checks[p.id];
  const libre = p.libre && reg.libreLocion;
  let extra = '';
  if (p.libre) {
    const usada = locionLibreUsada(f);
    if (reg.libreLocion) extra = `<button class="mini" data-libre="${f}">Deshacer descanso</button>`;
    else if (!ok && !usada) extra = `<button class="mini" data-libre="${f}">Hoy descanso</button>`;
    else if (!ok && usada) extra = `<span class="mini-txt">Descanso usado el ${DIAS[deClave(usada).getDay()]}</span>`;
  }
  return `
    <li class="paso ${ok ? 'hecho' : ''} ${libre ? 'libre' : ''}">
      <button class="paso-btn" data-paso="${p.id}" data-f="${f}" aria-pressed="${ok}" ${libre ? 'disabled' : ''}>
        <span class="caja"><svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.2 2.2 4.8-4.9"/></svg></span>
        <span class="paso-txt"><strong>${p.t}</strong>${libre ? '<small>Noche de descanso</small>' : p.d ? `<small>${p.d}</small>` : ''}</span>
      </button>
      ${extra}
    </li>`;
}

function progresoBloque(bloque, ctx, reg) {
  const pasos = pasosDeRutina(bloque, ctx);
  const cuentan = pasos.filter((p) => !(p.libre && reg.libreLocion));
  return { pasos, hechos: cuentan.filter((p) => reg.checks[p.id]).length, total: cuentan.length };
}

function tarjetaRutina(a, ya, f, ctx, reg) {
  const { pasos, hechos, total } = progresoBloque(a.bloque, ctx, reg);
  const levantarse = a.accion === 'levantado' && !reg.levantado;
  return `
    <section class="ahora" style="--area:${CONFIG.areas[a.area].color}">
      <div class="ahora-cab">
        <p class="et"><span class="punto"></span>${ya ? 'Ahora' : 'Siguiente · ' + a.h}</p>
        <p class="area">${hechos} de ${total}</p>
      </div>
      <h2>${a.bloque === 'desayuno' ? 'Suplementos' : a.t}</h2>
      ${levantarse ? `<a class="boton" data-accion="levantado" role="button">Me he levantado</a>` : ''}
      <ul class="pasos">${pasos.map((p) => filaPaso(p, reg, f)).join('')}</ul>
      ${hechos < total ? `<button class="boton secundario" data-todo="${a.bloque}" data-f="${f}">Todo hecho</button>` : ''}
    </section>`;
}

function vistaRutinas(foco) {
  const { f } = hoyLogico();
  const ctx = contexto(f);
  const reg = dia(f);
  const tipo = tipoDia(ctx);
  const agenda = agendaDe(ctx);
  const p = puntuacion(f);
  const fijo = { manana: true };
  return `
  <header class="cabecera">
    <p class="fecha">${DIAS[ctx.sem]}, ${ctx.d.getDate()} ${MESES[ctx.d.getMonth()]} · ${tipo === 'gym' ? 'Día de gym' : 'Sin gym'}</p>
    <h1>Rutinas</h1>
    <p class="sub">${p.rutinas.hechos} de ${p.rutinas.total} pasos hechos hoy</p>
  </header>
  ${panelNotificaciones()}

  ${agenda.filter((x) => x.bloque).map((x) => x.bloque).map((b) => {
    const item = agenda.find((x) => x.bloque === b);
    if (!item) return ''; // hoy no toca (pre-entreno sin gym, tomas de carga fuera del 21-25)
    const { pasos, hechos, total } = progresoBloque(b, ctx, reg);
    const avisoOn = ajustes.avisos[b] !== false;
    const enGym = CONFIG.agenda.gym.find((x) => x.bloque === b);
    const enDesc = CONFIG.agenda.descanso.find((x) => x.bloque === b);
    const hGym = ajustes.horas[`gym:${b}`] || enGym?.h;
    const hDesc = ajustes.horas[`descanso:${b}`] || enDesc?.h;
    return `
    <section class="panel bloque ${hechos === total ? 'completo' : ''} ${foco === b ? 'enfocado' : ''}" id="b-${b}" style="--area:var(--rutinas)">
      <div class="bloque-cab">
        <div>
          <p class="titulo-seccion">${item.h}</p>
          <h2>${b === 'desayuno' ? 'Suplementos' : CONFIG.rutinas[b].nombre}</h2>
        </div>
        <span class="contador">${hechos}/${total}</span>
      </div>
      <ul class="pasos">${pasos.map((x) => filaPaso(x, reg, f)).join('')}</ul>
      <div class="aviso-cfg">
        <label class="interruptor">
          <input type="checkbox" data-aviso="${b}" ${avisoOn ? 'checked' : ''}>
          <span class="pista-int"></span>
          <span>Aviso</span>
        </label>
        ${!fijo[b] ? `
          ${enGym ? `<label class="hora"><span>${enDesc ? 'L-V' : 'Gym'}</span><input type="time" value="${hGym}" data-hora="gym:${b}" ${avisoOn ? '' : 'disabled'}></label>` : ''}
          ${enDesc ? `<label class="hora"><span>S-D</span><input type="time" value="${hDesc}" data-hora="descanso:${b}" ${avisoOn ? '' : 'disabled'}></label>` : ''}`
        : `<span class="hora-fija">Con el despertador · ${CONFIG.sueno.levantarse}</span>`}
      </div>
    </section>`;
  }).join('')}

  <section class="panel">
    <label class="interruptor fila">
      <span><strong>Insistir si no marcas</strong><small>Un segundo aviso a los 30 min si el bloque sigue sin marcar.</small></span>
      <input type="checkbox" data-insistir ${ajustes.insistir ? 'checked' : ''}>
      <span class="pista-int"></span>
    </label>
  </section>

  <section class="panel">
    <p class="titulo-seccion">Para tener a la vista</p>
    <ul class="recordar">
      <li>No tocar ni reventar granos.</li>
      <li>Nada de esponjas ásperas ni guante de crin, tampoco en los brazos.</li>
      <li>Agua tibia, nunca muy caliente.</li>
      <li>CeraVe SA y la esponja, nunca en la cara.</li>
      <li>No añadir productos nuevos antes de 12 semanas (15 mar).</li>
      <li>Si te haces una analítica, avisa de que tomas biotina.</li>
    </ul>
  </section>`;
}

function calcularRacha(hoy) {
  // Días buenos seguidos hasta ayer (+ hoy si ya lo es). Los días libres se saltan.
  let n = 0;
  const d = deClave(hoy);
  if (puntuacion(hoy).pct >= CONFIG.diaBueno) n++;
  for (let i = 0; i < 400; i++) {
    d.setDate(d.getDate() - 1);
    const f = claveFecha(d);
    if (f < CONFIG.temporadaInicio) break;
    if (CONFIG.diasLibres.includes(f)) continue;
    if (puntuacion(f).pct >= CONFIG.diaBueno) n++; else break;
  }
  return n;
}

/* ---------- Secciones aún por construir ---------- */
const pendientes = {
  estudio: ['Estudio', 'Paso 4: plan del día, pomodoro estricto y bloqueo con Modo concentración.'],
  entreno: ['Entreno', 'Paso 3: tu rutina de 5 días con series, pesos y descansos.'],
  rutinas: ['Rutinas', 'Paso 2: higiene y skincare para ir marcando.'],
  progreso: ['Progreso', 'Paso 5: racha, calendario y resumen semanal.'],
};
const vistaPendiente = ([t, d]) => `
  <header class="cabecera"><h1>${t}</h1></header>
  <section class="panel vacio"><p>${d}</p><p class="suave">Lo construimos juntos en el siguiente paso.</p></section>`;

/* ---------- Navegación ---------- */
function pintar(subir = true) {
  if (document.body.classList.contains('sin-sesion')) return; // pantalla de login
  const [tab, sub] = (location.hash || '#hoy').slice(1).split('/');
  const vista = document.getElementById('vista');
  vista.classList.toggle('entrada', subir); // los anillos solo se animan al entrar, no al marcar
  vista.innerHTML = tab === 'hoy' ? vistaHoy() : tab === 'rutinas' ? vistaRutinas(sub) : tab === 'entreno' ? vistaEntreno() : tab === 'estudio' ? vistaEstudio() : tab === 'progreso' ? vistaProgreso()
    : vistaPendiente(pendientes[tab] || pendientes.estudio);
  // En el gym y durante un bloque de estudio la pantalla no se apaga
  pantallaEncendida(tab === 'entreno' || (tab === 'estudio' && estado.bloque?.fase === 'enCurso'));
  // Antes del 21: las pestañas enseñan el lunes 21 en modo solo lectura
  const previa = hoyLogico().previa && !['hoy', 'progreso'].includes(tab);
  vista.classList.toggle('previa', previa);
  if (previa) vista.insertAdjacentHTML('afterbegin', `<div class="aviso-previa">Vista previa del lunes 21. Desde ese día podrás marcarlo todo.</div>`);
  if (sub) { document.getElementById('b-' + sub)?.scrollIntoView({ block: 'start' }); subir = false; }
  document.querySelectorAll('.tabbar a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (subir) window.scrollTo(0, 0);
}
addEventListener('hashchange', () => pintar());
// Arranque: login (si hace falta), comprobar bloques a medias y pintar (nube.js)
iniciar();
// Cada minuto se refresca "Ahora" sin moverte de donde estás
setInterval(() => { if ((location.hash || '#hoy') === '#hoy') pintar(false); }, 60000);
