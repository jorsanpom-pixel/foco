// Foco — Entreno: sesión del día, series precargadas, RIR, descanso y doble progresión.
// Usa funciones de app.js (dia, contexto, guardar, pintar…), que ya existen cuando esto se ejecuta.

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rango = (r) => { const [a, b] = String(r).split('-').map(Number); return [a, b || a]; };
const fmtKg = (kg) => (kg == null ? '—' : kg === 0 ? 'PC' : String(kg).replace('.', ','));

/* ---------- Lógica ---------- */
function seriesSegunFase(n, fase) {
  if (fase.nombre === 'Reentrada') return 2;
  if (fase.nombre === 'Descarga') return Math.ceil(n / 2);
  return n;
}

// RIR máximo para dar la serie por "cumplida" en cada fase
function rirMaximo(ej, fase) {
  if (fase.nombre === 'Progresión') return ej.basico ? 2 : 1;
  if (fase.nombre === 'Series completas') return 2;
  return 4;
}

function ejerciciosDe(ctx) {
  if (!ctx.sesion) return [];
  return ctx.sesion.ejercicios.map(([n, s, r, basico], i) => ({
    id: slug(n), n, i, rango: rango(r), textoRango: r, basico: !!basico,
    series: seriesSegunFase(s, ctx.fase),
    descanso: basico ? 150 : 75,
    paso: /mancuerna/i.test(n) ? 1 : 2.5,            // escalón de los botones +/−
    subida: /mancuerna/i.test(n) ? 2 : 2.5,          // subida de peso en la doble progresión
  }));
}

// Última sesión (antes de f) en la que hiciste ese ejercicio
function ultimaVez(id, f) {
  const fechas = Object.keys(estado.dias).filter((k) => k < f).sort().reverse();
  for (const k of fechas) {
    const sets = estado.dias[k].gym?.ej?.[id]?.filter((x) => x?.ok);
    if (sets?.length) return { f: k, sets };
  }
  return null;
}

// Lo que se precarga en cada serie y si toca subir peso
function objetivo(ej, ctx, f) {
  const ult = ultimaVez(ej.id, f);
  if (!ult) return { sube: false, ult: null, serie: () => ({ kg: null, reps: ej.rango[0] }) };
  const [min, max] = ej.rango;
  const ultima = ult.sets.at(-1);
  const kgBase = Math.max(...ult.sets.map((x) => x.kg || 0));
  const todasAlTope = ult.sets.length >= Math.min(ej.series, 2) && ult.sets.every((x) => x.reps >= max);
  const rirOk = ultima.rir == null || ultima.rir <= rirMaximo(ej, ctx.fase);
  const sube = todasAlTope && rirOk && ctx.fase.nombre !== 'Descarga' && kgBase > 0;
  return {
    sube, ult, kgNuevo: sube ? kgBase + ej.subida : null,
    serie: (i) => sube
      ? { kg: kgBase + ej.subida, reps: min }
      : { kg: ult.sets[i]?.kg ?? ultima.kg, reps: ult.sets[i]?.reps ?? ultima.reps },
  };
}

const regGym = (f) => { const r = dia(f); return (r.gym ||= { ej: {} }); };

// Lo que se ve en cada serie: lo que hayas tocado, o lo precargado
function valorSerie(ej, i, f, obj) {
  const g = estado.dias[f]?.gym?.ej?.[ej.id]?.[i];
  const base = obj.serie(i);
  return { kg: g?.kg ?? base.kg, reps: g?.reps ?? base.reps, ok: !!g?.ok, rir: g?.rir };
}

// Progreso de la sesión: calentamiento + series + cardio
function progresoGym(f, ctx = contexto(f)) {
  if (!ctx.sesion) return null;
  const g = estado.dias[f]?.gym || { ej: {} };
  let total = 1, hechos = g.calentamiento ? 1 : 0;
  for (const ej of ejerciciosDe(ctx)) {
    total += ej.series;
    hechos += (g.ej[ej.id] || []).slice(0, ej.series).filter((x) => x?.ok).length;
  }
  if (ctx.sesion.cardio) { total++; if (g.cardio) hechos++; }
  return { hechos, total, ratio: hechos / total };
}

/* ---------- Vista ---------- */
let ejAbierto = null; // qué tarjeta de ejercicio está desplegada

function vistaEntreno() {
  const { f } = hoyLogico();
  const ctx = contexto(f);
  const g = estado.dias[f]?.gym || { ej: {} };

  if (!ctx.sesion) {
    return `
    <header class="cabecera">
      <p class="fecha">${DIAS[ctx.sem]}, ${ctx.d.getDate()} ${MESES[ctx.d.getMonth()]}</p>
      <h1>Descanso</h1>
      <p class="sub">Hoy no toca gym. Si mueves una sesión (por ejemplo, el viernes festivo), elígela aquí.</p>
    </header>
    <section class="panel">
      <p class="titulo-seccion">Hacer una sesión hoy</p>
      <div class="elegir-sesion">
        ${Object.entries(CONFIG.gym).map(([k, s]) => `<button class="mini" data-sesion="${k}">${s.nombre}</button>`).join('')}
      </div>
    </section>`;
  }

  const ejercicios = ejerciciosDe(ctx);
  const prog = progresoGym(f, ctx);
  const completo = (ej) => (g.ej[ej.id] || []).slice(0, ej.series).filter((x) => x?.ok).length >= ej.series;
  if (!ejAbierto || !ejercicios.some((e) => e.id === ejAbierto)) ejAbierto = ejercicios.find((e) => !completo(e))?.id || null;

  const tarjeta = (ej) => {
    const obj = objetivo(ej, ctx, f);
    const abierto = ej.id === ejAbierto;
    const hechas = (g.ej[ej.id] || []).slice(0, ej.series).filter((x) => x?.ok);
    const ok = hechas.length >= ej.series;
    const resumen = ok
      ? hechas.map((x) => `${fmtKg(x.kg)}×${x.reps}`).join(' · ')
      : `${ej.series} × ${ej.textoRango}${obj.ult ? ` · ${fmtKg(obj.sube ? obj.kgNuevo : obj.serie(0).kg)} kg` : ''}`;
    let cuerpo = '';
    if (abierto) {
      const filas = [];
      for (let i = 0; i < ej.series; i++) {
        const v = valorSerie(ej, i, f, obj);
        const ultimaSerie = i === ej.series - 1;
        filas.push(`
          <div class="serie ${v.ok ? 'ok' : ''}">
            <span class="serie-n">${i + 1}</span>
            <div class="stepper">
              <button data-ajuste="${ej.id}|${i}|kg|-1" aria-label="Menos peso">−</button>
              <label><input inputmode="decimal" value="${v.kg ?? ''}" placeholder="kg" data-campo="${ej.id}|${i}|kg"><small>kg</small></label>
              <button data-ajuste="${ej.id}|${i}|kg|1" aria-label="Más peso">+</button>
            </div>
            <div class="stepper">
              <button data-ajuste="${ej.id}|${i}|reps|-1" aria-label="Menos reps">−</button>
              <label><input inputmode="numeric" value="${v.reps ?? ''}" data-campo="${ej.id}|${i}|reps"><small>reps</small></label>
              <button data-ajuste="${ej.id}|${i}|reps|1" aria-label="Más reps">+</button>
            </div>
            <button class="serie-ok" data-serie="${ej.id}|${i}" aria-pressed="${v.ok}" aria-label="Serie ${i + 1} hecha">
              <svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.2 2.2 4.8-4.9"/></svg>
            </button>
          </div>
          ${ultimaSerie && v.ok ? `
          <div class="rir">
            <span>¿Cuántas reps te dejaste en reserva?</span>
            <div>${[0, 1, 2, 3, 4].map((r) => `<button data-rir="${ej.id}|${i}|${r}" class="${v.rir === r ? 'sel' : ''}">${r}${r === 4 ? '+' : ''}</button>`).join('')}</div>
            <small>Objetivo: ${ctx.fase.nombre === 'Progresión' && !ej.basico ? 'RIR 0-1' : ctx.fase.rir}</small>
          </div>` : ''}`);
      }
      cuerpo = `
        <div class="ej-cuerpo">
          <p class="ej-info">
            ${obj.ult ? `Última vez (${DIAS[deClave(obj.ult.f).getDay()].slice(0, 3)} ${deClave(obj.ult.f).getDate()}): ${obj.ult.sets.map((x) => `${fmtKg(x.kg)}×${x.reps}`).join(', ')}${obj.ult.sets.at(-1).rir != null ? ` · RIR ${obj.ult.sets.at(-1).rir}` : ''}` : 'Primera vez: busca un peso con el que llegues al rango dejando las reps de reserva del objetivo.'}
          </p>
          ${obj.sube && !ok ? `<p class="sube-txt">Llegaste al tope del rango: sube a <strong>${fmtKg(obj.kgNuevo)} kg</strong> y vuelve a ${ej.rango[0]} reps.</p>` : ''}
          ${filas.join('')}
          <p class="ej-desc">Descanso ${ej.descanso >= 120 ? '2-3 min' : '60-90 s'} · ${ej.textoRango} reps</p>
        </div>`;
    }
    return `
      <section class="panel ej ${abierto ? 'abierto' : ''} ${ok ? 'completo' : ''}">
        <button class="ej-cab" data-abrir="${ej.id}" aria-expanded="${abierto}">
          <span class="ej-num">${ok ? '<svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.2 2.2 4.8-4.9"/></svg>' : ej.i + 1}</span>
          <span class="ej-tit"><strong>${ej.n}</strong><small>${resumen}</small></span>
          ${obj.sube && !ok ? '<span class="sube">Sube</span>' : ''}
        </button>
        ${cuerpo}
      </section>`;
  };

  const check = (campo, t, d) => `
    <section class="panel">
      <ul class="pasos" style="--area:var(--entreno);margin:0">
        <li class="paso ${g[campo] ? 'hecho' : ''}">
          <button class="paso-btn" data-gymcheck="${campo}" aria-pressed="${!!g[campo]}">
            <span class="caja"><svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.2 2.2 4.8-4.9"/></svg></span>
            <span class="paso-txt"><strong>${t}</strong><small>${d}</small></span>
          </button>
        </li>
      </ul>
    </section>`;

  return `
  <header class="cabecera">
    <p class="fecha">${DIAS[ctx.sem]}, ${ctx.d.getDate()} ${MESES[ctx.d.getMonth()]} · Semana ${ctx.semanaGym} · ${ctx.fase.nombre}</p>
    <h1>${ctx.sesion.nombre}</h1>
    <p class="sub">${ctx.sesion.musculos} · ${ctx.fase.series === 'Completas' ? 'series completas' : ctx.fase.series.toLowerCase()} · ${ctx.fase.rir}</p>
    <div class="barra-prog" style="--p:${prog.ratio}"><span></span></div>
    <p class="prog-txt">${prog.hechos} de ${prog.total}${prog.ratio >= 1 ? ' · Sesión completa' : ''}</p>
  </header>
  ${check('calentamiento', 'Calentamiento 10 min', '5 min de cardio suave, movilidad de hombro y cadera, 2-3 series de aproximación')}
  ${ejercicios.map(tarjeta).join('')}
  ${ctx.sesion.cardio ? check('cardio', 'Cardio 15 min', 'Cinta inclinada 10-12 %, unos 5 km/h') : ''}
  <details class="panel cambiar">
    <summary>Cambiar la sesión de hoy</summary>
    <div class="elegir-sesion">
      ${Object.entries(CONFIG.gym).map(([k, s]) => `<button class="mini ${s === ctx.sesion ? 'sel' : ''}" data-sesion="${k}">${s.nombre}</button>`).join('')}
      ${g.sesion ? `<button class="mini" data-sesion="">Volver a la de hoy</button>` : ''}
    </div>
  </details>`;
}

/* ---------- Temporizador de descanso ---------- */
const barraDescanso = document.createElement('div');
barraDescanso.className = 'descanso';
barraDescanso.innerHTML = `
  <div class="descanso-fondo"><span></span></div>
  <div class="descanso-txt"><small>Descanso</small><strong>0:00</strong></div>
  <button data-desc="mas">+30 s</button>
  <button data-desc="saltar">Saltar</button>`;
document.body.appendChild(barraDescanso);

let pitado = false;
function pitar() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25].forEach((t) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.25, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t + 0.2);
      o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.22);
    });
  } catch (e) { /* sin sonido */ }
  navigator.vibrate?.([200, 100, 200]);
}

function iniciarDescanso(seg) {
  estado.descanso = { hasta: Date.now() + seg * 1000, total: seg };
  pitado = false; guardar(); tic();
}

function tic() {
  const d = estado.descanso;
  document.body.classList.toggle('con-descanso', !!d);
  if (!d) { barraDescanso.classList.remove('visible', 'fin'); return; }
  const resta = Math.ceil((d.hasta - Date.now()) / 1000);
  if (resta <= -6) { delete estado.descanso; guardar(); barraDescanso.classList.remove('visible', 'fin'); return; }
  barraDescanso.classList.add('visible');
  barraDescanso.classList.toggle('fin', resta <= 0);
  const r = Math.max(0, resta);
  barraDescanso.querySelector('strong').textContent = resta <= 0 ? 'A por la siguiente' : `${Math.floor(r / 60)}:${pad(r % 60)}`;
  barraDescanso.querySelector('.descanso-fondo span').style.transform = `scaleX(${Math.max(0, r) / d.total})`;
  if (resta <= 0 && !pitado) { pitado = true; pitar(); }
}
setInterval(tic, 250);

/* ---------- Pantalla siempre encendida durante la sesión ---------- */
let wakeLock = null;
async function pantallaEncendida(si) {
  try {
    if (si && !wakeLock && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    if (!si && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}

/* ---------- Toques ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-abrir],[data-serie],[data-ajuste],[data-rir],[data-gymcheck],[data-sesion],[data-desc]');
  if (!t) return;
  const { f } = hoyLogico();
  const ctx = contexto(f);
  const g = regGym(f);
  g.inicio ||= Date.now();
  const ejDe = (id) => ejerciciosDe(ctx).find((x) => x.id === id);

  if (t.dataset.abrir) {
    ejAbierto = ejAbierto === t.dataset.abrir ? '' : t.dataset.abrir;
    pintar(false);
    return;
  }
  if (t.dataset.desc) {
    if (t.dataset.desc === 'mas' && estado.descanso) {
      estado.descanso.hasta = Math.max(estado.descanso.hasta, Date.now()) + 30000;
      estado.descanso.total += 30; pitado = false;
    } else delete estado.descanso;
    guardar(); tic();
    return;
  }
  if (t.dataset.sesion !== undefined) {
    if (t.dataset.sesion) g.sesion = Number(t.dataset.sesion); else delete g.sesion;
    ejAbierto = null; guardar(); pintar();
    return;
  }
  if (t.dataset.gymcheck) {
    const k = t.dataset.gymcheck;
    g[k] = !g[k];
    t.closest('.paso').classList.toggle('hecho', g[k]);
    guardar(); repintarPronto();
    return;
  }

  const [id, iS, campo, dir] = (t.dataset.serie || t.dataset.ajuste || t.dataset.rir).split('|');
  const i = Number(iS);
  const ej = ejDe(id);
  const obj = objetivo(ej, ctx, f);
  const lista = (g.ej[id] ||= []);
  const actual = valorSerie(ej, i, f, obj);
  lista[i] = { ...lista[i], kg: actual.kg, reps: actual.reps };

  if (t.dataset.ajuste) {
    const paso = campo === 'kg' ? ej.paso : 1;
    const v = Math.max(0, (Number(lista[i][campo]) || 0) + Number(dir) * paso);
    lista[i][campo] = Math.round(v * 10) / 10;
    t.parentElement.querySelector('input').value = lista[i][campo];
    // Si cambias el peso de la primera serie, las siguientes sin hacer lo copian
    if (campo === 'kg') for (let j = i + 1; j < ej.series; j++) if (!lista[j]?.ok) lista[j] = { ...valorSerie(ej, j, f, obj), ...lista[j], kg: lista[i].kg };
    guardar();
    return;
  }
  if (t.dataset.serie) {
    if (lista[i].ok) delete lista[i].ok;
    else {
      if (lista[i].kg == null) { t.closest('.serie').querySelector('input').focus(); return; }
      lista[i].ok = Date.now();
      const ultimaDeTodas = progresoGym(f, ctx).hechos === progresoGym(f, ctx).total;
      if (!ultimaDeTodas) iniciarDescanso(ej.descanso);
    }
    guardar(); pintar(false);
    return;
  }
  if (t.dataset.rir) {
    lista[i].rir = Number(campo);
    // Con el RIR puesto, pasa al siguiente ejercicio sin hacer
    const sig = ejerciciosDe(ctx).find((x) => (g.ej[x.id] || []).slice(0, x.series).filter((s) => s?.ok).length < x.series);
    guardar();
    setTimeout(() => { ejAbierto = sig?.id || ''; pintar(false); }, 350);
    pintar(false);
  }
});

// Escribir el peso o las reps a mano
document.addEventListener('change', (e) => {
  const c = e.target.dataset?.campo;
  if (!c) return;
  const [id, iS, campo] = c.split('|');
  const { f } = hoyLogico();
  const ctx = contexto(f);
  const ej = ejerciciosDe(ctx).find((x) => x.id === id);
  const obj = objetivo(ej, ctx, f);
  const lista = (regGym(f).ej[id] ||= []);
  const i = Number(iS);
  const v = parseFloat(e.target.value.replace(',', '.'));
  lista[i] = { ...valorSerie(ej, i, f, obj), ...lista[i], [campo]: isNaN(v) ? null : v };
  if (campo === 'kg') for (let j = i + 1; j < ej.series; j++) if (!lista[j]?.ok) lista[j] = { ...valorSerie(ej, j, f, obj), ...lista[j], kg: lista[i].kg };
  guardar(); pintar(false);
});
