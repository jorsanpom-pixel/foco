// Foco — Progreso: racha, calendario, estudio, fuerza, pasos, resumen semanal y cierre del día.

const FIN_TEMPORADA = '2027-01-24'; // domingo después del último examen
let diaSel = null;   // día tocado en el calendario
let barraSel = null; // barra tocada en una gráfica ("grafica|indice")

const sumarDias = (f, n) => { const d = deClave(f); d.setDate(d.getDate() + n); return claveFecha(d); };
const lunesDe = (f) => { const d = deClave(f); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return claveFecha(d); };
const diasDesde = (a, b) => { const r = []; for (let f = a; f <= b; f = sumarDias(f, 1)) r.push(f); return r; };
const fCorta = (f) => `${DIAS[deClave(f).getDay()].slice(0, 3)} ${deClave(f).getDate()}`;
const conDatos = (f) => { const r = estado.dias[f]; return !!r && (Object.keys(r.checks || {}).length || r.gym || r.bloques?.length || r.levantado || r.acostado); };

function mejorRacha(hasta) {
  let mejor = 0, actual = 0;
  for (const f of diasDesde(CONFIG.temporadaInicio, hasta)) {
    if (CONFIG.diasLibres.includes(f)) continue;
    if (puntuacion(f).pct >= CONFIG.diaBueno) { actual++; mejor = Math.max(mejor, actual); }
    else if (f < hasta) actual = 0;
  }
  return mejor;
}

/* ---------- Gráficas sencillas ---------- */
// Barras de una serie. valores: [{et, v, f}] · meta opcional (línea discontinua)
function barras(id, valores, { color, meta, unidad, fmt = (v) => v }) {
  const max = Math.max(meta || 0, ...valores.map((x) => x.v), 1);
  const sel = barraSel?.startsWith(id + '|') ? Number(barraSel.split('|')[1]) : null;
  const info = sel != null ? valores[sel] : null;
  return `
    <div class="grafica" style="--color:${color}">
      <div class="barras">
        ${meta ? `<span class="meta-linea" style="bottom:${(meta / max) * 100}%"><small>${fmt(meta)} ${unidad}</small></span>` : ''}
        ${valores.map((x, i) => `
          <button class="barra ${i === sel ? 'sel' : ''} ${x.v === 0 ? 'cero' : ''}" data-barra="${id}|${i}" aria-label="${x.et}: ${fmt(x.v)} ${unidad}">
            <span style="height:${Math.max(x.v ? 3 : 0, (x.v / max) * 100)}%"></span>
          </button>`).join('')}
      </div>
      <div class="ejes">${valores.map((x) => `<span>${x.et}</span>`).join('')}</div>
      <p class="tip">${info ? `<strong>${fmt(info.v)} ${unidad}</strong> · ${info.f ? fCorta(info.f) : info.et}` : 'Toca una barra para ver el dato'}</p>
    </div>`;
}

// Línea pequeña para la evolución de un ejercicio
function linea(puntos, color) {
  if (puntos.length < 2) return '';
  const w = 120, h = 36, min = Math.min(...puntos), max = Math.max(...puntos), rango = max - min || 1;
  const xy = puntos.map((v, i) => [(i / (puntos.length - 1)) * (w - 8) + 4, h - 4 - ((v - min) / rango) * (h - 8)]);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <polyline points="${xy.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${xy.at(-1)[0]}" cy="${xy.at(-1)[1]}" r="3.5" fill="${color}" stroke="var(--panel)" stroke-width="2"/>
  </svg>`;
}

/* ---------- Resumen semanal ---------- */
function datosSemana(lunes) {
  const dias = diasDesde(lunes, sumarDias(lunes, 6));
  const hoy = hoyLogico().f;
  // Solo días ya cerrados (hoy aún no ha terminado) y que no sean libres
  const cuentan = dias.filter((f) => !CONFIG.diasLibres.includes(f) && f < hoy && f >= CONFIG.temporadaInicio);
  if (!cuentan.length) cuentan.push(lunes);
  const pcts = cuentan.map((f) => ({ f, p: puntuacion(f).pct }));
  const orden = [...pcts].sort((a, b) => b.p - a.p);
  return {
    media: Math.round(pcts.reduce((s, x) => s + x.p, 0) / (pcts.length || 1)),
    buenos: pcts.filter((x) => x.p >= CONFIG.diaBueno).length, total: cuentan.length,
    estudio: dias.reduce((s, f) => s + minutosEstudio(f), 0),
    rotos: dias.reduce((s, f) => s + bloquesDe(f).filter((b) => b.estado === 'roto').length, 0),
    sesiones: dias.filter((f) => (progresoGym(f)?.ratio || 0) >= 0.8).length,
    mejor: orden[0], peor: orden.at(-1),
  };
}

function tarjetaSemana(lunes, editable) {
  const s = datosSemana(lunes);
  const r = (estado.semanas ||= {})[lunes] || {};
  const preg = [
    ['bien', '¿Qué salió bien?', 'Lo que quieres repetir'],
    ['fallo', '¿Qué falló y por qué?', 'Sin culpa: qué estaba en tu mano'],
    ['cambio', '¿Qué cambias la semana que viene?', 'Un solo cambio concreto'],
  ];
  return `
    <section class="panel semana">
      <p class="titulo-seccion">Semana del ${deClave(lunes).getDate()} ${MESES[deClave(lunes).getMonth()]}</p>
      <div class="semana-datos">
        <div><strong>${s.media}%</strong><span>media</span></div>
        <div><strong>${s.buenos}/${s.total}</strong><span>días buenos</span></div>
        <div><strong>${Math.round(s.estudio / 6) / 10} h</strong><span>estudio</span></div>
        <div><strong>${s.sesiones}</strong><span>sesiones gym</span></div>
      </div>
      <p class="semana-extremos">Mejor día: <strong>${fCorta(s.mejor.f)} (${s.mejor.p}%)</strong> · Peor: <strong>${fCorta(s.peor.f)} (${s.peor.p}%)</strong>${s.rotos ? ` · ${s.rotos} bloques rotos` : ''}</p>
      ${editable ? `
        <p class="estoica">«Examina tu día cada noche.» Séneca lo hacía; tú, una vez por semana.</p>
        ${preg.map(([k, t, ph]) => `
          <label class="reflexion"><span>${t}</span>
            <textarea rows="2" placeholder="${ph}" data-semana="${lunes}|${k}">${r[k] || ''}</textarea>
          </label>`).join('')}` : r.cambio ? `<p class="semana-cambio"><span>Tu cambio para esta semana</span>${r.cambio}</p>` : ''}
    </section>`;
}

/* ---------- Vista Progreso ---------- */
function vistaProgreso() {
  const { f: hoy, mins } = hoyLogico();
  const ctx = contexto(hoy);
  const racha = calcularRacha(hoy);
  const mejor = Math.max(racha, mejorRacha(hoy));

  // Calendario de la temporada, empezando en lunes
  const ini = lunesDe(CONFIG.temporadaInicio);
  const celdas = diasDesde(ini, FIN_TEMPORADA).map((f) => {
    const antes = f < CONFIG.temporadaInicio;
    const futuro = f > hoy;
    const libre = CONFIG.diasLibres.includes(f);
    const examen = CONFIG.examenes.find((e) => e.f === f);
    const p = !antes && !futuro ? puntuacion(f).pct : null;
    const nivel = p == null ? '' : p >= CONFIG.diaBueno ? 'n4' : p >= 60 ? 'n3' : p >= 30 ? 'n2' : p > 0 ? 'n1' : 'n0';
    return `<button class="dia-cal ${nivel} ${antes ? 'fuera' : ''} ${futuro ? 'futuro' : ''} ${libre ? 'libre' : ''} ${f === hoy ? 'hoy' : ''} ${f === diaSel ? 'sel' : ''}"
      data-dia="${f}" ${antes ? 'disabled' : ''} aria-label="${fCorta(f)}${p != null ? ': ' + p + '%' : ''}${libre ? ', libre' : ''}${examen ? ', examen ' + examen.n : ''}">
      <span>${deClave(f).getDate()}</span>${examen ? '<i></i>' : ''}</button>`;
  }).join('');

  // Detalle del día tocado
  let detalle = '';
  if (diaSel) {
    const p = puntuacion(diaSel);
    const ex = CONFIG.examenes.find((e) => e.f === diaSel);
    detalle = `
      <div class="detalle-dia">
        <div class="detalle-cab"><strong>${DIAS[deClave(diaSel).getDay()]} ${deClave(diaSel).getDate()} ${MESES[deClave(diaSel).getMonth()]}</strong>
          <span>${diaSel > hoy ? (ex ? 'Examen: ' + ex.n : 'Aún no ha llegado') : CONFIG.diasLibres.includes(diaSel) ? 'Día libre' : p.pct + '%'}</span></div>
        ${diaSel <= hoy ? `<ul>${Object.keys(CONFIG.areas).map((k) => `<li style="--area:${CONFIG.areas[k].color}"><span class="punto"></span>${CONFIG.areas[k].nombre}<b>${p.val[k] === null ? '—' : Math.round(p.val[k] * 100) + '%'}</b></li>`).join('')}</ul>` : ''}
        ${estado.dias[diaSel]?.reflexion ? `<p class="detalle-ref">«${estado.dias[diaSel].reflexion}»</p>` : ''}
      </div>`;
  }

  // Estudio: últimos 7 días + por asignatura
  const ult7 = diasDesde(sumarDias(hoy, -6), hoy);
  const estudio7 = ult7.map((f) => ({ et: DIAS[deClave(f).getDay()].slice(0, 1).toUpperCase(), v: minutosEstudio(f), f }));
  const todos = diasDesde(CONFIG.temporadaInicio, hoy);
  const bloques = todos.flatMap((f) => bloquesDe(f));
  const porAsig = {};
  bloques.filter((b) => b.estado === 'ok').forEach((b) => { porAsig[b.asig] = (porAsig[b.asig] || 0) + b.min; });
  const asigs = Object.entries(porAsig).sort((a, b) => b[1] - a[1]);
  const maxAsig = Math.max(1, ...asigs.map((x) => x[1]));
  const ok = bloques.filter((b) => b.estado === 'ok');
  const cumplidos = ok.filter((b) => b.cumplido === 'si').length + ok.filter((b) => b.cumplido === 'medias').length / 2;

  // Fuerza: básicos (los dos primeros de cada sesión)
  const basicos = [];
  Object.values(CONFIG.gym).forEach((s) => s.ejercicios.filter((e) => e[3]).forEach((e) => { if (!basicos.includes(e[0])) basicos.push(e[0]); }));
  const fechasGym = Object.keys(estado.dias).filter((k) => estado.dias[k].gym).sort();
  const fuerza = basicos.map((n) => {
    const id = slug(n);
    const hist = fechasGym.map((k) => {
      const sets = estado.dias[k].gym.ej?.[id]?.filter((x) => x?.ok && x.kg);
      if (!sets?.length) return null;
      const top = sets.reduce((a, b) => (b.kg > a.kg || (b.kg === a.kg && b.reps > a.reps) ? b : a));
      return { f: k, kg: top.kg, reps: top.reps, e1rm: top.kg * (1 + top.reps / 30) };
    }).filter(Boolean);
    return { n, hist };
  }).filter((x) => x.hist.length);

  // Pasos
  const pasos7 = ult7.map((f) => ({ et: DIAS[deClave(f).getDay()].slice(0, 1).toUpperCase(), v: pasosDe(f), f }));
  const hayPasos = pasos7.some((x) => x.v);

  // Resumen semanal: el domingo la semana actual (editable); el resto, la anterior
  const domingo = ctx.sem === 0;
  const lunesResumen = domingo ? lunesDe(hoy) : sumarDias(lunesDe(hoy), -7);
  const haySemana = lunesResumen >= lunesDe(CONFIG.temporadaInicio) && sumarDias(lunesResumen, 6) >= CONFIG.temporadaInicio;

  return `
  <header class="cabecera">
    <p class="fecha">Temporada · ${diasEntre(CONFIG.temporadaInicio, hoy) + 1 > 0 ? 'día ' + (diasEntre(CONFIG.temporadaInicio, hoy) + 1) : 'empieza el 21 dic'}</p>
    <h1>Progreso</h1>
  </header>

  <section class="panel">
    <div class="rachas">
      <div><strong>${racha}</strong><span>${racha === 1 ? 'día bueno seguido' : 'días buenos seguidos'}</span></div>
      <div><strong>${mejor}</strong><span>mejor racha</span></div>
    </div>
    <div class="cal-cab">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="calendario">${celdas}</div>
    <div class="cal-leyenda">
      <span><i class="n1"></i><i class="n2"></i><i class="n3"></i><i class="n4"></i> menos → día bueno</span>
      <span><i class="libre"></i> libre</span>
      <span><i class="exam"></i> examen</span>
    </div>
    ${detalle}
  </section>

  ${haySemana ? tarjetaSemana(lunesResumen, domingo) : ''}

  <section class="panel">
    <p class="titulo-seccion">Estudio · últimos 7 días</p>
    ${barras('estudio', estudio7, { color: 'var(--estudio)', meta: metaEstudio(hoy), unidad: 'min' })}
    <div class="stats3">
      <div><strong>${Math.round(ok.reduce((s, b) => s + b.min, 0) / 6) / 10} h</strong><span>en la temporada</span></div>
      <div><strong>${ok.length}<small>/${bloques.length}</small></strong><span>bloques completos</span></div>
      <div><strong>${ok.length ? Math.round((cumplidos / ok.length) * 100) : 0}%</strong><span>objetivos cumplidos</span></div>
    </div>
    ${asigs.length ? `
      <ul class="asigs">
        ${asigs.map(([a, m]) => `<li><span>${a}</span><div class="barra-asig"><span style="width:${(m / maxAsig) * 100}%"></span></div><b>${Math.round(m / 6) / 10} h</b></li>`).join('')}
      </ul>` : ''}
  </section>

  <section class="panel">
    <p class="titulo-seccion">Fuerza · ejercicios básicos</p>
    ${fuerza.length ? `
      <ul class="fuerza">
        ${fuerza.map((x) => {
          const u = x.hist.at(-1), primero = x.hist[0];
          const record = x.hist.length > 1 && u.e1rm >= Math.max(...x.hist.map((h) => h.e1rm));
          return `<li>
            <div><strong>${x.n}</strong><span>${fmtKg(u.kg)} kg × ${u.reps}${x.hist.length > 1 ? ` · desde ${fmtKg(primero.kg)} kg` : ''}</span></div>
            ${linea(x.hist.map((h) => h.e1rm), 'var(--entreno)')}
            ${record ? '<em>Récord</em>' : ''}
          </li>`; }).join('')}
      </ul>
      <p class="nota">La línea es tu fuerza estimada (peso y reps combinados), así se compara aunque cambies de rango.</p>` :
      '<p class="suave" style="font-size:14px">Aparecerá cuando registres tus primeras sesiones.</p>'}
  </section>

  <section class="panel">
    <p class="titulo-seccion">Pasos · últimos 7 días</p>
    ${hayPasos ? barras('pasos', pasos7, { color: 'var(--rutinas)', meta: 8000, unidad: 'pasos', fmt: (v) => v.toLocaleString('es-ES') })
      : '<p class="suave" style="font-size:14px">Llegarán solos desde Salud cuando configures el Atajo del iPhone (aquí debajo).</p>'}
  </section>
  ${guiaAtajo()}
  ${panelCuenta()}`;
}

/* ---------- Cierre del día ---------- */
let cierreAbierto = false;
const PREGUNTAS_CIERRE = [
  '¿Qué hiciste hoy que te acerca a quien quieres ser?',
  '¿Qué dependía de ti hoy, y lo hiciste?',
  '¿En qué fuiste mejor que ayer?',
  '¿Qué harías distinto si repitieras el día?',
];

function hojaCierre() {
  if (!cierreAbierto) return '';
  const { f } = hoyLogico();
  const ctx = contexto(f);
  const p = puntuacion(f);
  const reg = dia(f);
  const pendientes = [];
  if (p.val.estudio < 1) pendientes.push(`Estudio: ${minutosEstudio(f)} de ${metaEstudio(f)} min`);
  if (p.val.entreno !== null && p.val.entreno < 1) pendientes.push(`Entreno: ${progresoGym(f).hechos} de ${progresoGym(f).total}`);
  for (const b of Object.keys(CONFIG.rutinas)) {
    const pr = progresoBloque(b, ctx, reg);
    if (pr.hechos < pr.total) pendientes.push(`${b === 'desayuno' ? 'Suplementos' : CONFIG.rutinas[b].nombre}: ${pr.total - pr.hechos} sin marcar`);
  }
  const pregunta = PREGUNTAS_CIERRE[((ctx.n % PREGUNTAS_CIERRE.length) + PREGUNTAS_CIERRE.length) % PREGUNTAS_CIERRE.length];
  return `
    <div class="velo" data-cierre="cerrar"></div>
    <section class="hoja" role="dialog" aria-label="Cierre del día">
      <p class="titulo-seccion">Cierre del día</p>
      <div class="hoja-pct"><strong>${p.pct}%</strong><span>${ctx.libre ? 'Día libre' : p.pct >= CONFIG.diaBueno ? 'Día bueno. Suma a la racha.' : `Te faltó ${CONFIG.diaBueno - p.pct} % para un día bueno.`}</span></div>
      ${pendientes.length ? `<ul class="pendientes">${pendientes.map((x) => `<li>${x}</li>`).join('')}</ul>` : '<p class="suave">Nada pendiente. Bien hecho.</p>'}
      <label class="reflexion"><span>${pregunta}</span>
        <textarea rows="2" placeholder="Una línea basta (opcional)" data-reflexion="${f}">${reg.reflexion || ''}</textarea>
      </label>
      <button class="boton" data-cierre="cerrar" style="--area:var(--sueno)">Buenas noches</button>
    </section>`;
}

/* ---------- Toques ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-dia],[data-barra],[data-cierre]');
  if (!t) return;
  if (t.dataset.dia) { diaSel = diaSel === t.dataset.dia ? null : t.dataset.dia; pintar(false); }
  else if (t.dataset.barra) { barraSel = barraSel === t.dataset.barra ? null : t.dataset.barra; pintar(false); }
  else if (t.dataset.cierre) { cierreAbierto = false; pintar(false); }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.semana) { const [l, k] = t.dataset.semana.split('|'); ((estado.semanas ||= {})[l] ||= {})[k] = t.value; guardar(); }
  else if (t.dataset.reflexion) { dia(t.dataset.reflexion).reflexion = t.value; guardar(); }
});
