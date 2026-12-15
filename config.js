// Foco — datos fijos de Jorge. Si cambia algo de tu rutina, se toca aquí.

const CONFIG = {
  nombre: 'Jorge',
  temporadaInicio: '2026-12-21',
  rutinaGymInicio: '2026-12-21', // semana 1 de la reentrada = la del 21 dic

  // Días libres: no cuentan para la racha ni la rompen
  diasLibres: ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-06'],

  // Peso de cada área en la puntuación del día (suma 100)
  pesos: { estudio: 40, entreno: 25, rutinas: 20, sueno: 15 },
  diaBueno: 80,

  sueno: { levantarse: '08:00', acostarse: '00:00' },
  metaEstudioMin: 240, // provisional hasta que llegue el plan de estudio

  areas: {
    estudio: { nombre: 'Estudio', color: 'var(--estudio)' },
    entreno: { nombre: 'Entreno', color: 'var(--entreno)' },
    rutinas: { nombre: 'Rutinas', color: 'var(--rutinas)' },
    sueno:   { nombre: 'Sueño',   color: 'var(--sueno)' },
  },

  // Línea de tiempo del día (L-V con gym, S-D sin gym)
  agenda: {
    gym: [
      { h: '08:00', t: 'Levantarse', d: 'Dientes, cara con agua fría', area: 'rutinas', bloque: 'manana' },
      { h: '08:20', t: 'Pre-entreno', d: 'Sinefrina, cromo y preentreno', area: 'rutinas', bloque: 'pre' },
      { h: '08:40', t: 'Salir al gym', d: 'Toalla y agua', area: 'entreno' },
      { h: '09:00', t: 'Entreno', d: '{sesion}', area: 'entreno', fin: '10:20' },
      { h: '10:30', t: 'Ducha', d: 'Champú: {champu} · SPF 50+', area: 'rutinas', bloque: 'ducha' },
      { h: '11:00', t: 'Desayuno', d: 'Multi, creatina, Biotin e Iraltone AGA', area: 'rutinas', bloque: 'desayuno' },
      { h: '14:30', t: 'Creatina · comida', d: '6 g (carga)', area: 'rutinas', bloque: 'comida', si: (ctx) => ctx.carga },
      { h: '18:00', t: 'Creatina · merienda', d: '6 g (carga)', area: 'rutinas', bloque: 'merienda', si: (ctx) => ctx.carga },
      { h: '21:30', t: 'Creatina · cena', d: '6 g (carga)', area: 'rutinas', bloque: 'cena', si: (ctx) => ctx.carga },
      { h: '11:30', t: 'Estudio', d: '{estudio}', area: 'estudio', fin: '20:00' },
      { h: '23:15', t: 'Rutina de noche', d: '{noche}', area: 'rutinas', bloque: 'noche' },
      { h: '00:00', t: 'Dormir', d: 'Pantalla fuera', area: 'sueno' },
    ],
    descanso: [
      { h: '08:00', t: 'Levantarse', d: 'Dientes, cara con agua fría', area: 'rutinas', bloque: 'manana' },
      { h: '08:30', t: 'Ducha', d: 'Champú: {champu} · SPF 50+', area: 'rutinas', bloque: 'ducha' },
      { h: '09:00', t: 'Desayuno', d: 'Multi, creatina, Biotin e Iraltone AGA', area: 'rutinas', bloque: 'desayuno' },
      { h: '14:30', t: 'Creatina · comida', d: '6 g (carga)', area: 'rutinas', bloque: 'comida', si: (ctx) => ctx.carga },
      { h: '18:00', t: 'Creatina · merienda', d: '6 g (carga)', area: 'rutinas', bloque: 'merienda', si: (ctx) => ctx.carga },
      { h: '21:30', t: 'Creatina · cena', d: '6 g (carga)', area: 'rutinas', bloque: 'cena', si: (ctx) => ctx.carga },
      { h: '09:30', t: 'Estudio', d: '{estudio}', area: 'estudio', fin: '20:00' },
      { h: '23:15', t: 'Rutina de noche', d: '{noche}', area: 'rutinas', bloque: 'noche' },
      { h: '00:00', t: 'Dormir', d: 'Pantalla fuera', area: 'sueno' },
    ],
  },

  // Rutina de gym: Personal/Gimnasio/Rutina hipertrofia 5 días.md
  // dia: 1 = lunes … 5 = viernes
  gym: {
    1: { nombre: 'Empuje', musculos: 'Pecho, hombro, tríceps', cardio: true, ejercicios: [
      ['Press banca con barra', 3, '6-8', true],
      ['Press inclinado con mancuernas (30°)', 3, '8-10', true],
      ['Press militar con mancuernas sentado', 3, '8-10'],
      ['Aperturas en contractor o polea', 2, '12-15'],
      ['Elevaciones laterales en polea', 3, '12-15'],
      ['Extensión de tríceps sobre la cabeza en polea', 3, '10-12'],
      ['Tríceps con cuerda en polea', 2, '12-15'],
    ]},
    2: { nombre: 'Tirón', musculos: 'Espalda, bíceps', cardio: true, ejercicios: [
      ['Dominadas (asistidas si no llegas a 6)', 3, '6-10', true],
      ['Remo con pecho apoyado', 3, '8-10', true],
      ['Jalón al pecho agarre neutro', 3, '10-12'],
      ['Pullover en polea alta', 2, '12-15'],
      ['Pájaros en máquina', 3, '12-15'],
      ['Curl con barra Z', 3, '8-10'],
      ['Curl martillo', 2, '10-12'],
    ]},
    3: { nombre: 'Pierna', musculos: 'Cuádriceps, femoral, gemelo', cardio: false, ejercicios: [
      ['Sentadilla con barra (o hack)', 3, '6-8', true],
      ['Peso muerto rumano', 3, '8-10', true],
      ['Prensa', 3, '10-12'],
      ['Curl femoral', 3, '10-12'],
      ['Extensión de cuádriceps', 3, '12-15'],
      ['Gemelo de pie', 4, '10-15'],
      ['Elevaciones de piernas colgado', 3, '10-15'],
    ]},
    4: { nombre: 'Torso', musculos: 'Pecho y espalda', cardio: true, ejercicios: [
      ['Press inclinado en máquina', 3, '8-10', true],
      ['Remo en polea baja agarre neutro', 3, '10-12', true],
      ['Fondos en paralelas', 2, '8-12'],
      ['Jalón al pecho agarre abierto', 3, '10-12'],
      ['Remo unilateral con mancuerna', 2, '10-12'],
      ['Elevaciones laterales con mancuerna', 3, '12-15'],
      ['Crunch en polea', 3, '12-15'],
    ]},
    5: { nombre: 'Hombro + brazo', musculos: 'Deltoides, bíceps, tríceps', cardio: false, ejercicios: [
      ['Elevaciones laterales con mancuerna', 4, '12-15', true],
      ['Press de hombro en máquina', 2, '10-12', true],
      ['Pájaros con mancuernas', 3, '15'],
      ['Curl inclinado con mancuernas', 3, '10-12'],
      ['Press francés con barra Z', 3, '8-10'],
      ['Curl en banco Scott', 2, '10-12'],
      ['Extensión de tríceps en polea con barra', 2, '12-15'],
      ['Elevaciones laterales en polea (unilateral)', 2, '15-20'],
    ]},
  },

  // Fases de la reentrada (semana contada desde el lunes de rutinaGymInicio)
  fases: [
    { hasta: 2, nombre: 'Reentrada', series: '2 series', rir: 'RIR 3-4' },
    { hasta: 3, nombre: 'Series completas', series: 'Completas', rir: 'RIR 2' },
    { hasta: 8, nombre: 'Progresión', series: 'Completas', rir: 'RIR 1-2' },
    { hasta: 9, nombre: 'Descarga', series: 'Mitad', rir: 'RIR 3-4' },
  ],

  // Finales 1ª convocatoria (enero), todos a las 12:00
  examenes: [
    { f: '2027-01-11', n: 'Contabilidad Analítica', prioridad: true },
    { f: '2027-01-14', n: 'Derecho Mercantil' },
    { f: '2027-01-19', n: 'Estadística', prioridad: true },
    { f: '2027-01-20', n: 'Estrategias de Mkt Digital' },
    { f: '2027-01-21', n: 'Business English' },
    { f: '2027-01-22', n: 'Organización de Empresas' },
  ],

  // Toques estoicos: una frase al día (versiones libres)
  frases: [
    ['No es que tengamos poco tiempo, es que perdemos mucho.', 'Séneca'],
    ['Tienes poder sobre tu mente, no sobre lo que pasa fuera. Date cuenta y encontrarás fuerza.', 'Marco Aurelio'],
    ['Primero dite qué quieres ser; después haz lo que tengas que hacer.', 'Epicteto'],
    ['Al amanecer, cuando te cueste levantarte, piensa: me levanto para hacer el trabajo de un ser humano.', 'Marco Aurelio'],
    ['Sufrimos más en la imaginación que en la realidad.', 'Séneca'],
    ['Ningún gran logro llega de golpe.', 'Epicteto'],
    ['Haz cada cosa como si fuera la última de tu vida, sin prisa y sin desgana.', 'Marco Aurelio'],
    ['Mientras lo aplazamos, la vida pasa.', 'Séneca'],
    ['No expliques tu filosofía. Encárnala.', 'Epicteto'],
    ['El obstáculo en el camino se convierte en el camino.', 'Marco Aurelio'],
    ['La dificultad fortalece la mente, como el trabajo fortalece el cuerpo.', 'Séneca'],
    ['Si quieres mejorar, acepta parecer necio en lo que no importa.', 'Epicteto'],
    ['No pierdas más tiempo discutiendo cómo debe ser un buen hombre. Sé uno.', 'Marco Aurelio'],
    ['Empieza ya a vivir, y cuenta cada día como una vida aparte.', 'Séneca'],
  ],

  // Rutinas de higiene y skincare (nota del 14 dic). Lo construimos en el paso 2;
  // aquí ya cuentan para el anillo de Rutinas.
  // si: función opcional que decide si el paso toca ese día (ctx = {n: día de temporada, libreLocion})
  rutinas: {
    manana: { nombre: 'Al levantarte', pasos: [
      { id: 'm-dientes', t: 'Dientes 2 min', d: 'Escupe y no te enjuagues' },
      { id: 'm-cara', t: 'Cara solo con agua fría' },
      { id: 'm-pelo', t: 'Pelo solo con agua', d: 'Sin cera, gomina ni espuma' },
    ]},
    ducha: { nombre: 'Ducha', pasos: [
      { id: 'd-tibia', t: 'Agua tibia, no caliente' },
      { id: 'd-champu', t: 'Champú: {champu}' },
      { id: 'd-cuerpo', t: 'Cuerpo con gel y esponja suave' },
      { id: 'd-cara', t: 'Cara al final con Deliplus Facial Clean', d: 'Sécala con su toalla' },
      { id: 'd-hidra', t: 'Hidratante Oil Free + SPF 50+', d: 'El protector, nunca te lo saltes' },
      { id: 'd-cerave', t: 'CeraVe SA en brazos y muslos', d: 'Con la piel algo húmeda' },
    ]},
    pre: { nombre: 'Pre-entreno', pasos: [
      { id: 'p-sinefrina', t: 'Sinefrina' },
      { id: 'p-cromo', t: 'Picolinato de cromo' },
      { id: 'p-preentreno', t: 'Preentreno' },
    ]},
    desayuno: { nombre: 'Desayuno', pasos: [
      { id: 'x-multi', t: 'Multivitamínico' },
      { id: 'x-creatina', t: 'Creatina {creatina}', d: '{creatinaNota}' },
      { id: 'x-biotin', t: 'Biotin Complex', d: '1 cápsula' },
      { id: 'x-aga', t: 'Iraltone AGA Plus', d: '1 comprimido' },
    ]},
    comida:   { nombre: 'Creatina · comida',   pasos: [{ id: 'c-comida', t: 'Creatina 6 g', d: 'Carga: día {cargaDia} de 5' }] },
    merienda: { nombre: 'Creatina · merienda', pasos: [{ id: 'c-merienda', t: 'Creatina 6 g', d: 'Carga: día {cargaDia} de 5' }] },
    cena:     { nombre: 'Creatina · cena',     pasos: [{ id: 'c-cena', t: 'Creatina 6 g', d: 'Carga: día {cargaDia} de 5' }] },
    noche: { nombre: 'Noche', pasos: [
      { id: 'n-omega', t: 'Omega 3' },
      { id: 'n-ashwa', t: 'Ashwagandha' },
      { id: 'n-locion', t: 'Loción en el cuero cabelludo + masaje', d: '6 noches por semana', libre: true },
      { id: 'n-manos', t: 'Lavarte bien las manos' },
      { id: 'n-cara', t: 'Cara con Deliplus Facial Clean' },
      { id: 'n-azelaico', t: 'Azelaic Acid 10 %, capa fina', d: 'Deja 1 cm libre junto al pelo',
        si: (ctx) => ctx.fecha >= '2027-01-04' || ctx.n % 2 === 0 },
      { id: 'n-hidra', t: 'Hidratante Oil Free' },
      { id: 'n-dientes', t: 'Hilo dental + cepillo 2 min' },
    ]},
  },
  // Creatina: carga 21-25 dic (4 × 6 g), después 5 g al día en el desayuno
  creatinaCarga: ['2026-12-21', '2026-12-25'],
  champus: ['Iraltone DS', 'Advance ultradelicado'], // se alternan cada día desde el 21 dic
};
