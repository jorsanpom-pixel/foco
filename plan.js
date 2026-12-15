// Foco — Plan de estudio. Se rellena cuando Jorge pase su plan.
//
// Formato: una entrada por día con las tareas en orden.
//   asig: asignatura (igual que en CONFIG.examenes)
//   que:  qué hay que hacer
//   min:  minutos previstos para esa tarea
//
// Ejemplo:
// '2026-12-21': [
//   { asig: 'Contabilidad Analítica', que: 'Tema 3: costes por procesos', min: 100 },
//   { asig: 'Estadística', que: 'Ejercicios T2', min: 75 },
// ],

CONFIG.plan = {
};

// Duración de los bloques (se decide con el plan; se puede cambiar desde la pestaña Estudio)
CONFIG.pomodoro = { bloque: 25, descanso: 5, largo: 15, largoCada: 4, margenSalida: 15 };
