/* ============================================================
   Wawas pet · cálculos puros (sin pantalla ni almacenamiento)
   Los usan la capa de datos, las pantallas y la prueba de node (pruebas/prueba-calculos.mjs).
   ============================================================ */

export const METODOS = [
  { id: 'efectivo', nombre: 'Efectivo' },
  { id: 'transferencia', nombre: 'Transferencia' },
  { id: 'tarjeta', nombre: 'Tarjeta / máquina' }
];
export const NOMBRE_METODO = Object.fromEntries(METODOS.map((m) => [m.id, m.nombre]));

export const ESTADOS = [
  { id: 'agendada', nombre: 'Agendada' },
  { id: 'atencion', nombre: 'En atención' },
  { id: 'finalizada', nombre: 'Finalizada' },
  { id: 'cancelada', nombre: 'Cancelada' },
  { id: 'no_vino', nombre: 'No vino' }
];
export const NOMBRE_ESTADO = Object.fromEntries(ESTADOS.map((e) => [e.id, e.nombre]));

export const TAMANOS = [
  { id: 'chico', nombre: 'Chico' },
  { id: 'mediano', nombre: 'Mediano' },
  { id: 'grande', nombre: 'Grande' }
];
export const NOMBRE_TAMANO = Object.fromEntries(TAMANOS.map((t) => [t.id, t.nombre]));

export const COMPORTAMIENTOS = [
  { id: 'tranquilo', nombre: 'Tranquilo' },
  { id: 'nervioso', nombre: 'Nervioso' },
  { id: 'dificil', nombre: 'Difícil / agresivo' }
];
export const NOMBRE_COMPORTAMIENTO = Object.fromEntries(COMPORTAMIENTOS.map((c) => [c.id, c.nombre]));

export const ESPECIES = [
  { id: 'perro', nombre: 'Perro' },
  { id: 'gato', nombre: 'Gato' }
];

/* ---------- Montos ---------- */
export function pesos(n) {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (v < 0 ? '-$' : '$') + s;
}
/* Acepta "18.000", "$18000", "18 000" y devuelve 18000 (entero) o NaN. */
export function leerMonto(s) {
  if (typeof s === 'number') return Math.round(s);
  const limpio = String(s || '').replace(/[^\d]/g, '');
  return limpio ? parseInt(limpio, 10) : NaN;
}

/* ---------- Fechas (texto AAAA-MM-DD en hora local) ---------- */
const dos = (n) => String(n).padStart(2, '0');
export function iso(d) { return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); }
export function desdeIso(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
/* «Hoy» y «ahora» siempre en hora de Chile, aunque el aparato tenga otra zona horaria (así calza con la caja de la base). */
function enChile(d) {
  try {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
    const g = (t) => p.find((x) => x.type === t).value;
    return { fecha: g('year') + '-' + g('month') + '-' + g('day'), hora: g('hour') + ':' + g('minute') };
  } catch (e) { return { fecha: iso(d), hora: dos(d.getHours()) + ':' + dos(d.getMinutes()) }; }
}
export function hoy(ahora = new Date()) { return enChile(ahora).fecha; }
export function horaActual(ahora = new Date()) { return enChile(ahora).hora; }
export function sumarDias(s, n) { const d = desdeIso(s); d.setDate(d.getDate() + n); return iso(d); }
export function lunesDe(s) { const d = desdeIso(s); const atras = (d.getDay() + 6) % 7; return sumarDias(s, -atras); }
export function diaSemana(s) { return desdeIso(s).getDay(); } // 0 = domingo
export function ddmm(s) { return s ? s.slice(8, 10) + '-' + s.slice(5, 7) : ''; }
export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export function nombreDia(s) { return DIAS[diaSemana(s)]; }
export function nombreDiaCorto(s) { return DIAS_CORTOS[diaSemana(s)]; }
export function semana(s) { const l = lunesDe(s); return [0, 1, 2, 3, 4, 5, 6].map((i) => sumarDias(l, i)); }

/* ---------- Horas ---------- */
export function aMin(h) { const [a, b] = String(h).split(':').map(Number); return a * 60 + (b || 0); }
export function deMin(m) { return dos(Math.floor(m / 60)) + ':' + dos(m % 60); }
export function horaFin(cita) { return deMin(aMin(cita.hora) + (cita.duracion || 60)); }
/* Horas en que se puede agendar ese día, cada `intervalo` minutos. */
export function horasDelDia(config, fecha) {
  const domingo = diaSemana(fecha) === 0;
  const apertura = (domingo && config.aperturaDomingo) || config.apertura;
  const cierre = (domingo && config.cierreDomingo) || config.cierre;
  const out = [];
  for (let m = aMin(apertura); m < aMin(cierre); m += config.intervalo || 30) out.push(deMin(m));
  return out;
}
export function seCruzan(a, b) {
  const a1 = aMin(a.hora), a2 = a1 + (a.duracion || 60);
  const b1 = aMin(b.hora), b2 = b1 + (b.duracion || 60);
  return a1 < b2 && b1 < a2;
}

/* ---------- Servicios y comisiones ---------- */
export function precioServicio(servicio, tamano) {
  if (!servicio) return 0;
  const p = servicio.precios || {};
  return Number(p[tamano] ?? p.mediano ?? 0) || 0;
}
/* Comisión de un servicio cobrado. Se redondea al peso y el resto queda para el local,
   así la suma de las dos partes siempre es igual a lo cobrado. */
export function comision(monto, pct) { return Math.round((Number(monto) || 0) * (Number(pct) || 0) / 100); }
/* IVA que va incluido en un monto con boleta (precio final). Con 19 %: monto × 19 / 119.
   Es un cálculo interno para la dueña; el sistema no informa nada al SII. */
export function ivaIncluido(monto, pct = 19) {
  const p = Number(pct); const q = Number.isFinite(p) && p >= 0 ? p : 19;
  return Math.round((Number(monto) || 0) * q / (100 + q));
}

/* ---------- Teléfonos de Chile ---------- */
/* Deja 9 dígitos que empiezan con 9 (celular). Acepta +56 9 1234 5678, 912345678, 56912345678. */
export function telefonoNormal(s) {
  let d = String(s || '').replace(/\D+/g, '');
  if (d.startsWith('56') && d.length === 11) d = d.slice(2);
  if (d.length === 8) d = '9' + d;
  return /^9\d{8}$/.test(d) ? d : '';
}
export function telefonoBonito(t) { const d = telefonoNormal(t); return d ? '+56 ' + d[0] + ' ' + d.slice(1, 5) + ' ' + d.slice(5) : (t || ''); }
export function enlaceWhatsapp(t, texto) {
  const d = telefonoNormal(t);
  if (!d) return '';
  return 'https://wa.me/56' + d + (texto ? '?text=' + encodeURIComponent(texto) : '');
}

/* ---------- Caja del día ----------
   Cada movimiento: { fecha, tipo: 'ingreso'|'egreso', origen: 'servicio'|'venta'|'otro'|'gasto'|'comision', metodo, monto }
   entró − salió = saldo neto, y lo mismo por cada método de pago. */
export function balanceDia(movimientos, fecha) {
  const r = { fecha, entro: 0, salio: 0, neto: 0, servicios: 0, ventas: 0, otrosIngresos: 0, gastos: 0, pagosTrabajadores: 0, porMetodo: {}, movimientos: [] };
  METODOS.forEach((m) => { r.porMetodo[m.id] = { entro: 0, salio: 0, neto: 0 }; });
  for (const mv of movimientos) {
    if (mv.fecha !== fecha) continue;
    const monto = Number(mv.monto) || 0;
    const pm = r.porMetodo[mv.metodo] || (r.porMetodo[mv.metodo] = { entro: 0, salio: 0, neto: 0 });
    if (mv.tipo === 'ingreso') {
      r.entro += monto; pm.entro += monto;
      if (mv.origen === 'servicio') r.servicios += monto;
      else if (mv.origen === 'venta') r.ventas += monto;
      else r.otrosIngresos += monto;
    } else {
      r.salio += monto; pm.salio += monto;
      if (mv.origen === 'comision') r.pagosTrabajadores += monto;
      else r.gastos += monto;
    }
    r.movimientos.push(mv);
  }
  r.neto = r.entro - r.salio;
  Object.values(r.porMetodo).forEach((pm) => { pm.neto = pm.entro - pm.salio; });
  r.movimientos.sort((a, b) => String(a.hora).localeCompare(String(b.hora)));
  return r;
}

/* ---------- Comisiones del día ----------
   Cuenta los servicios COBRADOS ese día. Cada cobro guarda el % que tenía la trabajadora en ese momento
   (comisionPct), así cambiar el % en Ajustes no cambia los días pasados.
   Los pagos a trabajadoras se cuentan para el día de trabajo que pagan (diaComision). */
export function comisionesDia(movimientos, trabajadores, fecha) {
  const filas = new Map();
  const fila = (id) => {
    if (!filas.has(id)) {
      const t = trabajadores.find((x) => x.id === id) || { id, nombre: 'Sin asignar', comision: 0, color: '#8a8f87', activo: false };
      filas.set(id, { id, nombre: t.nombre, color: t.color, pctActual: t.comision, activo: t.activo !== false, atenciones: 0, generado: 0, comision: 0, local: 0, pagado: 0, pendiente: 0, porcentajes: new Set(), detalle: [] });
    }
    return filas.get(id);
  };
  trabajadores.filter((t) => t.activo !== false).forEach((t) => fila(t.id));
  for (const mv of movimientos) {
    if (mv.tipo === 'ingreso' && mv.origen === 'servicio' && mv.fecha === fecha) {
      const f = fila(mv.trabajadorId);
      const monto = Number(mv.monto) || 0;
      const c = comision(monto, mv.comisionPct);
      f.atenciones += 1; f.generado += monto; f.comision += c; f.local += monto - c;
      f.porcentajes.add(Number(mv.comisionPct) || 0);
      f.detalle.push({ hora: mv.hora, detalle: mv.detalle, monto, pct: mv.comisionPct, comision: c, citaId: mv.citaId });
    }
    if (mv.tipo === 'egreso' && mv.origen === 'comision' && (mv.diaComision || mv.fecha) === fecha) {
      fila(mv.trabajadorId).pagado += Number(mv.monto) || 0;
    }
  }
  /* Pago fijo por día: si la trabajadora cobra un monto fijo y atendió ese día, se le propone ese monto
     en vez del porcentaje (al registrar el pago se puede cambiar). Si no tuvo citas a su nombre (por ejemplo,
     el bañador que baña en citas de otras) y se le pagó con «Trabajó este día», cuenta lo que se le pagó. */
  for (const f of filas.values()) {
    const t = trabajadores.find((x) => x.id === f.id);
    if (t && t.pagoTipo === 'fijo' && (f.atenciones > 0 || f.pagado > 0)) {
      f.fijo = Number(t.pagoFijoDia) || 0;
      f.comision = f.atenciones > 0 ? f.fijo : f.pagado;
      f.local = f.generado - f.comision;
    }
  }
  const lista = [...filas.values()].filter((f) => f.activo || f.generado > 0 || f.pagado > 0);
  const tot = { atenciones: 0, generado: 0, comision: 0, local: 0, pagado: 0, pendiente: 0 };
  lista.forEach((f) => {
    f.pendiente = Math.max(0, f.comision - f.pagado);
    f.porcentajes = [...f.porcentajes];
    f.detalle.sort((a, b) => String(a.hora).localeCompare(String(b.hora)));
    tot.atenciones += f.atenciones; tot.generado += f.generado; tot.comision += f.comision; tot.local += f.local; tot.pagado += f.pagado; tot.pendiente += f.pendiente;
  });
  return { fecha, filas: lista, totales: tot };
}

/* ---------- Inventario ---------- */
export function stockBajo(articulo) { return Number(articulo.stock) <= Number(articulo.minimo); }

/* ---------- Texto ---------- */
export function sinTildes(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
