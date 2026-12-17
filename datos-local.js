/* ============================================================
   Wawas pet · capa de datos MODO DEMO (este navegador, localStorage)

   app.js no sabe dónde se guardan los datos: habla solo con el objeto que devuelve crearDatosLocal().
   Todas las funciones son async y devuelven copias, igual que tendría que hacerlo una versión con
   base compartida (por ejemplo datos-supabase.js, con las mismas funciones), así las pantallas
   no cambian cuando se pase a uso real.

   Todos los datos de ejemplo son inventados. Los teléfonos son falsos (+56 9 0000 0NNN).
   ============================================================ */
import * as C from './calculos.js';

const ALMACEN = 'wawas-pet-sistema:v1';

export const CONFIG_BASE = {
  nombre: 'Wawas pet',
  subtitulo: 'Peluquería de mascotas · Pudahuel',
  apertura: '09:00',
  cierre: '21:30',
  cierreDomingo: '20:00',
  intervalo: 30
};

const COLORES = ['#3f7d5c', '#b5603f', '#4a6fa5', '#8a5a9e', '#a07d1c', '#2f7f86'];

const copia = (o) => JSON.parse(JSON.stringify(o));
function fallo(mensaje, campo) { const e = new Error(mensaje); if (campo) e.campo = campo; return e; }
function uid(prefijo) { return prefijo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
const texto = (s) => String(s ?? '').trim();

/* ---------- Datos de ejemplo (inventados) ---------- */
function azar(semilla) {
  return function () {
    semilla |= 0; semilla = (semilla + 0x6D2B79F5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TRABAJADORAS = [
  { id: 't1', nombre: 'Camila', comision: 40, color: COLORES[0], activo: true },
  { id: 't2', nombre: 'Antonia', comision: 40, color: COLORES[1], activo: true },
  { id: 't3', nombre: 'Belén', comision: 35, color: COLORES[2], activo: true }
];

/* Precios DE EJEMPLO: se cambian en Ajustes. */
const SERVICIOS = [
  { id: 's1', nombre: 'Baño', duracion: 60, precios: { chico: 12000, mediano: 15000, grande: 20000 } },
  { id: 's2', nombre: 'Baño y corte', duracion: 90, precios: { chico: 18000, mediano: 22000, grande: 28000 } },
  { id: 's3', nombre: 'Deslanado', duracion: 90, precios: { chico: 15000, mediano: 20000, grande: 26000 } },
  { id: 's4', nombre: 'Corte higiénico', duracion: 30, precios: { chico: 8000, mediano: 10000, grande: 12000 } },
  { id: 's5', nombre: 'Peluquería de gato', duracion: 90, precios: { chico: 20000, mediano: 24000, grande: 28000 } },
  { id: 's6', nombre: 'Corte de uñas', duracion: 30, precios: { chico: 4000, mediano: 4000, grande: 5000 } },
  { id: 's7', nombre: 'Colorimetría · 2 orejitas', duracion: 30, precios: { chico: 7000, mediano: 7000, grande: 7000 } },
  { id: 's8', nombre: 'Colorimetría · cola', duracion: 30, precios: { chico: 4000, mediano: 4000, grande: 4000 } },
  { id: 's9', nombre: 'Colorimetría · 4 patas', duracion: 30, precios: { chico: 12000, mediano: 12000, grande: 12000 } }
];

/* [nombre tutor, correo, otro contacto, [mascotas]]
   mascota: [nombre, especie, raza, tamaño, peso, comportamiento, alergias, médicas, preferencias] */
const TUTORES = [
  ['Francisca Lagos', 'fran.lagos@correo.cl', '', [
    ['Toby', 'perro', 'Poodle toy', 'chico', 4.2, 'nervioso', '', '', 'Corte osito, orejas largas. Secar con secador tibio.'],
    ['Nala', 'gato', 'Mestiza', 'chico', 3.8, 'dificil', '', '', 'Solo baño si está tranquila; si se estresa, solo cepillado.']]],
  ['Rodrigo Valenzuela', '', 'Su señora, Paula: +56 9 0000 0102', [
    ['Rocky', 'perro', 'Golden retriever', 'grande', 31, 'tranquilo', 'Champú con perfume fuerte: se le irrita la piel.', '', 'Deslanado completo, sin perfume.']]],
  ['Daniela Carrasco', 'dcarrasco@correo.cl', '', [
    ['Luna', 'perro', 'Shih tzu', 'chico', 6, 'tranquilo', '', '', 'Corte cachorro, moño rosado.']]],
  ['Patricio Henríquez', '', '', [
    ['Simba', 'gato', 'Persa', 'mediano', 5.1, 'nervioso', '', 'Ojos llorosos: limpiar con suero fisiológico.', 'Cortar nudos del lomo, no rapar.']]],
  ['Valentina Orellana', 'vale.orellana@correo.cl', '', [
    ['Coco', 'perro', 'Schnauzer miniatura', 'chico', 7.5, 'tranquilo', '', '', 'Corte schnauzer clásico con barba.'],
    ['Maite', 'perro', 'Mestiza', 'mediano', 14, 'nervioso', '', '', 'Baño rápido, le asusta el secador.']]],
  ['Hernán Sepúlveda', '', '', [
    ['Bruno', 'perro', 'Bulldog francés', 'mediano', 12, 'tranquilo', '', 'Braquicéfalo: no usar secador muy caliente y dar pausas para respirar.', 'Limpiar pliegues de la cara.']]],
  ['Catalina Riquelme', 'cata.riquelme@correo.cl', '', [
    ['Kira', 'perro', 'Husky siberiano', 'grande', 24, 'dificil', '', '', 'Muerde al cortar uñas: usar bozal. Deslanado, nunca rapar.']]],
  ['Marcela Pizarro', '', 'Su hijo, Tomás: +56 9 0000 0108', [
    ['Pelusa', 'perro', 'Maltés', 'chico', 3.5, 'tranquilo', 'Dermatitis por pulgas.', '', 'Corte corto de verano.'],
    ['Copito', 'perro', 'Maltés', 'chico', 3.9, 'tranquilo', '', '', 'Igual que Pelusa.']]],
  ['Ignacio Tapia', '', '', [
    ['Max', 'perro', 'Labrador', 'grande', 30, 'tranquilo', '', '', 'Baño y uñas.']]],
  ['Fernanda Cáceres', 'fer.caceres@correo.cl', '', [
    ['Mía', 'gato', 'Siamés', 'chico', 4, 'dificil', '', '', 'Atender primero en la mañana, cuando hay menos ruido.']]],
  ['Jorge Navarro', '', '', [
    ['Lucas', 'perro', 'Cocker spaniel', 'mediano', 13, 'nervioso', '', 'Otitis el año pasado: limpiar orejas con cuidado.', 'Corte de cocker, orejas con largo.']]],
  ['Paula Vergara', 'pvergara@correo.cl', '', [
    ['Chispa', 'perro', 'Yorkshire terrier', 'chico', 2.8, 'nervioso', '', '', 'Flequillo amarrado, no cortarlo.'],
    ['Canela', 'perro', 'Mestiza', 'mediano', 11, 'tranquilo', '', '', 'Baño con champú de avena.']]],
  ['Andrés Figueroa', '', '', [
    ['Thor', 'perro', 'Pastor alemán', 'grande', 35, 'nervioso', '', 'Displasia de cadera: no forzar las patas traseras.', 'Deslanado y baño.']]],
  ['Carolina Muñoz', 'caro.munoz@correo.cl', '', [
    ['Princesa', 'perro', 'Pomerania', 'chico', 2.5, 'tranquilo', '', '', 'Corte osito.']]],
  ['Sebastián Olivares', '', '', [
    ['Michi', 'gato', 'Mestizo', 'mediano', 5.5, 'tranquilo', '', '', 'Baño y corte de uñas.']]],
  ['Rocío Gallardo', 'rocio.gallardo@correo.cl', '', [
    ['Lola', 'perro', 'Bichón frisé', 'chico', 5, 'tranquilo', 'Pollo (no darle snacks de pollo).', '', 'Cabeza redonda, cuerpo a tijera.']]]
];

const ARTICULOS = [
  ['Champú de avena 500 ml', 'Higiene', 7990, 12, 4],
  ['Champú para gatos 250 ml', 'Higiene', 8990, 3, 4],
  ['Acondicionador desenredante', 'Higiene', 8490, 2, 3],
  ['Perfume para mascotas 120 ml', 'Higiene', 5990, 9, 3],
  ['Collar de nailon talla S', 'Accesorios', 4990, 8, 3],
  ['Collar de nailon talla M', 'Accesorios', 5490, 6, 3],
  ['Humita de tela', 'Accesorios', 2500, 20, 10],
  ['Snack dental (7 unidades)', 'Snacks', 3990, 15, 5],
  ['Galletas de pollo 200 g', 'Snacks', 3490, 1, 5],
  ['Cepillo carda', 'Accesorios', 6990, 4, 2],
  ['Cortaúñas para mascotas', 'Accesorios', 5990, 3, 2]
];

const GASTOS = [
  ['Insumos: champú profesional 5 L', 18500, 'transferencia'],
  ['Toallas de papel y bolsas', 5990, 'efectivo'],
  ['Algodón y gasas', 3490, 'efectivo'],
  ['Movilización (retiro de mascota)', 4000, 'efectivo'],
  ['Desinfectante y cloro', 6490, 'efectivo'],
  ['Cuchillas para máquina', 12990, 'tarjeta']
];

export function datosEjemplo(hoyIso = C.hoy()) {
  const r = azar(20261206);
  const elegir = (a) => a[Math.floor(r() * a.length)];
  const metodo = () => { const x = r(); return x < 0.42 ? 'efectivo' : x < 0.77 ? 'transferencia' : 'tarjeta'; };

  const config = copia(CONFIG_BASE);
  const trabajadores = copia(TRABAJADORAS);
  const servicios = copia(SERVICIOS);
  const tutores = [], mascotas = [];
  TUTORES.forEach((t, i) => {
    const id = 'u' + (i + 1);
    tutores.push({ id, nombre: t[0], telefono: '9' + '0000' + String(i + 1).padStart(4, '0'), correo: t[1], otroContacto: t[2], notas: '' });
    t[3].forEach((m) => {
      mascotas.push({
        id: 'm' + (mascotas.length + 1), tutorId: id, nombre: m[0], especie: m[1], raza: m[2], tamano: m[3], peso: m[4],
        comportamiento: m[5], alergias: m[6], medicas: m[7], preferencias: m[8], notas: ''
      });
    });
  });
  const articulos = ARTICULOS.map((a, i) => ({ id: 'a' + (i + 1), nombre: a[0], categoria: a[1], precio: a[2], stock: a[3], minimo: a[4] }));
  const servPorId = Object.fromEntries(servicios.map((s) => [s.id, s]));
  const mascPorId = Object.fromEntries(mascotas.map((m) => [m.id, m]));
  const trabPorId = Object.fromEntries(trabajadores.map((t) => [t.id, t]));

  const citas = [], movimientos = [];
  let nc = 0, nm = 0;
  const mov = (m) => { const x = Object.assign({ id: 'v' + (++nm) }, m); movimientos.push(x); return x; };

  const lunes = C.lunesDe(hoyIso);
  const desde = C.sumarDias(lunes, -14), hasta = C.sumarDias(lunes, 13);
  for (let f = desde; f <= hasta; f = C.sumarDias(f, 1)) {
    const domingo = C.diaSemana(f) === 0;
    const cierre = C.aMin(domingo ? config.cierreDomingo : config.cierre);
    const lejos = f > C.sumarDias(hoyIso, 4);
    const usadas = new Set();
    const delDia = [];
    for (const t of trabajadores) {
      if (C.diaSemana(f) === 1 && t.id === 't3') continue; // Belén descansa los lunes
      let m = C.aMin(config.apertura) + Math.floor(r() * 3) * 30;
      const max = lejos ? 1 + Math.floor(r() * 2) : f === hoyIso ? 3 + Math.floor(r() * 2) : 2 + Math.floor(r() * 3);
      for (let n = 0; n < max; n++) {
        let masc = elegir(mascotas), intentos = 0;
        while (usadas.has(masc.id) && intentos++ < 20) masc = elegir(mascotas);
        usadas.add(masc.id);
        const serv = servPorId[masc.especie === 'gato' ? elegir(['s5', 's5', 's6', 's4']) : elegir(['s1', 's1', 's2', 's2', 's2', 's3', 's4', 's6'])];
        if (m + serv.duracion > cierre) break;
        delDia.push({
          id: 'c' + (++nc), fecha: f, hora: C.deMin(m), duracion: serv.duracion, mascotaId: masc.id, servicioId: serv.id,
          trabajadorId: t.id, precio: C.precioServicio(serv, masc.tamano), estado: 'agendada', notas: '', cobro: null
        });
        m += serv.duracion + 30 + Math.floor(r() * 5) * 30;
      }
    }
    delDia.sort((a, b) => a.hora.localeCompare(b.hora) || a.trabajadorId.localeCompare(b.trabajadorId));

    const cobrar = (c) => {
      const hora = C.deMin(Math.min(C.aMin(c.hora) + c.duracion, cierre));
      const x = mov({
        fecha: f, hora, tipo: 'ingreso', origen: 'servicio', metodo: metodo(), monto: c.precio,
        detalle: servPorId[c.servicioId].nombre + ' · ' + mascPorId[c.mascotaId].nombre,
        citaId: c.id, trabajadorId: c.trabajadorId, comisionPct: trabPorId[c.trabajadorId].comision
      });
      c.estado = 'finalizada';
      c.cobro = { movId: x.id, monto: x.monto, metodo: x.metodo, fecha: f, hora };
    };

    if (f < hoyIso) {
      delDia.forEach((c) => { if (r() < 0.08) c.estado = 'cancelada'; else cobrar(c); });
    } else if (f === hoyIso) {
      const hechas = Math.max(2, Math.floor(delDia.length * 0.45));
      delDia.forEach((c, i) => {
        if (i < hechas) cobrar(c);
        else if (i < hechas + 2) c.estado = 'atencion';
      });
      // una terminada que todavía no se cobra, y una cancelada más tarde
      if (delDia[hechas - 1]) {
        const c = delDia[hechas - 1];
        movimientos.splice(movimientos.findIndex((x) => x.id === c.cobro.movId), 1);
        c.cobro = null;
      }
      const resto = delDia.filter((c) => c.estado === 'agendada');
      if (resto.length > 2) resto[resto.length - 2].estado = 'cancelada';
      if (resto[0]) resto[0].notas = 'El tutor pidió que le avisen por WhatsApp cuando esté lista.';
    } else if (r() < 0.05 && delDia.length) {
      delDia[0].estado = 'cancelada';
    }
    citas.push(...delDia);

    // ventas, gastos y pago de comisiones de los días pasados y de hoy
    if (f <= hoyIso) {
      const nVentas = f === hoyIso ? 2 : Math.floor(r() * 3);
      for (let i = 0; i < nVentas; i++) {
        const a = elegir(articulos);
        mov({ fecha: f, hora: C.deMin(C.aMin('10:00') + Math.floor(r() * 16) * 30 + 7), tipo: 'ingreso', origen: 'venta', metodo: metodo(), monto: a.precio, detalle: a.nombre + ' × 1', articuloId: a.id, cantidad: 1, precioUnit: a.precio });
      }
      const nGastos = f === hoyIso ? 2 : (r() < 0.4 ? 1 : 0);
      for (let i = 0; i < nGastos; i++) {
        const g = f === hoyIso ? GASTOS[i] : elegir(GASTOS);
        mov({ fecha: f, hora: f === hoyIso ? (i === 0 ? '09:20' : '13:05') : C.deMin(C.aMin('11:00') + Math.floor(r() * 12) * 30 + 15), tipo: 'egreso', origen: 'gasto', metodo: g[2], monto: g[1], detalle: g[0] });
      }
    }
    if (f < hoyIso) {
      const com = C.comisionesDia(movimientos, trabajadores, f);
      let efectivo = C.balanceDia(movimientos, f).porMetodo.efectivo.neto;
      com.filas.forEach((fila) => {
        if (fila.comision <= 0) return;
        const met = efectivo >= fila.comision ? 'efectivo' : 'transferencia';
        if (met === 'efectivo') efectivo -= fila.comision;
        mov({ fecha: f, hora: domingo ? '20:05' : '21:35', tipo: 'egreso', origen: 'comision', metodo: met, monto: fila.comision, detalle: 'Pago a ' + fila.nombre + ' (trabajo del ' + C.ddmm(f) + ')', trabajadorId: fila.id, diaComision: f });
      });
    }
  }

  const entradas = [
    { id: 'e1', articuloId: 'a1', cantidad: 6, costo: 27000, fecha: C.sumarDias(hoyIso, -9), nota: 'Distribuidora' },
    { id: 'e2', articuloId: 'a7', cantidad: 20, costo: 16000, fecha: C.sumarDias(hoyIso, -5), nota: '' },
    { id: 'e3', articuloId: 'a8', cantidad: 10, costo: 22000, fecha: C.sumarDias(hoyIso, -2), nota: '' }
  ];

  return { version: 1, generado: hoyIso, tocado: false, config, trabajadores, servicios, tutores, mascotas, citas, movimientos, articulos, entradas };
}

function valido(e) {
  return e && e.version === 1 && e.config && ['trabajadores', 'servicios', 'tutores', 'mascotas', 'citas', 'movimientos', 'articulos', 'entradas'].every((k) => Array.isArray(e[k]));
}

/* ---------- La capa de datos ---------- */
export function crearDatosLocal({ almacen = globalThis.localStorage, ahora = () => new Date() } = {}) {
  const hoyF = () => C.hoy(ahora());
  const horaF = () => C.horaActual(ahora());
  function leer() {
    try {
      const crudo = almacen && almacen.getItem(ALMACEN);
      if (crudo) { const x = JSON.parse(crudo); if (valido(x)) return x; }
    } catch (err) { /* sin almacenamiento: la demo vive en memoria */ }
    return null;
  }
  function guardar() { try { almacen && almacen.setItem(ALMACEN, JSON.stringify(e)); } catch (err) { /* modo privado */ } }

  let e = leer();
  /* Si nadie ha tocado la demo, los datos de ejemplo se rehacen para la semana en curso. */
  if (!e || (!e.tocado && e.generado !== hoyF())) { e = datosEjemplo(hoyF()); guardar(); }

  const recargar = () => { const x = leer(); if (x) e = x; };
  const busca = (lista, id, que) => { const x = e[lista].find((o) => o.id === id); if (!x) throw fallo(que + ' ya no existe.'); return x; };
  function cambio(fn) { recargar(); const res = fn(); e.tocado = true; guardar(); return res === undefined ? undefined : copia(res); }
  const metodoValido = (m) => { if (!C.NOMBRE_METODO[m]) throw fallo('Elija el método de pago.', 'metodo'); return m; };
  const montoValido = (v, campo = 'monto', permitirCero = false) => {
    const n = C.leerMonto(v);
    if (!Number.isFinite(n) || n < 0 || (!permitirCero && n === 0)) throw fallo('Escriba un monto válido.', campo);
    return n;
  };
  const entero = (v, campo, min = 0) => {
    const n = Number(String(v ?? '').replace(',', '.'));
    if (!Number.isInteger(n) || n < min) throw fallo('Escriba un número entero' + (min > 0 ? ' mayor que cero.' : '.'), campo);
    return n;
  };

  return {
    modo: 'demo',

    /* ---------- Lectura: todo de una vez (la demo es chica) ---------- */
    async cargar() { recargar(); return copia(e); },

    /* ---------- Ajustes ---------- */
    async guardarConfig(c) {
      return cambio(() => {
        const nombre = texto(c.nombre);
        if (!nombre) throw fallo('Escriba el nombre del local.', 'nombre');
        e.config.nombre = nombre;
        e.config.subtitulo = texto(c.subtitulo);
        return e.config;
      });
    },
    async guardarTrabajador(t) {
      return cambio(() => {
        const nombre = texto(t.nombre);
        if (!nombre) throw fallo('Escriba el nombre.', 'nombre');
        const pct = Number(String(t.comision ?? '').replace(',', '.'));
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw fallo('El porcentaje debe estar entre 0 y 100.', 'comision');
        let x = t.id && e.trabajadores.find((o) => o.id === t.id);
        if (!x) { x = { id: uid('t'), color: COLORES[e.trabajadores.length % COLORES.length] }; e.trabajadores.push(x); }
        const pagoTipo = t.pagoTipo === 'fijo' ? 'fijo' : 'porcentaje';
        const pagoFijoDia = pagoTipo === 'fijo' ? montoValido(t.pagoFijoDia, 'pagoFijoDia') : (Number(x.pagoFijoDia) || 0);
        Object.assign(x, { nombre, comision: pct, activo: t.activo !== false, pagoTipo, pagoFijoDia });
        return x;
      });
    },
    async guardarServicio(s) {
      return cambio(() => {
        const nombre = texto(s.nombre);
        if (!nombre) throw fallo('Escriba el nombre del servicio.', 'nombre');
        const duracion = entero(s.duracion, 'duracion', 15);
        const precios = {};
        C.TAMANOS.forEach((t) => { precios[t.id] = montoValido(s.precios?.[t.id], 'precio-' + t.id, true); });
        let x = s.id && e.servicios.find((o) => o.id === s.id);
        if (!x) { x = { id: uid('s') }; e.servicios.push(x); }
        Object.assign(x, { nombre, duracion, precios, activo: s.activo !== false });
        return x;
      });
    },

    /* ---------- Fichas ---------- */
    async guardarTutor(t) {
      return cambio(() => {
        const nombre = texto(t.nombre);
        if (!nombre) throw fallo('Escriba el nombre del tutor.', 'nombre');
        const tel = texto(t.telefono);
        const telefono = tel ? C.telefonoNormal(tel) : '';
        if (tel && !telefono) throw fallo('Escriba un celular de Chile, por ejemplo +56 9 1234 5678.', 'telefono');
        let x = t.id && e.tutores.find((o) => o.id === t.id);
        if (!x) { x = { id: uid('u') }; e.tutores.push(x); }
        Object.assign(x, { nombre, telefono, correo: texto(t.correo), otroContacto: texto(t.otroContacto), notas: texto(t.notas) });
        return x;
      });
    },
    async guardarMascota(m) {
      return cambio(() => {
        const nombre = texto(m.nombre);
        if (!nombre) throw fallo('Escriba el nombre de la mascota.', 'nombre');
        busca('tutores', m.tutorId, 'El tutor');
        if (!C.ESPECIES.some((x) => x.id === m.especie)) throw fallo('Elija si es perro o gato.', 'especie');
        if (!C.NOMBRE_TAMANO[m.tamano]) throw fallo('Elija el tamaño.', 'tamano');
        const comportamiento = C.NOMBRE_COMPORTAMIENTO[m.comportamiento] ? m.comportamiento : 'tranquilo';
        const pesoTxt = texto(m.peso).replace(',', '.');
        const peso = pesoTxt === '' ? '' : Number(pesoTxt);
        if (peso !== '' && (!Number.isFinite(peso) || peso <= 0 || peso > 120)) throw fallo('Escriba el peso en kilos, por ejemplo 7,5.', 'peso');
        let x = m.id && e.mascotas.find((o) => o.id === m.id);
        if (!x) { x = { id: uid('m') }; e.mascotas.push(x); }
        Object.assign(x, {
          tutorId: m.tutorId, nombre, especie: m.especie, raza: texto(m.raza), tamano: m.tamano, peso, comportamiento,
          alergias: texto(m.alergias), medicas: texto(m.medicas), preferencias: texto(m.preferencias), notas: texto(m.notas)
        });
        return x;
      });
    },

    /* Ficha técnica (en la demo se entra como administración: siempre se puede). */
    async guardarFichaTecnica(m) {
      return cambio(() => {
        const x = busca('mascotas', m.id, 'La mascota');
        if (!C.NOMBRE_TAMANO[m.tamano]) throw fallo('Elija el tamaño.', 'tamano');
        const comportamiento = C.NOMBRE_COMPORTAMIENTO[m.comportamiento] ? m.comportamiento : 'tranquilo';
        const pesoTxt = texto(m.peso).replace(',', '.');
        const peso = pesoTxt === '' ? '' : Number(pesoTxt);
        if (peso !== '' && (!Number.isFinite(peso) || peso <= 0 || peso > 120)) throw fallo('Escriba el peso en kilos, por ejemplo 7,5.', 'peso');
        Object.assign(x, { raza: texto(m.raza), tamano: m.tamano, peso, comportamiento, alergias: texto(m.alergias), medicas: texto(m.medicas), preferencias: texto(m.preferencias), notas: texto(m.notas) });
        return x;
      });
    },

    /* Cómo le fue en la atención (en la demo se entra como administración: siempre se puede). */
    async anotarAtencion(id, txt) {
      return cambio(() => {
        const x = busca('citas', id, 'La cita');
        x.observaciones = texto(txt).slice(0, 1000);
        return x;
      });
    },

    /* ---------- Agenda ---------- */
    async guardarCita(c) {
      return cambio(() => {
        busca('mascotas', c.mascotaId, 'La mascota');
        const serv = busca('servicios', c.servicioId, 'El servicio');
        busca('trabajadores', c.trabajadorId, 'La trabajadora');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(c.fecha || '')) throw fallo('Elija el día.', 'fecha');
        if (!/^\d{2}:\d{2}$/.test(c.hora || '')) throw fallo('Elija la hora.', 'hora');
        const precio = montoValido(c.precio, 'precio', true);
        let x = c.id && e.citas.find((o) => o.id === c.id);
        if (x && x.cobro) throw fallo('Esta cita ya está cobrada. Anule el cobro antes de cambiarla.');
        if (!x) { x = { id: uid('c'), estado: 'agendada', cobro: null, creada: hoyF() }; e.citas.push(x); }
        Object.assign(x, { fecha: c.fecha, hora: c.hora, duracion: serv.duracion, mascotaId: c.mascotaId, servicioId: c.servicioId, trabajadorId: c.trabajadorId, precio, notas: texto(c.notas) });
        return x;
      });
    },
    async cambiarEstado(id, estado) {
      return cambio(() => {
        const c = busca('citas', id, 'La cita');
        if (!C.NOMBRE_ESTADO[estado]) throw fallo('Estado desconocido.');
        if (c.cobro && estado !== 'finalizada') throw fallo('Esta cita ya está cobrada. Primero anule el cobro.');
        c.estado = estado;
        return c;
      });
    },
    async cobrarCita(id, { monto, metodo, extra }) {
      return cambio(() => {
        const c = busca('citas', id, 'La cita');
        if (c.estado === 'cancelada') throw fallo('La cita está cancelada.');
        if (c.cobro) throw fallo('Esta cita ya está cobrada.');
        const n = montoValido(monto);
        metodoValido(metodo);
        const t = busca('trabajadores', c.trabajadorId, 'La trabajadora');
        const serv = e.servicios.find((s) => s.id === c.servicioId);
        const masc = e.mascotas.find((m) => m.id === c.mascotaId);
        // Cita de un día que ya pasó: el cobro va a la caja de ese día (igual que la base real).
        const pasada = c.fecha < hoyF();
        const ext = texto(extra);
        const mv = {
          id: uid('v'), fecha: pasada ? c.fecha : hoyF(), hora: pasada ? c.hora : horaF(), tipo: 'ingreso', origen: 'servicio', metodo, monto: n,
          detalle: (serv ? serv.nombre : 'Servicio') + ' · ' + (masc ? masc.nombre : '') + (ext ? ' · ' + ext : ''), citaId: c.id, trabajadorId: t.id, comisionPct: Number(t.comision) || 0
        };
        e.movimientos.push(mv);
        c.estado = 'finalizada';
        c.cobro = { movId: mv.id, monto: n, metodo, fecha: mv.fecha, hora: mv.hora };
        return { cita: c, movimiento: mv };
      });
    },

    /* ---------- Caja ---------- */
    async registrarGasto({ monto, metodo, detalle }) {
      return cambio(() => {
        const d = texto(detalle);
        if (!d) throw fallo('Escriba en qué se gastó.', 'detalle');
        const mv = { id: uid('v'), fecha: hoyF(), hora: horaF(), tipo: 'egreso', origen: 'gasto', metodo: metodoValido(metodo), monto: montoValido(monto), detalle: d };
        e.movimientos.push(mv);
        return mv;
      });
    },
    async registrarIngreso({ monto, metodo, detalle, fecha }) {
      return cambio(() => {
        const d = texto(detalle);
        if (!d) throw fallo('Escriba de qué es el ingreso.', 'detalle');
        const antes = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha < hoyF();
        const mv = { id: uid('v'), fecha: antes ? fecha : hoyF(), hora: antes ? '12:00' : horaF(), tipo: 'ingreso', origen: 'otro', metodo: metodoValido(metodo), monto: montoValido(monto), detalle: d };
        e.movimientos.push(mv);
        return mv;
      });
    },
    async pagarTrabajadora({ trabajadorId, dia, monto, metodo }) {
      return cambio(() => {
        const t = busca('trabajadores', trabajadorId, 'La trabajadora');
        const mv = {
          id: uid('v'), fecha: hoyF(), hora: horaF(), tipo: 'egreso', origen: 'comision', metodo: metodoValido(metodo), monto: montoValido(monto),
          detalle: 'Pago a ' + t.nombre + ' (trabajo del ' + C.ddmm(dia) + ')', trabajadorId: t.id, diaComision: dia
        };
        e.movimientos.push(mv);
        return mv;
      });
    },
    async anularMovimiento(id) {
      return cambio(() => {
        const i = e.movimientos.findIndex((m) => m.id === id);
        if (i < 0) throw fallo('Ese movimiento ya no existe.');
        const mv = e.movimientos[i];
        if (mv.origen === 'servicio' && mv.citaId) {
          const c = e.citas.find((x) => x.id === mv.citaId);
          if (c) c.cobro = null; // queda finalizada y "por cobrar"
        }
        if (mv.origen === 'venta' && mv.articuloId) {
          const a = e.articulos.find((x) => x.id === mv.articuloId);
          if (a) a.stock += Number(mv.cantidad) || 0;
        }
        e.movimientos.splice(i, 1);
        return mv;
      });
    },

    /* ---------- Inventario ---------- */
    async guardarArticulo(a) {
      return cambio(() => {
        const nombre = texto(a.nombre);
        if (!nombre) throw fallo('Escriba el nombre del artículo.', 'nombre');
        const precio = montoValido(a.precio, 'precio', true);
        const minimo = entero(a.minimo, 'minimo');
        const stock = entero(a.stock, 'stock');
        const codigo = texto(a.codigo).replace(/\s+/g, '');
        if (codigo.length > 40) throw fallo('El código es muy largo.', 'codigo');
        if (codigo && e.articulos.some((o) => o.codigo === codigo && o.id !== a.id)) throw fallo('Ese código ya está en otro artículo.', 'codigo');
        let x = a.id && e.articulos.find((o) => o.id === a.id);
        if (!x) { x = { id: uid('a') }; e.articulos.push(x); }
        Object.assign(x, { nombre, codigo, categoria: texto(a.categoria) || 'Otros', precio, minimo, stock });
        return x;
      });
    },
    async venderArticulo({ articuloId, cantidad, metodo }) {
      return cambio(() => {
        const a = busca('articulos', articuloId, 'El artículo');
        const n = entero(cantidad, 'cantidad', 1);
        if (n > a.stock) throw fallo(a.stock > 0 ? 'Solo quedan ' + a.stock + ' unidades de ' + a.nombre + '.' : 'No queda stock de ' + a.nombre + '.', 'cantidad');
        metodoValido(metodo);
        a.stock -= n;
        const mv = { id: uid('v'), fecha: hoyF(), hora: horaF(), tipo: 'ingreso', origen: 'venta', metodo, monto: a.precio * n, detalle: a.nombre + ' × ' + n, articuloId: a.id, cantidad: n, precioUnit: a.precio };
        e.movimientos.push(mv);
        return { articulo: a, movimiento: mv };
      });
    },
    async ingresoMercaderia({ articuloId, cantidad, costo, pagarDeCaja, metodo, nota }) {
      return cambio(() => {
        const a = busca('articulos', articuloId, 'El artículo');
        const n = entero(cantidad, 'cantidad', 1);
        const c = texto(costo) === '' ? 0 : montoValido(costo, 'costo', true);
        if (pagarDeCaja && c <= 0) throw fallo('Para descontarlo de la caja, escriba cuánto costó.', 'costo');
        if (pagarDeCaja) metodoValido(metodo);
        a.stock += n;
        const en = { id: uid('e'), articuloId: a.id, cantidad: n, costo: c, fecha: hoyF(), nota: texto(nota) };
        e.entradas.push(en);
        if (pagarDeCaja) e.movimientos.push({ id: uid('v'), fecha: hoyF(), hora: horaF(), tipo: 'egreso', origen: 'gasto', metodo, monto: c, detalle: 'Compra de mercadería: ' + a.nombre + ' × ' + n, entradaId: en.id });
        return { articulo: a, entrada: en };
      });
    },

    /* ---------- Demo ---------- */
    async reiniciar() { e = datosEjemplo(hoyF()); guardar(); return copia(e); }
  };
}
