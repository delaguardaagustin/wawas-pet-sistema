/* ============================================================
   Wawas pet · pantallas del sistema (agenda, fichas, caja, pagos, inventario, ajustes)
   Solo habla con la capa de datos (datos.js) y con los cálculos puros (calculos.js).
   ============================================================ */
import { crearDatos } from './datos.js';
import * as C from './calculos.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const miles = (n) => C.pesos(n).replace('$', '');
const primerNombre = (s) => String(s || '').trim().split(/\s+/)[0] || '';

let D = null;   // capa de datos
let S = null;   // copia de todos los datos
let M = null;   // índices por id
const ui = {
  vista: 'agenda', id: null,
  fecha: C.hoy(), modo: 'semana', trab: 'todas',
  fechaCaja: C.hoy(), fechaCom: C.hoy(),
  buscar: '', buscarInv: ''
};
let hojaActual = null; // { tipo: 'cita', id } para refrescar la hoja abierta

/* Cuenta de trabajador (modo real): ve solo su agenda, las mascotas que atiende y su pago del día. */
const esTrab = () => !!(D && D.rol === 'trabajador');
const VISTAS_TRAB = new Set(['agenda', 'mascota', 'comisiones']);
const SOLO_ADMIN = new Set(['agendar', 'agendarEn', 'editarCita', 'cobrar', 'finalizarSinCobro', 'anularMov', 'nuevoTutor', 'editarTutor',
  'nuevaMascota', 'editarMascota', 'gasto', 'vender', 'ingreso', 'nuevoArticulo', 'editarArticulo', 'pagar', 'editarTrab', 'editarServ', 'reiniciar']);
/* El trabajador ve la agenda de todos desde hoy, pero solo mueve el estado de SUS citas. */
const miTrab = () => (D && D.perfil && D.perfil.trabajadorId) || '';
const esMia = (c) => !esTrab() || (!!miTrab() && (c.trabajadorId === miTrab() || c.ayudanteId === miTrab()));
/* «Por cobrar» solo lo ve la administración (el trabajador no ve los cobros de los demás). */
const porCobrar = (c) => !esTrab() && c.estado === 'finalizada' && !c.cobro;
/* Cita que ya no cuenta: cancelada o la mascota no vino. */
const inactiva = (c) => c.estado === 'cancelada' || c.estado === 'no_vino';
/* Quien atiende una cita puede anotar cómo le fue y completar la ficha el mismo día o hasta 7 días después
   (la base revisa lo mismo); la administración, siempre. */
const DIAS_ANOTAR = 7;
const recienteParaAnotar = (c) => c.fecha <= C.hoy() && c.fecha >= C.sumarDias(C.hoy(), -DIAS_ANOTAR);
const puedeAnotar = (c) => !inactiva(c) && (!esTrab() || (esMia(c) && recienteParaAnotar(c)));
const atiendeHoy = (mascotaId) => S.citas.some((c) => c.mascotaId === mascotaId && esMia(c) && !inactiva(c) && recienteParaAnotar(c));
const faltas = (mascotaId) => S.citas.filter((c) => c.mascotaId === mascotaId && c.estado === 'no_vino').length;

/* ---------- Íconos ---------- */
const svg = (d) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
const I = {
  wa: svg('<path d="M3.5 20.5l1.3-4.2A8.6 8.6 0 1 1 8 19.4z"/><path d="M9 8.6c.2 2.9 2.6 5.4 5.6 5.8l1-1.1 1.9.8-.4 1.8c-4.6.4-8.8-3.6-8.5-8.3l1.8-.4.8 1.9z"/>'),
  tel: svg('<path d="M5 3.5h3.6l1.6 4.4-2.2 1.4a11 11 0 0 0 6.2 6.2l1.4-2.2 4.4 1.6V18.5A2 2 0 0 1 18 20.5 15.5 15.5 0 0 1 3.5 6 2 2 0 0 1 5 3.5z"/>'),
  izq: svg('<path d="M15 5l-7 7 7 7"/>'),
  der: svg('<path d="M9 5l7 7-7 7"/>'),
  mas: svg('<path d="M12 5v14M5 12h14"/>'),
  alerta: svg('<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17v.01"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  perro: svg('<path d="M8 6.5 4 5l-.5 6 2.5 1.5"/><path d="M16 6.5 20 5l.5 6-2.5 1.5"/><path d="M8 6.5h8l1.5 6c0 4-2.5 7-5.5 7s-5.5-3-5.5-7z"/><path d="M10 12v.01M14 12v.01M11 15.5h2"/>'),
  gato: svg('<path d="M5 4.5l2.5 4.5h9L19 4.5l.5 8.5c0 4-3.4 6.5-7.5 6.5S4.5 17 4.5 13z"/><path d="M9.5 12.5v.01M14.5 12.5v.01M11 15.5l1 .8 1-.8"/>'),
  reloj: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  caja: svg('<rect x="3" y="6.5" width="18" height="12" rx="2"/><circle cx="12" cy="12.5" r="2.6"/>')
};
const iconoEspecie = (m) => (m && m.especie === 'gato' ? I.gato : I.perro);

/* ---------- Avisos y confirmación ---------- */
let avisoTimer = null;
function aviso(texto, tipo = 'ok') {
  const el = $('#aviso');
  el.textContent = texto;
  el.className = 'aviso visible aviso-' + tipo;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { el.className = 'aviso'; }, tipo === 'error' ? 5200 : 3600);
}
function confirmar(texto, si = 'Sí, seguir') {
  const dlg = $('#confirmar');
  $('#conf-texto').textContent = texto;
  $('#conf-si').textContent = si;
  return new Promise((resolver) => {
    const fin = (v) => { dlg.removeEventListener('click', clic); dlg.removeEventListener('cancel', cancelar); if (dlg.open) dlg.close(); resolver(v); };
    const clic = (ev) => { const b = ev.target.closest('[data-resp]'); if (b) fin(b.dataset.resp === 'si'); else if (ev.target === dlg) fin(false); };
    const cancelar = (ev) => { ev.preventDefault(); fin(false); };
    dlg.addEventListener('click', clic);
    dlg.addEventListener('cancel', cancelar);
    dlg.showModal();
    $('#conf-si').focus();
  });
}

/* ---------- Hoja (ventana) ---------- */
function abrirHoja(titulo, html, montar, actual = null) {
  const dlg = $('#hoja');
  $('#hoja-titulo').textContent = titulo;
  const cont = $('#hoja-cont');
  cont.innerHTML = '<div class="hoja-pieza">' + html + '</div>';
  hojaActual = actual;
  if (!dlg.open) dlg.showModal();
  cont.scrollTop = 0;
  const pieza = cont.firstElementChild;
  if (montar) montar(pieza);
  const foco = pieza.querySelector('[autofocus]');
  if (foco) foco.focus();
}
function cerrarHoja() { const dlg = $('#hoja'); if (dlg.open) dlg.close(); }

/* Envía un formulario mostrando el error junto al campo que falló. */
function formulario(form, enviar) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = form.querySelector('.error');
    const btn = form.querySelector('[type="submit"]');
    $$('[aria-invalid]', form).forEach((x) => x.removeAttribute('aria-invalid'));
    if (err) err.textContent = '';
    if (btn) btn.disabled = true;
    try {
      await enviar(Object.fromEntries(new FormData(form)));
    } catch (e) {
      if (err) err.textContent = e.message || 'No se pudo guardar.';
      const campo = e.campo && form.querySelector('[name="' + e.campo + '"]');
      if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
    } finally {
      if (btn && btn.isConnected) btn.disabled = false;
    }
  });
}

/* ---------- Datos ---------- */
function indexar() {
  const mapa = (l) => new Map(l.map((x) => [x.id, x]));
  M = { masc: mapa(S.mascotas), tutor: mapa(S.tutores), serv: mapa(S.servicios), trab: mapa(S.trabajadores), art: mapa(S.articulos) };
  // Mascotas agrupadas por tutor y texto de búsqueda de cada tutor: con ~1.800 fichas, buscarlas una por una era lento.
  M.mascPorTutor = new Map();
  for (const m of S.mascotas) { const l = M.mascPorTutor.get(m.tutorId); if (l) l.push(m); else M.mascPorTutor.set(m.tutorId, [m]); }
  for (const l of M.mascPorTutor.values()) l.sort((a, b) => a.nombre.localeCompare(b.nombre));
  M.textoTutor = new Map(S.tutores.map((t) => [t.id, C.sinTildes(t.nombre + ' ' + (M.mascPorTutor.get(t.id) || []).map((m) => m.nombre + ' ' + m.raza).join(' '))]));
  S.tutores.sort((a, b) => a.nombre.localeCompare(b.nombre));
}
async function refrescar() {
  S = await D.cargar();
  indexar();
  render();
  if (hojaActual && hojaActual.tipo === 'cita' && $('#hoja').open) hojaCita(hojaActual.id);
}
const trabajadorasActivas = () => S.trabajadores.filter((t) => t.activo !== false);
const serviciosActivos = () => S.servicios.filter((s) => s.activo !== false);
const mascotasDe = (tutorId) => (M.mascPorTutor && M.mascPorTutor.get(tutorId)) || [];
function citaInfo(c) {
  const m = M.masc.get(c.mascotaId) || { nombre: '(mascota borrada)', especie: 'perro', raza: '', tamano: 'mediano' };
  const t = M.tutor.get(m.tutorId) || { nombre: '', telefono: '' };
  const s = M.serv.get(c.servicioId) || { nombre: 'Servicio' };
  const w = M.trab.get(c.trabajadorId) || { nombre: 'Sin asignar', color: '#8a8f87' };
  return { m, t, s, w };
}
const ordenCita = (a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora) || a.trabajadorId.localeCompare(b.trabajadorId);
function citasDelDia(fecha, trab = ui.trab) {
  return S.citas.filter((c) => c.fecha === fecha && (trab === 'todas' || c.trabajadorId === trab)).sort(ordenCita);
}
function historial(mascotaId) {
  return S.citas.filter((c) => c.mascotaId === mascotaId && c.estado === 'finalizada').sort((a, b) => ordenCita(b, a));
}
function alertas(m) {
  const out = [];
  if (!m) return out;
  if (m.comportamiento === 'nervioso') out.push({ clase: 'nervioso', corto: 'Nervioso', largo: 'Comportamiento: nervioso' });
  if (m.comportamiento === 'dificil') out.push({ clase: 'dificil', corto: 'Difícil', largo: 'Comportamiento: difícil / agresivo' });
  if (m.alergias) out.push({ clase: 'alergia', corto: 'Alergia', largo: 'Alergia: ' + m.alergias });
  if (m.medicas) out.push({ clase: 'medica', corto: 'Cuidado médico', largo: 'Cuidado médico: ' + m.medicas });
  const nf = faltas(m.id);
  if (nf > 0) {
    const tope = Number(S.config.faltasParaAbono) || 3;
    out.push({ clase: 'falta', corto: nf + (nf === 1 ? ' falta' : ' faltas'),
      largo: 'No vino ' + nf + (nf === 1 ? ' vez' : ' veces') + (nf >= tope ? ': pedir abono antes de agendar.' : '.') });
  }
  return out;
}
const chipsAlerta = (m) => alertas(m).map((a) => '<span class="alerta-chip al-' + a.clase + '">' + esc(a.corto) + '</span>').join('');
function cajaAlertas(m) {
  const al = alertas(m);
  if (!al.length) return '';
  return '<ul class="alertas">' + al.map((a) => '<li class="al-' + a.clase + '">' + I.alerta + '<span>' + esc(a.largo) + '</span></li>').join('') + '</ul>';
}
function botonWa(t, textoMsj, etiqueta = 'WhatsApp', clase = 'btn btn-wa') {
  const url = t && C.enlaceWhatsapp(t.telefono, textoMsj);
  if (!url) return '';
  return '<a class="' + clase + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + I.wa + '<span>' + esc(etiqueta) + '</span></a>';
}
function botonTel(t, clase = 'btn btn-o') {
  const d = t && C.telefonoNormal(t.telefono);
  return d ? '<a class="' + clase + '" href="tel:+56' + d + '">' + I.tel + '<span>Llamar</span></a>' : '';
}
function mensajeCita(c) {
  const { m, t, s } = citaInfo(c);
  const n = primerNombre(t.nombre);
  if (c.estado === 'atencion' || c.estado === 'finalizada') {
    return 'Hola ' + n + ', le escribimos de ' + S.config.nombre + ': ya terminamos con ' + m.nombre + ' (' + s.nombre.toLowerCase() + '). Puede pasar a retirar a ' + m.nombre + ' cuando quiera.';
  }
  return 'Hola ' + n + ', le escribimos de ' + S.config.nombre + ' para confirmar la hora de ' + m.nombre + ' el ' + C.nombreDia(c.fecha).toLowerCase() + ' ' + C.ddmm(c.fecha) + ' a las ' + c.hora + ' (' + s.nombre.toLowerCase() + ').';
}
const etiquetaDia = (f) => C.nombreDia(f) + ' ' + C.ddmm(f) + (f === C.hoy() ? ' · hoy' : '');
const sinDatos = (t) => '<p class="vacio">' + esc(t) + '</p>';

/* ============================================================
   AGENDA
   ============================================================ */
function filtroTrabajadoras() {
  return '<div class="filtro" role="group" aria-label="Mostrar trabajadora">' +
    '<button type="button" data-acc="agTrab" data-trab="todas" aria-pressed="' + (ui.trab === 'todas') + '">Todas</button>' +
    trabajadorasActivas().map((t) => '<button type="button" data-acc="agTrab" data-trab="' + t.id + '" aria-pressed="' + (ui.trab === t.id) + '" style="--tc:' + esc(t.color) + '"><i class="punto"></i>' + esc(t.nombre) + '</button>').join('') +
    '</div>';
}
function resumenCitas(lista) {
  const n = (e) => lista.filter((c) => c.estado === e).length;
  const activas = lista.filter((c) => !inactiva(c)).length;
  const nPorCobrar = lista.filter(porCobrar).length;
  const partes = [activas + (activas === 1 ? ' cita' : ' citas')];
  if (n('finalizada')) partes.push(n('finalizada') + ' finalizada' + (n('finalizada') > 1 ? 's' : ''));
  if (n('atencion')) partes.push(n('atencion') + ' en atención');
  if (nPorCobrar) partes.push(nPorCobrar + ' por cobrar');
  if (n('cancelada')) partes.push(n('cancelada') + ' cancelada' + (n('cancelada') > 1 ? 's' : ''));
  if (n('no_vino')) partes.push(n('no_vino') + ' no vino');
  return partes.join(' · ');
}
function accionRapida(c) {
  const { t } = citaInfo(c);
  if (esTrab()) {
    if (!esMia(c)) return '';
    if (c.estado === 'agendada') return '<div class="cita-acc"><button type="button" class="btn btn-o" data-acc="estado" data-id="' + c.id + '" data-estado="atencion">Iniciar atención</button></div>';
    if (c.estado === 'atencion') return '<div class="cita-acc"><button type="button" class="btn btn-p" data-acc="estado" data-id="' + c.id + '" data-estado="finalizada">Terminé</button></div>';
    return '';
  }
  if (c.estado === 'agendada') {
    return '<div class="cita-acc"><button type="button" class="btn btn-o" data-acc="estado" data-id="' + c.id + '" data-estado="atencion">Iniciar atención</button>' + botonWa(t, mensajeCita(c), 'Confirmar', 'btn btn-wa-o') + '</div>';
  }
  if (c.estado === 'atencion') {
    return '<div class="cita-acc"><button type="button" class="btn btn-p" data-acc="cobrar" data-id="' + c.id + '">Finalizar y cobrar</button>' + botonWa(t, mensajeCita(c), 'Avisar', 'btn btn-wa-o') + '</div>';
  }
  if (c.estado === 'finalizada' && !c.cobro) {
    return '<div class="cita-acc"><button type="button" class="btn btn-p" data-acc="cobrar" data-id="' + c.id + '">Cobrar ' + C.pesos(c.precio) + '</button>' + botonWa(t, mensajeCita(c), 'Avisar', 'btn btn-wa-o') + '</div>';
  }
  if (c.estado === 'finalizada' && c.cobro) {
    return '<p class="cobrado-linea">' + I.check + 'Cobrado ' + C.pesos(c.cobro.monto) + ' · ' + esc(C.NOMBRE_METODO[c.cobro.metodo]) + '</p>';
  }
  return '';
}
function tarjetaCita(c) {
  const { m, t, s, w } = citaInfo(c);
  return '<article class="cita est-' + c.estado + '" style="--tc:' + esc(w.color) + '">' +
    '<button type="button" class="cita-abrir" data-acc="verCita" data-id="' + c.id + '" aria-label="Ver cita de ' + esc(m.nombre) + ' a las ' + c.hora + '">' +
      '<span class="cita-hora"><b>' + c.hora + '</b><small>' + C.horaFin(c) + '</small></span>' +
      '<span class="cita-info">' +
        '<span class="cita-masc">' + iconoEspecie(m) + '<b>' + esc(m.nombre) + '</b><small>' + esc([m.raza, C.NOMBRE_TAMANO[m.tamano]].filter(Boolean).join(' · ')) + '</small></span>' +
        '<span class="cita-serv">' + esc(s.nombre) + ' · ' + C.pesos(c.precio) + '</span>' +
        '<span class="cita-meta"><span class="trab-pt"><i class="punto"></i>' + esc(w.nombre) + '</span><span>' + esc(t.nombre) + '</span></span>' +
        (alertas(m).length ? '<span class="cita-alertas">' + chipsAlerta(m) + '</span>' : '') +
      '</span>' +
      '<span class="estado est-' + c.estado + '">' + C.NOMBRE_ESTADO[c.estado] + (porCobrar(c) ? ' · por cobrar' : '') + '</span>' +
    '</button>' + accionRapida(c) +
  '</article>';
}
function agendaMovil(dias) {
  const hoy = C.hoy();
  const lista = citasDelDia(ui.fecha);
  return '<div class="semana-nav">' +
      '<button type="button" class="boton-icono" data-acc="agMover" data-n="-7" aria-label="Semana anterior">' + I.izq + '</button>' +
      '<span>' + C.ddmm(dias[0]) + ' al ' + C.ddmm(dias[6]) + '</span>' +
      '<button type="button" class="boton-icono" data-acc="agMover" data-n="7" aria-label="Semana siguiente">' + I.der + '</button>' +
      (ui.fecha !== hoy ? '<button type="button" class="btn btn-o btn-chico" data-acc="agHoy">Hoy</button>' : '') +
    '</div>' +
    '<div class="tira-dias" role="tablist" aria-label="Días de la semana">' +
      dias.map((d) => {
        const n = citasDelDia(d).filter((c) => !inactiva(c)).length;
        return '<button type="button" role="tab" class="tira-dia' + (d === hoy ? ' es-hoy' : '') + '" aria-selected="' + (d === ui.fecha) + '" data-acc="agDia" data-fecha="' + d + '"><span>' + C.nombreDiaCorto(d) + '</span><b>' + d.slice(8) + '</b><small>' + (n || '–') + '</small></button>';
      }).join('') +
    '</div>' +
    '<div class="dia-cab"><h2>' + esc(etiquetaDia(ui.fecha)) + '</h2><p>' + esc(resumenCitas(lista)) + '</p></div>' +
    '<div class="lista-citas">' + (lista.map(tarjetaCita).join('') || sinDatos('No hay citas este día. Toque «Agendar» para anotar una.')) + '</div>';
}
/* Escritorio · Semana: una fila por trabajadora y una columna por día */
function agendaSemana(dias) {
  const hoy = C.hoy();
  const trabs = trabajadorasActivas().filter((t) => ui.trab === 'todas' || t.id === ui.trab);
  return '<div class="gs" style="--dias:7">' +
    '<div class="gs-esq">Trabajadora</div>' +
    dias.map((d) => {
      const n = citasDelDia(d).filter((c) => !inactiva(c)).length;
      return '<button type="button" class="gs-dia' + (d === hoy ? ' es-hoy' : '') + '" data-acc="agVerDia" data-fecha="' + d + '" title="Ver el día por horas"><b>' + C.nombreDiaCorto(d) + ' ' + C.ddmm(d) + '</b><small>' + n + (n === 1 ? ' cita' : ' citas') + '</small></button>';
    }).join('') +
    trabs.map((t) => '<div class="gs-trab" style="--tc:' + esc(t.color) + '"><i class="punto"></i><b>' + esc(t.nombre) + '</b><small>' + (esTrab() ? '' : t.pagoTipo === 'fijo' ? 'fijo ' + C.pesos(t.pagoFijoDia) : t.comision + ' %') + '</small></div>' +
      dias.map((d) => {
        const lista = citasDelDia(d, t.id);
        return '<div class="gs-celda' + (d === hoy ? ' es-hoy' : '') + '" data-acc="agendarEn" data-fecha="' + d + '" data-trab="' + t.id + '">' +
          lista.map((c) => {
            const { m, s } = citaInfo(c);
            return '<button type="button" class="mchip est-' + c.estado + '" style="--tc:' + esc(t.color) + '" data-acc="verCita" data-id="' + c.id + '" title="' + esc(c.hora + ' ' + m.nombre + ' · ' + s.nombre + ' · ' + C.NOMBRE_ESTADO[c.estado]) + '">' +
              '<span class="mchip-l1"><b>' + c.hora + '</b> ' + esc(m.nombre) + '</span><small>' + esc(s.nombre) + '</small><span class="mchip-est">' + C.NOMBRE_ESTADO[c.estado] + (porCobrar(c) ? ' · por cobrar' : '') + '</span></button>';
          }).join('') +
          '<span class="gs-agregar" aria-hidden="true">+</span></div>';
      }).join('')).join('') +
  '</div>';
}
/* Escritorio · Día: horas hacia abajo y una columna por trabajadora */
function agendaDia(fecha) {
  const trabs = trabajadorasActivas().filter((t) => ui.trab === 'todas' || t.id === ui.trab);
  const ini = C.aMin(S.config.apertura);
  const fin = C.aMin(S.config.cierre);
  const slots = Math.ceil((fin - ini) / 30);
  let horas = '';
  for (let m = ini; m < fin; m += 60) horas += '<span style="top:calc(var(--slot) * ' + ((m - ini) / 30) + ')">' + C.deMin(m) + '</span>';
  const cerrado = C.aMin(C.diaSemana(fecha) === 0 ? S.config.cierreDomingo : S.config.cierre);
  return '<div class="dia-cab dia-cab-esc"><h2>' + esc(etiquetaDia(fecha)) + '</h2><p>' + esc(resumenCitas(citasDelDia(fecha))) + '</p></div>' +
    '<div class="gd" style="--cols:' + Math.max(1, trabs.length) + ';--slots:' + slots + '">' +
    '<div class="gd-cab"><span></span>' + trabs.map((t) => '<span style="--tc:' + esc(t.color) + '"><i class="punto"></i>' + esc(t.nombre) + '</span>').join('') + '</div>' +
    '<div class="gd-cuerpo"><div class="gd-horas">' + horas + '</div>' +
    trabs.map((t) => {
      const lista = citasDelDia(fecha, t.id);
      // carriles por si hay dos citas a la misma hora
      const fines = [];
      const carril = lista.map((c) => {
        const a = C.aMin(c.hora);
        let k = fines.findIndex((f) => f <= a);
        if (k < 0) { k = fines.length; fines.push(0); }
        fines[k] = a + (c.duracion || 60);
        return k;
      });
      const n = Math.max(1, fines.length);
      const sombra = cerrado < fin ? '<span class="gd-cerrado" style="top:calc(var(--slot) * ' + ((cerrado - ini) / 30) + ')">Cerrado</span>' : '';
      return '<div class="gd-col" data-acc="agendarEn" data-fecha="' + fecha + '" data-trab="' + t.id + '" data-ini="' + ini + '" data-slots="' + slots + '">' + sombra +
        lista.map((c, i) => {
          const { m, s } = citaInfo(c);
          const top = (C.aMin(c.hora) - ini) / 30;
          const alto = (c.duracion || 60) / 30;
          return '<button type="button" class="dchip est-' + c.estado + '" style="--tc:' + esc(t.color) + ';top:calc(var(--slot) * ' + top + ' + 1px);height:calc(var(--slot) * ' + alto + ' - 3px);left:calc(' + (carril[i] * 100 / n) + '% + 3px);width:calc(' + (100 / n) + '% - 6px)" data-acc="verCita" data-id="' + c.id + '">' +
            '<span class="dchip-l1"><b>' + c.hora + '</b> ' + esc(m.nombre) + ' ' + chipsAlerta(m) + '</span><small>' + esc(s.nombre) + ' · ' + C.NOMBRE_ESTADO[c.estado] + (porCobrar(c) ? ' · por cobrar' : '') + '</small></button>';
        }).join('') + '</div>';
    }).join('') +
    '</div></div>';
}
function vistaAgenda() {
  const dias = C.semana(ui.fecha);
  const paso = ui.modo === 'semana' ? 7 : 1;
  const sub = ui.modo === 'semana' ? 'Semana del ' + C.ddmm(dias[0]) + ' al ' + C.ddmm(dias[6]) : etiquetaDia(ui.fecha);
  return '<div class="vista-cab">' +
      '<div><h1>Agenda</h1><p class="sub solo-escritorio">' + esc(sub) + '</p></div>' +
      '<div class="cab-acc solo-escritorio">' +
        '<div class="nav-fecha"><button type="button" class="boton-icono" data-acc="agMover" data-n="' + (-paso) + '" aria-label="Anterior">' + I.izq + '</button>' +
        '<button type="button" class="btn btn-o btn-chico" data-acc="agHoy">Hoy</button>' +
        '<button type="button" class="boton-icono" data-acc="agMover" data-n="' + paso + '" aria-label="Siguiente">' + I.der + '</button></div>' +
        '<div class="seg" role="group" aria-label="Ver por"><button type="button" data-acc="agModo" data-modo="dia" aria-pressed="' + (ui.modo === 'dia') + '">Día</button><button type="button" data-acc="agModo" data-modo="semana" aria-pressed="' + (ui.modo === 'semana') + '">Semana</button></div>' +
        '<button type="button" class="btn btn-p" data-acc="agendar">' + I.mas + 'Agendar</button>' +
      '</div>' +
    '</div>' +
    filtroTrabajadoras() +
    '<div class="ag-movil">' + agendaMovil(dias) + '</div>' +
    '<div class="ag-escritorio">' + (ui.modo === 'semana' ? agendaSemana(dias) : agendaDia(ui.fecha)) + '</div>';
}

/* ---------- Hoja: detalle de la cita ---------- */
function historialMini(mascotaId, n, excluir) {
  const h = historial(mascotaId).filter((c) => c.id !== excluir).slice(0, n);
  if (!h.length) return sinDatos(excluir ? 'No tiene atenciones anteriores a esta.' : 'Todavía no tiene atenciones anotadas.');
  return '<ul class="hist-mini">' + h.map((c) => {
    const { s, w } = citaInfo(c);
    return '<li><span class="hm-fecha">' + C.ddmm(c.fecha) + '</span><span>' + esc(s.nombre) + ' <small>con ' + esc(w.nombre) + '</small>' + (c.notas ? '<small class="hm-nota">' + esc(c.notas) + '</small>' : '') + (c.observaciones ? '<small class="hm-nota">Cómo le fue: ' + esc(c.observaciones) + '</small>' : '') + '</span><b>' + C.pesos(c.cobro ? c.cobro.monto : c.precio) + '</b></li>';
  }).join('') + '</ul>';
}
function hojaCita(id) {
  const c = S.citas.find((x) => x.id === id);
  if (!c) { cerrarHoja(); return; }
  const { m, t, s, w } = citaInfo(c);
  const trab = esTrab();
  const cobro = trab ? '' : c.cobro
    ? '<div class="cobrado">' + I.check + '<span>Cobrado <b>' + C.pesos(c.cobro.monto) + '</b> en ' + esc(C.NOMBRE_METODO[c.cobro.metodo].toLowerCase()) + ' el ' + C.ddmm(c.cobro.fecha) + ' a las ' + c.cobro.hora + '.</span><button type="button" class="btn-link" data-acc="anularMov" data-id="' + c.cobro.movId + '">Anular cobro</button></div>' +
      '<p class="nota">Para corregir quién la atendió o el servicio: anule el cobro, cambie la cita y cóbrela de nuevo. El cobro vuelve a la caja del día de la cita.</p>'
    : (!inactiva(c) ? '<button type="button" class="btn btn-p btn-ancho btn-grande" data-acc="cobrar" data-id="' + c.id + '">' + I.caja + (c.estado === 'finalizada' ? 'Cobrar ' : 'Finalizar y cobrar ') + C.pesos(c.precio) + '</button>' : '');
  abrirHoja(m.nombre + ' · ' + C.nombreDiaCorto(c.fecha) + ' ' + C.ddmm(c.fecha) + ' ' + c.hora,
    '<div class="det-masc">' +
      '<span class="det-icono">' + iconoEspecie(m) + '</span>' +
      '<div><b>' + esc(m.nombre) + '</b><small>' + esc([m.raza, C.NOMBRE_TAMANO[m.tamano], m.peso ? String(m.peso).replace('.', ',') + ' kg' : ''].filter(Boolean).join(' · ')) + '</small>' + (t.nombre ? '<small>Tutor: ' + esc(t.nombre) + (t.telefono ? ' · ' + esc(C.telefonoBonito(t.telefono)) : '') + '</small>' : '') + '</div>' +
    '</div>' +
    '<div class="fila-botones">' + botonWa(t, mensajeCita(c)) + botonTel(t) + '<a class="btn btn-o" href="#mascota/' + m.id + '">Ver ficha</a></div>' +
    cajaAlertas(m) +
    (m.preferencias ? '<p class="pref"><b>Preferencias:</b> ' + esc(m.preferencias) + '</p>' : '') +
    '<dl class="datos">' +
      '<div><dt>Servicio</dt><dd>' + esc(s.nombre) + '</dd></div>' +
      '<div><dt>Atiende</dt><dd><span class="trab-pt" style="--tc:' + esc(w.color) + '"><i class="punto"></i>' + esc(w.nombre) + '</span></dd></div>' +
      '<div><dt>Hora</dt><dd>' + c.hora + ' a ' + C.horaFin(c) + '</dd></div>' +
      '<div><dt>Precio</dt><dd>' + C.pesos(c.precio) + '</dd></div>' +
      (c.notas ? '<div class="ancho"><dt>Notas</dt><dd>' + esc(c.notas) + '</dd></div>' : '') +
    '</dl>' +
    '<h3 class="h-sec">Estado</h3>' +
    (trab && !esMia(c) ? '<p class="nota">Esta cita la atiende ' + esc(w.nombre) + '. Solo quien la atiende puede cambiar su estado.</p>' : '') +
    (trab && puedeAnotar(c) ? '<div class="fila-botones"><button type="button" class="btn btn-o" data-acc="fichaTec" data-id="' + m.id + '">Anotar en la ficha de ' + esc(m.nombre) + '</button></div>' : '') +
    '<div class="seg seg-estado" role="group" aria-label="Estado de la cita">' + C.ESTADOS.filter((e) => (trab && !esMia(c)) ? e.id === c.estado : !trab || e.id === c.estado || (c.estado === 'agendada' && (e.id === 'atencion' || e.id === 'finalizada')) || (c.estado === 'atencion' && e.id === 'finalizada')).map((e) => '<button type="button" class="se-' + e.id + '" data-acc="estado" data-id="' + c.id + '" data-estado="' + e.id + '" aria-pressed="' + (c.estado === e.id) + '">' + e.nombre + '</button>').join('') + '</div>' +
    cobro +
    (!c.cobro && !trab ? '<div class="fila-botones"><button type="button" class="btn btn-o" data-acc="editarCita" data-id="' + c.id + '">Cambiar día, hora o servicio</button></div>' : '') +
    '<h3 class="h-sec">Cómo le fue</h3>' +
    (c.observaciones ? '<p class="pref">' + esc(c.observaciones) + '</p>' : (puedeAnotar(c) ? '' : sinDatos('Sin observaciones de esta atención.'))) +
    (puedeAnotar(c) ? '<div class="fila-botones"><button type="button" class="btn btn-o" data-acc="anotarAtencion" data-id="' + c.id + '">' + (c.observaciones ? 'Cambiar lo anotado' : 'Anotar cómo se portó y observaciones') + '</button></div>' : '') +
    '<h3 class="h-sec">Atenciones anteriores de ' + esc(m.nombre) + '</h3>' + historialMini(m.id, 3, c.id),
    null, { tipo: 'cita', id });
}

/* ---------- Hoja: cobrar ---------- */
function opcionesMetodo(nombre = 'metodo', elegido = 'efectivo') {
  return '<div class="opciones opciones-3">' + C.METODOS.map((x) => '<label class="opcion"><input type="radio" name="' + nombre + '" value="' + x.id + '"' + (x.id === elegido ? ' checked' : '') + '><span>' + esc(x.nombre) + '</span></label>').join('') + '</div>';
}
function hojaCobro(id) {
  const c = S.citas.find((x) => x.id === id);
  if (!c) return;
  const { m, s, w } = citaInfo(c);
  /* Extras que se suman al cobro (colorimetría): los servicios cuyo nombre parte con «Colorimetría». */
  const extras = serviciosActivos().filter((x) => /^colorimetr/i.test(x.nombre) && x.id !== c.servicioId)
    .map((x) => ({ id: x.id, nombre: x.nombre.replace(/^colorimetr[ií]a\s*·?\s*/i, ''), precio: Number((x.precios || {})[m.tamano]) || 0 }))
    .filter((x) => x.precio > 0);
  const pasada = c.fecha < C.hoy();
  abrirHoja('Cobrar · ' + m.nombre,
    '<form class="form" novalidate>' +
      '<p class="resumen-cobro"><b>' + esc(s.nombre) + '</b> para ' + esc(m.nombre) + ' · atendió <span class="trab-pt" style="--tc:' + esc(w.color) + '"><i class="punto"></i>' + esc(w.nombre) + '</span></p>' +
      (pasada ? '<p class="nota">Esta cita fue el ' + esc(C.nombreDia(c.fecha).toLowerCase()) + ' ' + C.ddmm(c.fecha) + ': el cobro queda en la caja de ese día.</p>' : '') +
      (extras.length ? '<fieldset class="campo"><legend>Colorimetría <small>(se suma al monto)</small></legend><div class="opciones">' +
        extras.map((x) => '<label class="opcion"><input type="checkbox" name="extra" value="' + x.id + '" data-precio="' + x.precio + '" data-nombre="' + esc(x.nombre) + '"><span>' + esc(x.nombre) + ' · ' + C.pesos(x.precio) + '</span></label>').join('') +
        '</div></fieldset>' : '') +
      '<label class="campo"><span>Monto cobrado</span><span class="con-peso"><input name="monto" inputmode="numeric" autocomplete="off" value="' + miles(c.precio) + '" required></span></label>' +
      '<label class="campo"><span>Retiro a domicilio <small>(aparte, si hubo)</small></span><span class="con-peso"><input name="retiro" inputmode="numeric" autocomplete="off" placeholder="0"></span></label>' +
      '<fieldset class="campo"><legend>Método de pago</legend>' + opcionesMetodo() + '</fieldset>' +
      '<p class="reparto" data-reparto></p>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Cobrar y sumar a la caja</button>' +
      (c.estado !== 'finalizada' ? '<button class="btn btn-o btn-ancho" type="button" data-acc="finalizarSinCobro" data-id="' + c.id + '">Finalizar y cobrar después</button>' : '') +
    '</form>',
    (p) => {
      const form = $('form', p);
      const reparto = () => {
        const n = C.leerMonto(form.monto.value);
        const fijo = w.pagoTipo === 'fijo';
        const com = Number.isFinite(n) && !fijo ? C.comision(n, w.comision) : 0;
        $('[data-reparto]', p).innerHTML = !(Number.isFinite(n) && n > 0) ? ''
          : fijo ? esc(w.nombre) + ' tiene pago fijo por día (' + C.pesos(w.pagoFijoDia) + '): se le paga al cerrar el día, en Pagos.'
          : 'Para ' + esc(w.nombre) + ' (' + w.comision + ' %): <b>' + C.pesos(com) + '</b> · Para la peluquería: <b>' + C.pesos(n - com) + '</b>';
      };
      form.monto.addEventListener('input', reparto);
      // Marcar o desmarcar un extra suma o resta su precio al monto (el monto se puede seguir cambiando a mano).
      $$('input[name="extra"]', form).forEach((ch) => ch.addEventListener('change', () => {
        const n = C.leerMonto(form.monto.value);
        const base = Number.isFinite(n) ? n : 0;
        const delta = Number(ch.dataset.precio) * (ch.checked ? 1 : -1);
        form.monto.value = miles(Math.max(0, base + delta));
        reparto();
      }));
      reparto();
      formulario(form, async (f) => {
        const extra = $$('input[name="extra"]:checked', form).map((ch) => 'colorimetría ' + ch.dataset.nombre).join(', ');
        // El retiro a domicilio se anota como otro ingreso: no da comisión.
        const ret = String(f.retiro || '').trim() ? C.leerMonto(f.retiro) : 0;
        if (!(Number.isFinite(ret) && ret >= 0)) { const e = new Error('Escriba el monto del retiro o déjelo vacío.'); e.campo = 'retiro'; throw e; }
        const r = await D.cobrarCita(c.id, { monto: f.monto, metodo: f.metodo, extra });
        let ext = '';
        if (ret > 0) {
          try {
            await D.registrarIngreso({ monto: ret, metodo: f.metodo, detalle: 'Retiro a domicilio · ' + m.nombre, fecha: r.movimiento.fecha });
            ext = ' Retiro a domicilio: ' + C.pesos(ret) + ' aparte.';
          } catch (e) { ext = ' OJO: el retiro no se pudo anotar (' + (e.message || 'error') + '). Anótelo de nuevo.'; }
        }
        cerrarHoja();
        await refrescar();
        aviso('Cobrado ' + C.pesos(r.movimiento.monto) + ' en ' + C.NOMBRE_METODO[r.movimiento.metodo].toLowerCase() + '. Ya está en la caja ' + (r.movimiento.fecha === C.hoy() ? 'de hoy' : 'del ' + C.ddmm(r.movimiento.fecha)) + '.' + ext);
      });
    });
}

/* ---------- Hoja: agendar o cambiar una cita ---------- */
function hojaAgendar(pre = {}) {
  const edit = pre.cita || null;
  const st = { mascotaId: edit ? edit.mascotaId : (pre.mascotaId || null), nuevo: false, precioTocado: !!edit };
  const fecha0 = edit ? edit.fecha : (pre.fecha || C.hoy());
  const trab0 = edit ? edit.trabajadorId : (pre.trabajadorId || (ui.trab !== 'todas' ? ui.trab : ''));
  const serv0 = edit ? edit.servicioId : '';
  abrirHoja(edit ? 'Cambiar cita' : 'Agendar hora',
    '<form class="form" novalidate>' +
      '<fieldset class="campo"><legend>Mascota</legend><div data-masc></div></fieldset>' +
      '<fieldset class="campo"><legend>Servicio</legend><div class="opciones">' + serviciosActivos().map((s) => '<label class="opcion"><input type="radio" name="servicioId" value="' + s.id + '"' + (s.id === serv0 ? ' checked' : '') + '><span>' + esc(s.nombre) + '<small>' + s.duracion + ' min</small></span></label>').join('') + '</div></fieldset>' +
      '<fieldset class="campo"><legend>Atiende</legend><div class="opciones">' + trabajadorasActivas().map((t) => '<label class="opcion" style="--tc:' + esc(t.color) + '"><input type="radio" name="trabajadorId" value="' + t.id + '"' + (t.id === trab0 ? ' checked' : '') + '><span><i class="punto"></i>' + esc(t.nombre) + '</span></label>').join('') + '</div></fieldset>' +
      '<div class="dos-col">' +
        '<label class="campo"><span>Día</span><input type="date" name="fecha" value="' + fecha0 + '" required></label>' +
        '<label class="campo"><span>Hora</span><select name="hora"></select></label>' +
      '</div>' +
      '<label class="campo"><span>Precio</span><span class="con-peso"><input name="precio" inputmode="numeric" autocomplete="off" value="' + (edit ? miles(edit.precio) : '') + '"></span><small class="ayuda">Sale solo según el servicio y el tamaño. Puede cambiarlo.</small></label>' +
      '<label class="campo"><span>Notas <small>(opcional)</small></span><textarea name="notas" rows="2">' + esc(edit ? edit.notas : '') + '</textarea></label>' +
      '<p class="cruce" data-cruce role="status"></p>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">' + (edit ? 'Guardar cambios' : 'Agendar') + '</button>' +
    '</form>',
    (p) => {
      const form = $('form', p);
      const cajaMasc = $('[data-masc]', p);
      const tamanoActual = () => {
        if (st.nuevo) { const x = form.querySelector('[name="nm_tamano"]:checked'); return x ? x.value : 'mediano'; }
        const m = M.masc.get(st.mascotaId); return m ? m.tamano : 'mediano';
      };
      const ponerPrecio = () => {
        if (st.precioTocado) return;
        const s = M.serv.get(form.servicioId.value);
        form.precio.value = s ? miles(C.precioServicio(s, tamanoActual())) : '';
      };
      const ponerHoras = (elegida) => {
        const horas = C.horasDelDia(S.config, form.fecha.value || C.hoy());
        if (elegida && !horas.includes(elegida)) { horas.push(elegida); horas.sort(); }
        const actual = elegida || form.hora.value;
        form.hora.innerHTML = horas.map((h) => '<option' + (h === actual ? ' selected' : '') + '>' + h + '</option>').join('');
      };
      const revisarCruce = () => {
        const s = M.serv.get(form.servicioId.value);
        const tId = form.trabajadorId.value;
        const out = $('[data-cruce]', p);
        if (!s || !tId) { out.textContent = ''; return []; }
        const nueva = { hora: form.hora.value, duracion: Number((s.duraciones || {})[tamanoActual()]) || s.duracion };
        const cruces = S.citas.filter((c) => c.fecha === form.fecha.value && c.trabajadorId === tId && !inactiva(c) && (!edit || c.id !== edit.id) && C.seCruzan(c, nueva));
        out.innerHTML = cruces.length ? I.alerta + '<span>' + esc(M.trab.get(tId).nombre) + ' ya tiene ' + cruces.map((c) => esc(citaInfo(c).m.nombre) + ' de ' + c.hora + ' a ' + C.horaFin(c)).join(' y ') + '.</span>' : '';
        return cruces;
      };
      function pintarMascota() {
        if (st.nuevo) {
          cajaMasc.innerHTML =
            '<div class="nuevo-cliente">' +
              '<label class="campo"><span>Nombre del tutor</span><input name="nt_nombre" autocomplete="off" autofocus></label>' +
              '<label class="campo"><span>Celular <small>(para WhatsApp)</small></span><input name="nt_tel" inputmode="tel" autocomplete="off" placeholder="+56 9 1234 5678"></label>' +
              '<label class="campo"><span>Nombre de la mascota</span><input name="nm_nombre" autocomplete="off"></label>' +
              '<div class="opciones">' + C.ESPECIES.map((x, i) => '<label class="opcion"><input type="radio" name="nm_especie" value="' + x.id + '"' + (i === 0 ? ' checked' : '') + '><span>' + x.nombre + '</span></label>').join('') + '</div>' +
              '<div class="opciones opciones-3">' + C.TAMANOS.map((x) => '<label class="opcion"><input type="radio" name="nm_tamano" value="' + x.id + '"' + (x.id === 'mediano' ? ' checked' : '') + '><span>' + x.nombre + '</span></label>').join('') + '</div>' +
              '<label class="campo"><span>Raza <small>(opcional)</small></span><input name="nm_raza" autocomplete="off"></label>' +
              '<button type="button" class="btn-link" data-loc="buscarExistente">Buscar un cliente que ya existe</button>' +
            '</div>';
          $$('[name="nm_tamano"]', cajaMasc).forEach((r) => r.addEventListener('change', ponerPrecio));
          const n = cajaMasc.querySelector('[name="nt_nombre"]'); if (n) n.focus();
          ponerPrecio();
          return;
        }
        const m = st.mascotaId && M.masc.get(st.mascotaId);
        if (m) {
          const t = M.tutor.get(m.tutorId) || {};
          cajaMasc.innerHTML =
            '<div class="masc-sel"><span class="det-icono">' + iconoEspecie(m) + '</span><div><b>' + esc(m.nombre) + '</b><small>' + esc([m.raza, C.NOMBRE_TAMANO[m.tamano]].filter(Boolean).join(' · ')) + ' · ' + esc(t.nombre) + '</small></div>' +
            '<button type="button" class="btn-link" data-loc="cambiarMasc">Cambiar</button></div>' +
            cajaAlertas(m) +
            (m.preferencias ? '<p class="pref"><b>Preferencias:</b> ' + esc(m.preferencias) + '</p>' : '') +
            '<details class="hist-plegable"' + (historial(m.id).length ? ' open' : '') + '><summary>Historial de ' + esc(m.nombre) + ' (' + historial(m.id).length + ')</summary>' + historialMini(m.id, 3) + '</details>';
          ponerPrecio();
          return;
        }
        cajaMasc.innerHTML =
          '<input type="search" class="buscar-masc" placeholder="Escriba el nombre de la mascota, del tutor o el teléfono" aria-label="Buscar mascota" autocomplete="off" autofocus>' +
          '<div class="resultados" data-res></div>' +
          '<button type="button" class="btn btn-o btn-ancho" data-loc="nuevo">' + I.mas + 'Cliente nuevo</button>';
        const input = $('.buscar-masc', cajaMasc);
        const res = $('[data-res]', cajaMasc);
        const buscar = () => {
          const q = C.sinTildes(input.value.trim());
          const qd = input.value.replace(/\D+/g, '');
          if (q.length < 2) { res.innerHTML = '<p class="ayuda">Escriba al menos 2 letras.</p>'; return; }
          const hits = S.mascotas.filter((m2) => {
            const t2 = M.tutor.get(m2.tutorId) || {};
            return C.sinTildes(m2.nombre + ' ' + t2.nombre + ' ' + m2.raza).includes(q) || (qd.length >= 4 && String(t2.telefono || '').includes(qd));
          }).slice(0, 6);
          res.innerHTML = hits.length ? hits.map((m2) => {
            const t2 = M.tutor.get(m2.tutorId) || {};
            return '<button type="button" class="resultado" data-loc="elegir" data-id="' + m2.id + '">' + iconoEspecie(m2) + '<span><b>' + esc(m2.nombre) + '</b><small>' + esc(m2.raza) + ' · ' + esc(t2.nombre) + '</small></span>' + chipsAlerta(m2) + '</button>';
          }).join('') : '<p class="ayuda">No se encontró. Puede agregarlo como cliente nuevo.</p>';
        };
        input.addEventListener('input', buscar);
        buscar();
      }
      form.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-loc]');
        if (!b) return;
        const q = b.dataset.loc;
        if (q === 'elegir') { st.mascotaId = b.dataset.id; st.nuevo = false; }
        if (q === 'cambiarMasc') { st.mascotaId = null; st.nuevo = false; }
        if (q === 'nuevo') { st.mascotaId = null; st.nuevo = true; }
        if (q === 'buscarExistente') { st.nuevo = false; }
        pintarMascota();
      });
      form.addEventListener('change', (ev) => {
        if (ev.target.name === 'servicioId') ponerPrecio();
        if (ev.target.name === 'fecha') ponerHoras();
        revisarCruce();
      });
      form.precio.addEventListener('input', () => { st.precioTocado = true; });
      ponerHoras(edit ? edit.hora : (pre.hora || null));
      pintarMascota();
      revisarCruce();

      formulario(form, async (f) => {
        if (!st.nuevo && !st.mascotaId) throw Object.assign(new Error('Elija la mascota o agregue un cliente nuevo.'), {});
        if (!f.servicioId) throw new Error('Elija el servicio.');
        if (!f.trabajadorId) throw new Error('Elija quién la atiende.');
        if (st.nuevo) {
          if (!String(f.nt_nombre || '').trim()) throw Object.assign(new Error('Escriba el nombre del tutor.'), { campo: 'nt_nombre' });
          if (f.nt_tel && !C.telefonoNormal(f.nt_tel)) throw Object.assign(new Error('Escriba un celular de Chile, por ejemplo +56 9 1234 5678.'), { campo: 'nt_tel' });
          if (!String(f.nm_nombre || '').trim()) throw Object.assign(new Error('Escriba el nombre de la mascota.'), { campo: 'nm_nombre' });
        }
        const cruces = revisarCruce();
        if (cruces.length && !(await confirmar(M.trab.get(f.trabajadorId).nombre + ' ya tiene otra mascota a esa hora. ¿Agendar igual?', 'Sí, agendar igual'))) return;
        let mascotaId = st.mascotaId;
        if (st.nuevo) {
          const tutor = await D.guardarTutor({ nombre: f.nt_nombre, telefono: f.nt_tel });
          const masc = await D.guardarMascota({ tutorId: tutor.id, nombre: f.nm_nombre, especie: f.nm_especie, tamano: f.nm_tamano, raza: f.nm_raza, comportamiento: 'tranquilo' });
          mascotaId = masc.id;
          // Si después falla la cita (sin internet, por ejemplo), al reintentar no se vuelven a crear.
          st.nuevo = false; st.mascotaId = masc.id;
        }
        const cita = await D.guardarCita({ id: edit ? edit.id : undefined, fecha: f.fecha, hora: f.hora, mascotaId, servicioId: f.servicioId, trabajadorId: f.trabajadorId, precio: f.precio, notas: f.notas });
        cerrarHoja();
        ui.fecha = cita.fecha;
        if (ui.vista !== 'agenda' && !edit) location.hash = '#agenda';
        await refrescar();
        const m = M.masc.get(cita.mascotaId);
        aviso((edit ? 'Cita cambiada: ' : 'Cita agendada: ') + m.nombre + ', ' + C.nombreDiaCorto(cita.fecha).toLowerCase() + ' ' + C.ddmm(cita.fecha) + ' a las ' + cita.hora + ' con ' + M.trab.get(cita.trabajadorId).nombre + '.');
      });
    });
}

/* ============================================================
   FICHAS
   ============================================================ */
function coincideTutor(t, q) {
  if (!q) return true;
  const qs = C.sinTildes(q), qd = q.replace(/\D+/g, '');
  if (qd.length >= 4 && String(t.telefono || '').includes(qd)) return true;
  const txt = M.textoTutor && M.textoTutor.get(t.id);
  return txt !== undefined ? txt.includes(qs) : C.sinTildes(t.nombre).includes(qs);
}
const FICHAS_POR_VEZ = 60;   // se dibujan de a 60 tarjetas: con todas juntas (1.800) la pantalla tardaba segundos en un teléfono
function listaFichas() {
  const q = ui.buscar.trim();
  const lista = q ? S.tutores.filter((t) => coincideTutor(t, q)) : S.tutores;
  if (!lista.length) return sinDatos('No hay fichas que coincidan con «' + ui.buscar + '».');
  const lim = ui.limFichas || FICHAS_POR_VEZ;
  const resto = lista.length - lim;
  return lista.slice(0, lim).map((t) => '<article class="tarjeta tutor-card">' +
    '<a class="tutor-nombre" href="#tutor/' + t.id + '"><b>' + esc(t.nombre) + '</b><small>' + esc(C.telefonoBonito(t.telefono) || 'Sin teléfono') + '</small></a>' +
    '<div class="masc-chips">' + mascotasDe(t.id).map((m) => '<a class="masc-chip" href="#mascota/' + m.id + '">' + iconoEspecie(m) + '<span><b>' + esc(m.nombre) + '</b><small>' + esc(m.raza || C.NOMBRE_TAMANO[m.tamano]) + '</small></span>' + chipsAlerta(m) + '</a>').join('') + '</div>' +
    '<div class="tutor-acc">' + botonWa(t, '', 'WhatsApp', 'btn btn-wa btn-chico') + '<a class="btn btn-o btn-chico" href="#tutor/' + t.id + '">Ver ficha</a></div>' +
  '</article>').join('') +
  (resto > 0 ? '<div class="mas-fichas"><p class="nota">Mostrando ' + lim + ' de ' + lista.length.toLocaleString('es-CL') + '. Escriba en el buscador para encontrar una ficha más rápido.</p><button type="button" class="btn btn-o" data-acc="masFichas">Ver ' + Math.min(resto, 100) + ' más</button></div>' : '');
}
function vistaFichas() {
  return '<div class="vista-cab"><div><h1>Fichas</h1><p class="sub">' + S.tutores.length + ' tutores · ' + S.mascotas.length + ' mascotas</p></div>' +
    '<div class="cab-acc"><button type="button" class="btn btn-p" data-acc="nuevoTutor">' + I.mas + 'Nuevo cliente</button></div></div>' +
    '<div class="buscador"><input type="search" data-buscar="fichas" value="' + esc(ui.buscar) + '" placeholder="Buscar mascota, tutor, raza o teléfono" aria-label="Buscar en las fichas" autocomplete="off"></div>' +
    '<div class="lista-fichas" id="lista-fichas">' + listaFichas() + '</div>';
}
function filaCita(c, conMascota) {
  const { m, s, w } = citaInfo(c);
  return '<li class="fila-cita est-' + c.estado + '"><button type="button" data-acc="verCita" data-id="' + c.id + '">' +
    '<span class="fc-fecha"><b>' + C.ddmm(c.fecha) + '</b><small>' + C.nombreDiaCorto(c.fecha) + ' ' + c.hora + '</small></span>' +
    '<span class="fc-det">' + (conMascota ? '<b>' + esc(m.nombre) + '</b> · ' : '') + esc(s.nombre) + '<small>con ' + esc(w.nombre) + (c.notas ? ' · ' + esc(c.notas) : '') + '</small>' + (c.observaciones ? '<small>Cómo le fue: ' + esc(c.observaciones) + '</small>' : '') + '</span>' +
    '<span class="fc-der"><b>' + C.pesos(c.cobro ? c.cobro.monto : c.precio) + '</b><span class="estado est-' + c.estado + '">' + (c.cobro ? esc(C.NOMBRE_METODO[c.cobro.metodo]) : C.NOMBRE_ESTADO[c.estado]) + '</span></span>' +
  '</button></li>';
}
function vistaTutor() {
  const t = M.tutor.get(ui.id);
  if (!t) return sinDatos('Esta ficha ya no existe.') + '<a class="btn btn-o" href="#fichas">Volver a las fichas</a>';
  const masc = mascotasDe(t.id);
  const ids = new Set(masc.map((m) => m.id));
  const citas = S.citas.filter((c) => ids.has(c.mascotaId)).sort((a, b) => ordenCita(b, a)).slice(0, 8);
  return '<a class="volver" href="#fichas">' + I.izq + 'Fichas</a>' +
    '<div class="vista-cab"><div><h1>' + esc(t.nombre) + '</h1><p class="sub">Tutor · ' + masc.length + (masc.length === 1 ? ' mascota' : ' mascotas') + '</p></div>' +
    '<div class="cab-acc"><button type="button" class="btn btn-o" data-acc="editarTutor" data-id="' + t.id + '">Editar datos</button></div></div>' +
    '<section class="tarjeta contacto">' +
      '<div class="contacto-tel"><span>Celular</span><b>' + esc(C.telefonoBonito(t.telefono) || 'Sin teléfono') + '</b></div>' +
      '<div class="fila-botones">' + botonWa(t, 'Hola ' + primerNombre(t.nombre) + ', le escribimos de ' + S.config.nombre + '.', 'Escribir por WhatsApp') + botonTel(t) + '</div>' +
      '<dl class="datos">' +
        '<div><dt>Correo</dt><dd>' + (t.correo ? esc(t.correo) : '<span class="nada">Sin correo</span>') + '</dd></div>' +
        '<div><dt>Otro contacto</dt><dd>' + (t.otroContacto ? esc(t.otroContacto) : '<span class="nada">Sin otro contacto</span>') + '</dd></div>' +
        (t.notas ? '<div class="ancho"><dt>Notas</dt><dd>' + esc(t.notas) + '</dd></div>' : '') +
      '</dl>' +
    '</section>' +
    '<div class="seccion-cab"><h2>Mascotas</h2><button type="button" class="btn btn-o btn-chico" data-acc="nuevaMascota" data-tutor="' + t.id + '">' + I.mas + 'Agregar mascota</button></div>' +
    '<div class="grilla-masc">' + masc.map((m) => {
      const h = historial(m.id);
      return '<a class="tarjeta masc-card" href="#mascota/' + m.id + '"><span class="det-icono">' + iconoEspecie(m) + '</span><span class="mc-txt"><b>' + esc(m.nombre) + '</b><small>' + esc([m.raza, C.NOMBRE_TAMANO[m.tamano], m.peso ? String(m.peso).replace('.', ',') + ' kg' : ''].filter(Boolean).join(' · ')) + '</small><small>' + (h.length ? 'Última atención: ' + C.ddmm(h[0].fecha) + ' · ' + h.length + ' en total' : 'Sin atenciones todavía') + '</small><span class="cita-alertas">' + chipsAlerta(m) + '</span></span></a>';
    }).join('') + '</div>' +
    '<h2 class="h-sec2">Últimas citas</h2>' + (citas.length ? '<ul class="lista-filas">' + citas.map((c) => filaCita(c, true)).join('') + '</ul>' : sinDatos('Sin citas todavía.'));
}
function vistaMascota() {
  const m = M.masc.get(ui.id);
  if (!m) return sinDatos('Esta ficha ya no existe.') + '<a class="btn btn-o" href="#fichas">Volver a las fichas</a>';
  const t = M.tutor.get(m.tutorId) || {};
  const h = historial(m.id);
  const hoy = C.hoy();
  const proximas = S.citas.filter((c) => c.mascotaId === m.id && c.fecha >= hoy && (c.estado === 'agendada' || c.estado === 'atencion')).sort(ordenCita);
  const total = h.reduce((s, c) => s + (c.cobro ? c.cobro.monto : 0), 0);
  const frec = {};
  h.forEach((c) => { frec[c.servicioId] = (frec[c.servicioId] || 0) + 1; });
  const top = Object.entries(frec).sort((a, b) => b[1] - a[1])[0];
  const fila = (dt, dd, vacio) => '<div><dt>' + dt + '</dt><dd>' + (dd ? esc(dd) : '<span class="nada">' + vacio + '</span>') + '</dd></div>';
  const trab = esTrab();
  return (trab ? '<a class="volver" href="#agenda">' + I.izq + 'Agenda</a>' : '<a class="volver" href="#tutor/' + t.id + '">' + I.izq + esc(t.nombre || 'Tutor') + '</a>') +
    '<div class="vista-cab"><div class="titulo-masc"><span class="det-icono grande">' + iconoEspecie(m) + '</span><div><h1>' + esc(m.nombre) + '</h1><p class="sub">' + esc([m.especie === 'gato' ? 'Gato' : 'Perro', m.raza, C.NOMBRE_TAMANO[m.tamano], m.peso ? String(m.peso).replace('.', ',') + ' kg' : ''].filter(Boolean).join(' · ')) + '</p></div></div>' +
    (trab ? (atiendeHoy(m.id) ? '<div class="cab-acc"><button type="button" class="btn btn-p" data-acc="fichaTec" data-id="' + m.id + '">Anotar en la ficha</button></div>' : '')
      : '<div class="cab-acc"><button type="button" class="btn btn-p" data-acc="agendar" data-masc="' + m.id + '">' + I.mas + 'Agendar</button><button type="button" class="btn btn-o" data-acc="editarMascota" data-id="' + m.id + '">Editar ficha</button></div>') + '</div>' +
    '<div class="masc-grid">' +
      '<section class="tarjeta">' +
        '<h2 class="h-tarjeta">Ficha técnica</h2>' +
        '<p class="comp comp-' + m.comportamiento + '">Comportamiento: <b>' + esc(C.NOMBRE_COMPORTAMIENTO[m.comportamiento] || 'Tranquilo') + '</b></p>' +
        '<dl class="ficha">' +
          fila('Alergias', m.alergias, 'Sin alergias anotadas') +
          fila('Condiciones médicas', m.medicas, 'Sin condiciones anotadas') +
          fila('Preferencias de corte o baño', m.preferencias, 'Sin preferencias anotadas') +
          (m.notas ? fila('Observaciones', m.notas, '') : '') +
        '</dl>' +
      '</section>' +
      '<div class="col-der">' +
        (trab ? '' : '<section class="tarjeta">' +
          '<h2 class="h-tarjeta">Tutor</h2>' +
          '<p class="tutor-linea"><a href="#tutor/' + t.id + '"><b>' + esc(t.nombre) + '</b></a><span>' + esc(C.telefonoBonito(t.telefono)) + '</span>' + (t.otroContacto ? '<small>' + esc(t.otroContacto) + '</small>' : '') + '</p>' +
          '<div class="fila-botones">' + botonWa(t, 'Hola ' + primerNombre(t.nombre) + ', le escribimos de ' + S.config.nombre + ' por ' + m.nombre + '.') + botonTel(t) + '</div>' +
        '</section>') +
        '<section class="tarjeta resumen-masc">' +
          '<div><span>Atenciones</span><b>' + h.length + '</b></div>' +
          '<div><span>Última visita</span><b>' + (h[0] ? C.ddmm(h[0].fecha) : '—') + '</b></div>' +
          (trab ? '' : '<div><span>Total pagado</span><b>' + C.pesos(total) + '</b></div>') +
          '<div><span>Servicio más pedido</span><b>' + (top ? esc(M.serv.get(top[0]) ? M.serv.get(top[0]).nombre : '—') : '—') + '</b></div>' +
        '</section>' +
      '</div>' +
    '</div>' +
    '<h2 class="h-sec2">Próximas citas</h2>' + (proximas.length ? '<ul class="lista-filas">' + proximas.map((c) => filaCita(c, false)).join('') + '</ul>' : sinDatos('No tiene horas agendadas.')) +
    '<h2 class="h-sec2">Historial de atenciones</h2>' + (h.length ? '<ul class="lista-filas">' + h.map((c) => filaCita(c, false)).join('') + '</ul>' : sinDatos('Todavía no tiene atenciones anotadas.'));
}
function hojaTutor(t, despues) {
  abrirHoja(t ? 'Editar datos del tutor' : 'Nuevo cliente',
    '<form class="form" novalidate>' +
      '<label class="campo"><span>Nombre completo</span><input name="nombre" value="' + esc(t ? t.nombre : '') + '" autocomplete="off" autofocus></label>' +
      '<label class="campo"><span>Celular <small>(para el botón de WhatsApp)</small></span><input name="telefono" inputmode="tel" value="' + esc(t && t.telefono ? C.telefonoBonito(t.telefono) : '') + '" placeholder="+56 9 1234 5678" autocomplete="off"></label>' +
      '<label class="campo"><span>Correo <small>(opcional)</small></span><input name="correo" type="email" value="' + esc(t ? t.correo : '') + '" autocomplete="off"></label>' +
      '<label class="campo"><span>Otro contacto <small>(opcional)</small></span><input name="otroContacto" value="' + esc(t ? t.otroContacto : '') + '" placeholder="Ej.: su hermana Ana, +56 9 …" autocomplete="off"></label>' +
      '<label class="campo"><span>Notas <small>(opcional)</small></span><textarea name="notas" rows="2">' + esc(t ? t.notas : '') + '</textarea></label>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">' + (t ? 'Guardar' : 'Guardar y agregar mascota') + '</button>' +
    '</form>',
    (p) => formulario($('form', p), async (f) => {
      const x = await D.guardarTutor(Object.assign({ id: t ? t.id : undefined }, f));
      await refrescar();
      if (t) { cerrarHoja(); aviso('Datos guardados.'); return; }
      location.hash = '#tutor/' + x.id;
      hojaMascota(null, x.id);
      if (despues) despues(x);
    }));
}
function hojaMascota(m, tutorId) {
  const v = m || { especie: 'perro', tamano: 'mediano', comportamiento: 'tranquilo' };
  const radios = (nombre, lista, actual, clase = '') => '<div class="opciones ' + clase + '">' + lista.map((x) => '<label class="opcion' + (nombre === 'comportamiento' ? ' cmp-' + x.id : '') + '"><input type="radio" name="' + nombre + '" value="' + x.id + '"' + (x.id === actual ? ' checked' : '') + '><span>' + esc(x.nombre) + '</span></label>').join('') + '</div>';
  abrirHoja(m ? 'Ficha de ' + m.nombre : 'Nueva mascota',
    '<form class="form" novalidate>' +
      '<label class="campo"><span>Nombre</span><input name="nombre" value="' + esc(v.nombre || '') + '" autocomplete="off" autofocus></label>' +
      '<fieldset class="campo"><legend>Especie</legend>' + radios('especie', C.ESPECIES, v.especie) + '</fieldset>' +
      '<div class="dos-col"><label class="campo"><span>Raza</span><input name="raza" value="' + esc(v.raza || '') + '" autocomplete="off"></label>' +
      '<label class="campo"><span>Peso (kg)</span><input name="peso" inputmode="decimal" value="' + esc(v.peso === '' || v.peso == null ? '' : String(v.peso).replace('.', ',')) + '" autocomplete="off"></label></div>' +
      '<fieldset class="campo"><legend>Tamaño</legend>' + radios('tamano', C.TAMANOS, v.tamano, 'opciones-3') + '</fieldset>' +
      '<fieldset class="campo"><legend>Comportamiento</legend>' + radios('comportamiento', C.COMPORTAMIENTOS, v.comportamiento, 'opciones-3') + '</fieldset>' +
      '<label class="campo"><span>Alergias</span><textarea name="alergias" rows="2" placeholder="Ej.: champú con perfume">' + esc(v.alergias || '') + '</textarea></label>' +
      '<label class="campo"><span>Condiciones médicas</span><textarea name="medicas" rows="2">' + esc(v.medicas || '') + '</textarea></label>' +
      '<label class="campo"><span>Preferencias de corte o baño</span><textarea name="preferencias" rows="2">' + esc(v.preferencias || '') + '</textarea></label>' +
      '<label class="campo"><span>Observaciones</span><textarea name="notas" rows="2">' + esc(v.notas || '') + '</textarea></label>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Guardar ficha</button>' +
    '</form>',
    (p) => formulario($('form', p), async (f) => {
      const x = await D.guardarMascota(Object.assign({ id: m ? m.id : undefined, tutorId: m ? m.tutorId : tutorId }, f));
      cerrarHoja();
      if (!m) location.hash = '#mascota/' + x.id;
      await refrescar();
      aviso(m ? 'Ficha guardada.' : 'Mascota agregada: ' + x.nombre + '.');
    }));
}

/* ---------- Hoja: cómo le fue en la atención (la anota quien atiende) ---------- */
function hojaAtencion(c) {
  const { m } = citaInfo(c);
  abrirHoja('Cómo le fue a ' + m.nombre,
    '<form class="form" novalidate>' +
      '<p class="nota">' + esc(C.nombreDia(c.fecha)) + ' ' + C.ddmm(c.fecha) + ' a las ' + c.hora + '. Queda en el historial de ' + esc(m.nombre) + ' y lo ve la administración.</p>' +
      '<label class="campo"><span>Cómo se portó y observaciones</span><textarea name="texto" rows="4" maxlength="1000" placeholder="Ej.: se portó bien en el baño; nervioso con el secador; tenía nudos en las patas" autofocus>' + esc(c.observaciones || '') + '</textarea></label>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Guardar</button>' +
    '</form>',
    (p) => formulario($('form', p), async (f) => {
      await D.anotarAtencion(c.id, f.texto);
      await refrescar();
      hojaCita(c.id);
      aviso('Anotado en la atención de ' + m.nombre + '.');
    }));
}

/* ---------- Hoja: ficha técnica (la usa el trabajador con las mascotas que atiende hoy) ---------- */
function hojaFichaTecnica(m) {
  const radios = (nombre, lista, actual, clase = '') => '<div class="opciones ' + clase + '">' + lista.map((x) => '<label class="opcion' + (nombre === 'comportamiento' ? ' cmp-' + x.id : '') + '"><input type="radio" name="' + nombre + '" value="' + x.id + '"' + (x.id === actual ? ' checked' : '') + '><span>' + esc(x.nombre) + '</span></label>').join('') + '</div>';
  abrirHoja('Ficha de ' + m.nombre,
    '<form class="form" novalidate>' +
      '<div class="dos-col"><label class="campo"><span>Raza</span><input name="raza" value="' + esc(m.raza || '') + '" autocomplete="off"></label>' +
      '<label class="campo"><span>Peso (kg)</span><input name="peso" inputmode="decimal" value="' + esc(m.peso === '' || m.peso == null ? '' : String(m.peso).replace('.', ',')) + '" autocomplete="off"></label></div>' +
      '<fieldset class="campo"><legend>Tamaño</legend>' + radios('tamano', C.TAMANOS, m.tamano, 'opciones-3') + '</fieldset>' +
      '<fieldset class="campo"><legend>Comportamiento</legend>' + radios('comportamiento', C.COMPORTAMIENTOS, m.comportamiento, 'opciones-3') + '</fieldset>' +
      '<label class="campo"><span>Alergias</span><textarea name="alergias" rows="2" placeholder="Ej.: champú con perfume">' + esc(m.alergias || '') + '</textarea></label>' +
      '<label class="campo"><span>Condiciones médicas</span><textarea name="medicas" rows="2">' + esc(m.medicas || '') + '</textarea></label>' +
      '<label class="campo"><span>Preferencias de corte o baño</span><textarea name="preferencias" rows="2">' + esc(m.preferencias || '') + '</textarea></label>' +
      '<label class="campo"><span>Observaciones</span><textarea name="notas" rows="2">' + esc(m.notas || '') + '</textarea></label>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Guardar ficha</button>' +
    '</form>',
    (p) => formulario($('form', p), async (f) => {
      await D.guardarFichaTecnica(Object.assign({ id: m.id }, f));
      cerrarHoja();
      await refrescar();
      aviso('Ficha de ' + m.nombre + ' guardada.');
    }));
}

/* ============================================================
   CAJA
   ============================================================ */
function navFecha(clave) {
  const f = ui[clave];
  return '<div class="nav-fecha">' +
    '<button type="button" class="boton-icono" data-acc="fecha" data-clave="' + clave + '" data-n="-1" aria-label="Día anterior">' + I.izq + '</button>' +
    '<input type="date" class="fecha-input" data-fecha-input="' + clave + '" value="' + f + '" max="' + C.hoy() + '" aria-label="Elegir día">' +
    '<button type="button" class="boton-icono" data-acc="fecha" data-clave="' + clave + '" data-n="1" aria-label="Día siguiente"' + (f >= C.hoy() ? ' disabled' : '') + '>' + I.der + '</button>' +
    (f !== C.hoy() ? '<button type="button" class="btn btn-o btn-chico" data-acc="fechaHoy" data-clave="' + clave + '">Hoy</button>' : '') +
  '</div>';
}
const ivaPct = () => { const n = Number(S.config.ivaPct); return Number.isFinite(n) && n >= 0 ? n : 19; };
function tarjetaIva(b) {
  const conBoleta = b.servicios + b.ventas;
  const iva = C.ivaIncluido(conBoleta, ivaPct());
  return '<section class="tarjeta"><h2 class="h-tarjeta">IVA del día</h2><dl class="lineas">' +
    '<div><dt>Servicios y ventas cobrados</dt><dd>' + C.pesos(conBoleta) + '</dd></div>' +
    '<div><dt>IVA incluido (' + ivaPct() + ' %)</dt><dd class="neg">' + C.pesos(iva) + '</dd></div>' +
    '<div class="total"><dt>Sin IVA</dt><dd>' + C.pesos(conBoleta - iva) + '</dd></div>' +
    '</dl><p class="nota">Cálculo interno: el IVA que va dentro de lo cobrado en servicios y artículos (precio con IVA incluido). El sistema no envía nada al SII.</p></section>';
}
const NOMBRE_ORIGEN = { servicio: 'Servicio', venta: 'Venta', otro: 'Otro ingreso', gasto: 'Gasto', comision: 'Pago a trabajadora' };
function vistaCaja() {
  const f = ui.fechaCaja;
  const esHoy = f === C.hoy();
  const b = C.balanceDia(S.movimientos, f);
  const porCobrar = S.citas.filter((c) => c.estado === 'finalizada' && !c.cobro && c.fecha <= C.hoy()).sort(ordenCita);
  const nIng = b.movimientos.filter((m) => m.tipo === 'ingreso').length;
  const nEgr = b.movimientos.length - nIng;
  return '<div class="vista-cab"><div><h1>Caja</h1><p class="sub">' + esc(etiquetaDia(f)) + '</p></div><div class="cab-acc">' + navFecha('fechaCaja') + '</div></div>' +
    '<div class="kpis">' +
      '<div class="kpi kpi-entra"><span>Entró</span><b>' + C.pesos(b.entro) + '</b><small>' + nIng + (nIng === 1 ? ' cobro o venta' : ' cobros y ventas') + '</small></div>' +
      '<div class="kpi kpi-sale"><span>Salió</span><b>' + C.pesos(b.salio) + '</b><small>' + nEgr + (nEgr === 1 ? ' gasto o pago' : ' gastos y pagos') + '</small></div>' +
      '<div class="kpi kpi-neto"><span>Saldo neto</span><b>' + C.pesos(b.neto) + '</b><small>entró menos salió</small></div>' +
    '</div>' +
    (esHoy ? '<div class="fila-botones acciones-caja"><button type="button" class="btn btn-o" data-acc="gasto">' + I.mas + 'Registrar gasto</button><button type="button" class="btn btn-o" data-acc="vender">' + I.mas + 'Vender artículo</button></div>'
      : '<p class="nota">Está viendo un día pasado. Las ventas y gastos nuevos se anotan en la caja de hoy; el cobro de una cita queda en la caja del día de su cita.</p>') +
    (esHoy && porCobrar.length ? '<section class="tarjeta por-cobrar"><h2 class="h-tarjeta">Por cobrar (' + porCobrar.length + ')</h2><ul class="lista-cobrar">' + porCobrar.map((c) => {
      const { m, s, w } = citaInfo(c);
      return '<li><span><span><b>' + esc(m.nombre) + '</b> · ' + esc(s.nombre) + '</span><small>' + C.ddmm(c.fecha) + ' ' + c.hora + ' · ' + esc(w.nombre) + '</small></span><button type="button" class="btn btn-p btn-chico" data-acc="cobrar" data-id="' + c.id + '">Cobrar ' + C.pesos(c.precio) + '</button></li>';
    }).join('') + '</ul></section>' : '') +
    '<div class="caja-grid">' +
      '<section class="tarjeta"><h2 class="h-tarjeta">Por método de pago</h2>' +
        '<table class="tabla"><thead><tr><th scope="col">Método</th><th scope="col">Entró</th><th scope="col">Salió</th><th scope="col">Neto</th></tr></thead><tbody>' +
        C.METODOS.map((x) => { const pm = b.porMetodo[x.id]; return '<tr><th scope="row">' + esc(x.nombre) + '</th><td>' + C.pesos(pm.entro) + '</td><td>' + C.pesos(pm.salio) + '</td><td><b>' + C.pesos(pm.neto) + '</b></td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th scope="row">Total</th><td>' + C.pesos(b.entro) + '</td><td>' + C.pesos(b.salio) + '</td><td><b>' + C.pesos(b.neto) + '</b></td></tr></tfoot></table>' +
        '<p class="nota">Efectivo que debería haber en la caja por los movimientos del día: <b>' + C.pesos(b.porMetodo.efectivo.neto) + '</b> (más el sencillo con que se abrió).</p>' +
      '</section>' +
      '<section class="tarjeta"><h2 class="h-tarjeta">De dónde viene</h2><dl class="lineas">' +
        '<div><dt>Servicios</dt><dd class="pos">' + C.pesos(b.servicios) + '</dd></div>' +
        '<div><dt>Ventas de artículos</dt><dd class="pos">' + C.pesos(b.ventas) + '</dd></div>' +
        (b.otrosIngresos ? '<div><dt>Otros ingresos</dt><dd class="pos">' + C.pesos(b.otrosIngresos) + '</dd></div>' : '') +
        '<div><dt>Gastos</dt><dd class="neg">' + C.pesos(-b.gastos) + '</dd></div>' +
        '<div><dt>Pagos a trabajadoras</dt><dd class="neg">' + C.pesos(-b.pagosTrabajadores) + '</dd></div>' +
        '<div class="total"><dt>Saldo neto</dt><dd>' + C.pesos(b.neto) + '</dd></div>' +
      '</dl><a class="enl" href="#comisiones" data-acc="verComisiones" data-fecha="' + f + '">Ver cuánto pagarle a cada una ' + I.der + '</a></section>' +
    '</div>' +
    tarjetaIva(b) +
    '<section class="tarjeta"><h2 class="h-tarjeta">Movimientos del día</h2>' +
      (b.movimientos.length ? '<ul class="movs">' + [...b.movimientos].reverse().map((mv) => '<li class="mov mov-' + mv.tipo + '">' +
        '<span class="mov-hora">' + esc(mv.hora) + '</span>' +
        '<span class="mov-det">' + esc(mv.detalle) + '<small>' + esc(NOMBRE_ORIGEN[mv.origen] || '') + ' · ' + esc(C.NOMBRE_METODO[mv.metodo] || mv.metodo) + '</small></span>' +
        '<b class="mov-monto">' + (mv.tipo === 'ingreso' ? '+' : '−') + C.pesos(mv.monto) + '</b>' +
        '<button type="button" class="boton-icono chico" data-acc="anularMov" data-id="' + mv.id + '" aria-label="Anular este movimiento" title="Anular">' + I.x + '</button>' +
      '</li>').join('') + '</ul>' : sinDatos('No hay movimientos este día.')) +
    '</section>';
}
function hojaGasto() {
  const rapidos = ['Insumos', 'Toallas y bolsas', 'Movilización', 'Aseo', 'Colación'];
  abrirHoja('Registrar gasto',
    '<form class="form" novalidate>' +
      '<label class="campo"><span>Monto</span><span class="con-peso"><input name="monto" inputmode="numeric" autocomplete="off" autofocus></span></label>' +
      '<label class="campo"><span>¿En qué se gastó?</span><input name="detalle" autocomplete="off" placeholder="Ej.: champú 5 L"></label>' +
      '<div class="rapidos" aria-label="Sugerencias">' + rapidos.map((r) => '<button type="button" class="chip-rapido" data-r="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>' +
      '<fieldset class="campo"><legend>Pagado con</legend>' + opcionesMetodo() + '</fieldset>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Restar de la caja</button>' +
    '</form>',
    (p) => {
      const form = $('form', p);
      form.addEventListener('click', (ev) => { const b = ev.target.closest('[data-r]'); if (b) { form.detalle.value = b.dataset.r; form.monto.focus(); } });
      formulario(form, async (f) => {
        const mv = await D.registrarGasto(f);
        cerrarHoja();
        ui.fechaCaja = mv.fecha;
        await refrescar();
        aviso('Gasto anotado: ' + C.pesos(mv.monto) + ' (' + mv.detalle + ').');
      });
    });
}
function hojaVender(articuloId) {
  const arts = [...S.articulos].sort((a, b) => a.nombre.localeCompare(b.nombre));
  const a0 = articuloId || (arts.find((a) => a.stock > 0) || {}).id;
  abrirHoja('Vender artículo',
    '<form class="form" novalidate>' +
      (arts.some((a) => a.codigo) ? '<label class="campo"><span>Código <small>(escriba o escanee)</small></span><input name="buscarCodigo" autocomplete="off" enterkeyhint="next"><small class="nota" data-cod></small></label>' : '') +
      '<label class="campo"><span>Artículo</span><select name="articuloId">' + arts.map((a) => '<option value="' + a.id + '"' + (a.id === a0 ? ' selected' : '') + (a.stock <= 0 ? ' disabled' : '') + '>' + esc(a.nombre) + ' · ' + C.pesos(a.precio) + ' · quedan ' + a.stock + '</option>').join('') + '</select></label>' +
      '<div class="campo"><span id="lbl-cant">Cantidad</span><div class="contador" role="group" aria-labelledby="lbl-cant"><button type="button" class="boton-icono" data-paso="-1" aria-label="Menos">−</button><input name="cantidad" inputmode="numeric" value="1" aria-labelledby="lbl-cant"><button type="button" class="boton-icono" data-paso="1" aria-label="Más">+</button></div></div>' +
      '<fieldset class="campo"><legend>Método de pago</legend>' + opcionesMetodo() + '</fieldset>' +
      '<p class="total-venta" data-total></p>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Vender y sumar a la caja</button>' +
    '</form>',
    (p) => {
      const form = $('form', p);
      const total = () => {
        const a = M.art.get(form.articuloId.value);
        const n = parseInt(form.cantidad.value, 10) || 0;
        $('[data-total]', p).innerHTML = a ? 'Total: <b>' + C.pesos(a.precio * n) + '</b> · quedarán ' + Math.max(0, a.stock - n) + ' en stock' : '';
      };
      form.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-paso]');
        if (!b) return;
        form.cantidad.value = Math.max(1, (parseInt(form.cantidad.value, 10) || 1) + Number(b.dataset.paso));
        total();
      });
      form.addEventListener('input', total);
      form.addEventListener('change', total);
      if (form.buscarCodigo) {
        const elegir = () => {
          const cod = form.buscarCodigo.value.replace(/\s+/g, '');
          const a = cod && arts.find((x) => x.codigo === cod);
          $('[data-cod]', p).textContent = !cod ? '' : a ? (a.stock > 0 ? 'Encontrado: ' + a.nombre : a.nombre + ' no tiene stock.') : 'Ningún artículo tiene ese código.';
          if (a && a.stock > 0) { form.articuloId.value = a.id; total(); }
        };
        form.buscarCodigo.addEventListener('input', elegir);
        // El lector de códigos termina con Enter: aquí no debe vender, solo elegir el artículo.
        form.buscarCodigo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); elegir(); form.cantidad.focus(); } });
      }
      total();
      formulario(form, async (f) => {
        const r = await D.venderArticulo(f);
        cerrarHoja();
        ui.fechaCaja = r.movimiento.fecha;
        await refrescar();
        aviso('Venta anotada: ' + r.movimiento.detalle + ' por ' + C.pesos(r.movimiento.monto) + '. Quedan ' + r.articulo.stock + '.');
      });
    });
}

/* ============================================================
   PAGO A TRABAJADORAS (comisiones)
   ============================================================ */
function vistaComisiones() {
  const f = ui.fechaCom;
  const r = C.comisionesDia(S.movimientos, S.trabajadores.filter((t) => !t.soloNombre), f);
  const T = r.totales;
  const trab = esTrab();
  if (trab) {
    return '<div class="vista-cab"><div><h1>Mi pago del día</h1><p class="sub">' + esc(etiquetaDia(f)) + '</p></div><div class="cab-acc">' + navFecha('fechaCom') + '</div></div>' +
      '<div class="grilla-trab">' + r.filas.map((x) => tarjetaPago(x, true)).join('') + '</div>' +
      '<p class="nota">Aquí ve las atenciones que se cobraron a su nombre este día y lo que ya se le pagó. Si algo no cuadra, avise en el mesón.</p>';
  }
  return '<div class="vista-cab"><div><h1>Pago a trabajadoras</h1><p class="sub">' + esc(etiquetaDia(f)) + '</p></div><div class="cab-acc">' + navFecha('fechaCom') + '</div></div>' +
    '<div class="kpis">' +
      '<div class="kpi"><span>Servicios cobrados</span><b>' + C.pesos(T.generado) + '</b><small>' + T.atenciones + (T.atenciones === 1 ? ' atención' : ' atenciones') + '</small></div>' +
      '<div class="kpi kpi-trab"><span>Para las trabajadoras</span><b>' + C.pesos(T.comision) + '</b><small>' + (T.pendiente ? 'falta pagar ' + C.pesos(T.pendiente) : (T.comision ? 'todo pagado' : 'sin comisiones')) + '</small></div>' +
      '<div class="kpi kpi-neto"><span>Para la peluquería</span><b>' + C.pesos(T.local) + '</b><small>' + (T.generado ? 'sin el IVA: ' + C.pesos(T.local - C.ivaIncluido(T.generado, ivaPct())) : 'lo que queda') + '</small></div>' +
    '</div>' +
    '<p class="cuadra">' + C.pesos(T.comision) + ' para las trabajadoras ' + (T.local < 0 ? '− ' + C.pesos(-T.local) + ' que pone la peluquería' : '+ ' + C.pesos(T.local) + ' para la peluquería') + ' = ' + C.pesos(T.generado) + ' cobrados en servicios</p>' +
    (T.generado ? '<p class="cuadra">De lo que queda para la peluquería se descuenta el IVA de los servicios (' + ivaPct() + ' % incluido en ' + C.pesos(T.generado) + ' = ' + C.pesos(C.ivaIncluido(T.generado, ivaPct())) + '): quedan <b>' + C.pesos(T.local - C.ivaIncluido(T.generado, ivaPct())) + '</b>.</p>' : '') +
    '<div class="grilla-trab">' + r.filas.map((x) => tarjetaPago(x, false)).join('') + '</div>' +
    '<p class="nota">La comisión se calcula sobre lo cobrado en cada servicio, con el porcentaje que tenía la trabajadora al cobrarlo (se cambia en Ajustes). A quien se le paga un fijo por día se le propone ese monto si atendió ese día; si vino pero no tuvo citas a su nombre (por ejemplo, si solo bañó), use «Trabajó este día». Las ventas de artículos no dan comisión. Al registrar un pago, sale de la caja de hoy y el monto se puede cambiar.</p>';
}
function tarjetaPago(x, trab) {
      const tt = M.trab.get(x.id);
      const esFijo = !!tt && tt.pagoTipo === 'fijo';
      const pct = x.fijo !== undefined ? 'fijo ' + C.pesos(x.fijo) : esFijo ? 'fijo ' + C.pesos(tt.pagoFijoDia) : x.porcentajes.length ? x.porcentajes.map((p) => p + ' %').join(' / ') : x.pctActual + ' %';
      const estado = trab
        ? (x.pendiente > 0 ? '<p class="nota">Por pagar: <b>' + C.pesos(x.pendiente) + '</b>' + (x.pagado ? ' (ya se le pagó ' + C.pesos(x.pagado) + ')' : '') + '</p>' : x.pagado > 0 ? '<p class="pagado-ok">' + I.check + 'Pagado ' + C.pesos(x.pagado) + '</p>' : '<p class="nota">Sin atenciones cobradas este día.</p>')
        : x.pendiente > 0
        ? '<button type="button" class="btn btn-p btn-ancho" data-acc="pagar" data-id="' + x.id + '" data-monto="' + x.pendiente + '">Registrar pago de ' + C.pesos(x.pendiente) + '</button>' + (x.pagado ? '<p class="nota">Ya se le pagó ' + C.pesos(x.pagado) + '.</p>' : '')
        : esFijo && x.atenciones === 0 && x.pagado === 0
        ? '<button type="button" class="btn btn-o btn-ancho" data-acc="pagar" data-id="' + x.id + '" data-monto="' + (Number(tt.pagoFijoDia) || 0) + '">Trabajó este día: pagar ' + C.pesos(tt.pagoFijoDia) + '</button><p class="nota">No tiene citas a su nombre este día. Si vino a trabajar (por ejemplo, a bañar), registre su pago.</p>'
        : (x.comision > 0 || x.pagado > 0 ? '<p class="pagado-ok">' + I.check + 'Pagado ' + C.pesos(x.pagado) + '</p>' : '<p class="nota">Sin atenciones cobradas este día.</p>');
      // Fijo por día que a veces se paga con porcentaje (Javiera: $40.000 el día o el 40 %): se ofrece también el monto con su %.
      const pctAlt = esFijo && !trab && Number(tt.comision) > 0 && x.generado > 0 ? C.comision(x.generado, Number(tt.comision)) : 0;
      const alt = pctAlt ? '<button type="button" class="btn btn-o btn-ancho" data-acc="pagar" data-id="' + x.id + '" data-monto="' + Math.max(0, pctAlt - x.pagado) + '">Pagar con el ' + Number(tt.comision) + ' %: ' + C.pesos(pctAlt) + '</button>' : '';
      return '<section class="tarjeta trab-card" style="--tc:' + esc(x.color) + '">' +
        '<div class="trab-cab"><i class="punto grande"></i><h2>' + esc(x.nombre) + '</h2><span class="pct">' + esc(pct) + '</span></div>' +
        '<div class="a-pagar"><span>A pagarle</span><b>' + C.pesos(x.comision) + '</b></div>' +
        '<dl class="lineas">' +
          '<div><dt>Atenciones</dt><dd>' + x.atenciones + '</dd></div>' +
          '<div><dt>Generó</dt><dd>' + C.pesos(x.generado) + '</dd></div>' +
          '<div><dt>Para la peluquería</dt><dd>' + C.pesos(x.local) + '</dd></div>' +
        '</dl>' + estado + (x.pendiente > 0 || (x.pagado === 0 && x.atenciones > 0) ? alt : '') +
        (x.detalle.length ? '<details class="det-com"><summary>Ver sus atenciones</summary><ul>' + x.detalle.map((d) => '<li><span>' + esc(d.hora) + ' · ' + esc(d.detalle) + '</span><span>' + C.pesos(d.monto) + (x.fijo !== undefined ? '' : ' → <b>' + C.pesos(d.comision) + '</b>') + '</span></li>').join('') + '</ul></details>' : '') +
      '</section>';
}
function hojaPagar(trabajadorId, monto) {
  const t = M.trab.get(trabajadorId);
  const dia = ui.fechaCom;
  abrirHoja('Pagar a ' + t.nombre,
    '<form class="form" novalidate>' +
      '<p class="resumen-cobro">' + (t.pagoTipo === 'fijo' ? 'Pago fijo por el día ' : 'Comisión del trabajo del ') + esc(C.nombreDia(dia).toLowerCase()) + ' ' + C.ddmm(dia) + '.</p>' +
      '<label class="campo"><span>Monto</span><span class="con-peso"><input name="monto" inputmode="numeric" autocomplete="off" value="' + miles(monto) + '"></span></label>' +
      '<fieldset class="campo"><legend>Pagado con</legend>' + opcionesMetodo('metodo', 'efectivo') + '</fieldset>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Registrar pago</button>' +
    '</form>',
    (p) => formulario($('form', p), async (f) => {
      const mv = await D.pagarTrabajadora({ trabajadorId, dia, monto: f.monto, metodo: f.metodo });
      cerrarHoja();
      await refrescar();
      aviso('Pago a ' + t.nombre + ' anotado: ' + C.pesos(mv.monto) + '. Se restó de la caja de hoy.');
    }));
}

/* ============================================================
   INVENTARIO
   ============================================================ */
function listaInventario() {
  const q = C.sinTildes(ui.buscarInv.trim());
  const arts = S.articulos.filter((a) => !q || C.sinTildes(a.nombre + ' ' + a.categoria + ' ' + (a.codigo || '')).includes(q))
    .sort((a, b) => (C.stockBajo(b) - C.stockBajo(a)) || a.nombre.localeCompare(b.nombre));
  if (!arts.length) return sinDatos('No hay artículos que coincidan.');
  return arts.map((a) => {
    const bajo = C.stockBajo(a);
    return '<article class="tarjeta art' + (bajo ? ' art-bajo' : '') + '">' +
      '<div class="art-cab"><b>' + esc(a.nombre) + '</b><small>' + esc(a.categoria) + (a.codigo ? ' · Cód. ' + esc(a.codigo) : '') + '</small></div>' +
      '<div class="art-datos"><span class="art-stock"><b>' + a.stock + '</b> en stock</span><span>mínimo ' + a.minimo + '</span><span class="art-precio">' + C.pesos(a.precio) + '</span></div>' +
      (bajo ? '<p class="art-alerta">' + I.alerta + (a.stock <= 0 ? 'Sin stock' : 'Stock bajo') + ': conviene reponer</p>' : '') +
      '<div class="art-acc"><button type="button" class="btn btn-p btn-chico" data-acc="vender" data-id="' + a.id + '"' + (a.stock <= 0 ? ' disabled' : '') + '>Vender</button><button type="button" class="btn btn-o btn-chico" data-acc="ingreso" data-id="' + a.id + '">+ Ingreso</button><button type="button" class="btn btn-o btn-chico" data-acc="editarArticulo" data-id="' + a.id + '">Editar</button></div>' +
    '</article>';
  }).join('');
}
function vistaInventario() {
  const bajos = S.articulos.filter(C.stockBajo);
  const unidades = S.articulos.reduce((s, a) => s + a.stock, 0);
  const valor = S.articulos.reduce((s, a) => s + a.stock * a.precio, 0);
  const entradas = [...S.entradas].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 6);
  return '<div class="vista-cab"><div><h1>Inventario</h1><p class="sub">' + S.articulos.length + ' artículos · ' + unidades + ' unidades · ' + C.pesos(valor) + ' a precio de venta</p></div>' +
    '<div class="cab-acc"><button type="button" class="btn btn-p" data-acc="vender">Vender artículo</button><button type="button" class="btn btn-o" data-acc="nuevoArticulo">' + I.mas + 'Nuevo artículo</button></div></div>' +
    (bajos.length ? '<div class="alerta-stock" role="status">' + I.alerta + '<span><b>' + bajos.length + (bajos.length === 1 ? ' artículo con stock bajo: ' : ' artículos con stock bajo: ') + '</b>' + bajos.map((a) => esc(a.nombre) + ' (' + a.stock + ')').join(', ') + '.</span></div>' : '') +
    '<div class="buscador"><input type="search" data-buscar="inv" value="' + esc(ui.buscarInv) + '" placeholder="Buscar artículo o código" aria-label="Buscar artículo o código" autocomplete="off"></div>' +
    '<div class="grilla-art" id="lista-inv">' + listaInventario() + '</div>' +
    '<section class="tarjeta"><h2 class="h-tarjeta">Últimos ingresos de mercadería</h2>' +
      (entradas.length ? '<ul class="movs">' + entradas.map((e) => { const a = M.art.get(e.articuloId); return '<li class="mov mov-ingreso"><span class="mov-hora">' + C.ddmm(e.fecha) + '</span><span class="mov-det">' + esc(a ? a.nombre : 'Artículo borrado') + '<small>' + (e.costo ? 'Costo ' + C.pesos(e.costo) : 'Sin costo anotado') + (e.nota ? ' · ' + esc(e.nota) : '') + '</small></span><b class="mov-monto">+' + e.cantidad + ' u.</b></li>'; }).join('') + '</ul>' : sinDatos('Sin ingresos anotados.')) +
    '</section>';
}
function hojaArticulo(a) {
  const cats = [...new Set(S.articulos.map((x) => x.categoria))];
  abrirHoja(a ? 'Editar artículo' : 'Nuevo artículo',
    '<form class="form" novalidate>' +
      '<label class="campo"><span>Nombre</span><input name="nombre" value="' + esc(a ? a.nombre : '') + '" autocomplete="off" autofocus></label>' +
      '<label class="campo"><span>Código del producto <small>(opcional, el número del código de barras)</small></span><input name="codigo" value="' + esc(a && a.codigo ? a.codigo : '') + '" autocomplete="off" enterkeyhint="next"></label>' +
      '<label class="campo"><span>Categoría</span><input name="categoria" list="cats" value="' + esc(a ? a.categoria : '') + '" autocomplete="off"><datalist id="cats">' + cats.map((c) => '<option value="' + esc(c) + '">').join('') + '</datalist></label>' +
      '<label class="campo"><span>Precio de venta</span><span class="con-peso"><input name="precio" inputmode="numeric" value="' + (a ? miles(a.precio) : '') + '" autocomplete="off"></span></label>' +
      '<div class="dos-col"><label class="campo"><span>Stock actual</span><input name="stock" inputmode="numeric" value="' + (a ? a.stock : '0') + '"></label>' +
      '<label class="campo"><span>Stock mínimo <small>(avisa)</small></span><input name="minimo" inputmode="numeric" value="' + (a ? a.minimo : '2') + '"></label></div>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Guardar</button>' +
    '</form>',
    (p) => {
      const form = $('form', p);
      // El lector de códigos termina con Enter: en el campo del código solo pasa al siguiente campo.
      form.codigo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); form.categoria.focus(); } });
      formulario(form, async (f) => {
      const x = await D.guardarArticulo(Object.assign({ id: a ? a.id : undefined }, f));
      cerrarHoja();
      await refrescar();
      aviso('Artículo guardado: ' + x.nombre + '.');
      });
    });
}
function hojaIngreso(articuloId) {
  const a = M.art.get(articuloId);
  abrirHoja('Ingreso de mercadería',
    '<form class="form" novalidate>' +
      '<p class="resumen-cobro"><b>' + esc(a.nombre) + '</b> · hoy hay ' + a.stock + '</p>' +
      '<div class="dos-col"><label class="campo"><span>Unidades que llegaron</span><input name="cantidad" inputmode="numeric" autocomplete="off" autofocus></label>' +
      '<label class="campo"><span>Costo total <small>(opcional)</small></span><span class="con-peso"><input name="costo" inputmode="numeric" autocomplete="off"></span></label></div>' +
      '<label class="check"><input type="checkbox" name="pagarDeCaja" value="si"><span>Lo pagué hoy con dinero de la caja (se resta como gasto)</span></label>' +
      '<fieldset class="campo" data-metodo hidden><legend>Pagado con</legend>' + opcionesMetodo() + '</fieldset>' +
      '<label class="campo"><span>Nota <small>(opcional)</small></span><input name="nota" placeholder="Ej.: proveedor" autocomplete="off"></label>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Sumar al stock</button>' +
    '</form>',
    (p) => {
      const form = $('form', p);
      form.pagarDeCaja.addEventListener('change', () => { $('[data-metodo]', p).hidden = !form.pagarDeCaja.checked; });
      formulario(form, async (f) => {
        const r = await D.ingresoMercaderia({ articuloId, cantidad: f.cantidad, costo: f.costo, pagarDeCaja: f.pagarDeCaja === 'si', metodo: f.metodo, nota: f.nota });
        cerrarHoja();
        await refrescar();
        aviso('Stock actualizado: ' + r.articulo.nombre + ', ahora hay ' + r.articulo.stock + '.');
      });
    });
}

/* ============================================================
   AJUSTES
   ============================================================ */
function vistaAjustes() {
  return '<div class="vista-cab"><div><h1>Ajustes</h1><p class="sub">Local, trabajadoras, servicios y precios</p></div></div>' +
    '<div class="ajustes-grid">' +
    '<section class="tarjeta"><h2 class="h-tarjeta">Local</h2><form class="form" id="f-local" novalidate>' +
      '<label class="campo"><span>Nombre</span><input name="nombre" value="' + esc(S.config.nombre) + '" autocomplete="off"></label>' +
      '<label class="campo"><span>Descripción corta</span><input name="subtitulo" value="' + esc(S.config.subtitulo) + '" autocomplete="off"></label>' +
      '<p class="nota">Horario de atención: lunes a sábado de ' + S.config.apertura + ' a ' + S.config.cierre + ', domingo hasta las ' + S.config.cierreDomingo + '.</p>' +
      '<p class="error" role="alert"></p><button class="btn btn-p" type="submit">Guardar</button></form></section>' +
    '<section class="tarjeta"><div class="seccion-cab"><h2 class="h-tarjeta">Trabajadoras y comisión</h2><button type="button" class="btn btn-o btn-chico" data-acc="editarTrab">' + I.mas + 'Agregar</button></div>' +
      '<ul class="lista-ajustes">' + S.trabajadores.map((t) => '<li style="--tc:' + esc(t.color) + '"><i class="punto grande"></i><span class="la-nombre"><b>' + esc(t.nombre) + '</b>' + (t.activo === false ? '<small>No aparece en la agenda</small>' : '') + '</span><span class="la-pct">' + (t.pagoTipo === 'fijo' ? 'fijo ' + C.pesos(t.pagoFijoDia) : t.comision + ' %') + '</span><button type="button" class="btn btn-o btn-chico" data-acc="editarTrab" data-id="' + t.id + '">Editar</button></li>').join('') + '</ul>' +
      '<p class="nota">El porcentaje es lo que se lleva cada trabajadora de cada servicio que atiende y se cobra.</p></section>' +
    '<section class="tarjeta ancho"><div class="seccion-cab"><h2 class="h-tarjeta">Servicios y precios</h2><button type="button" class="btn btn-o btn-chico" data-acc="editarServ">' + I.mas + 'Agregar</button></div>' +
      (D.modo === 'demo' ? '<p class="aviso-ejemplo">Precios de ejemplo: cámbielos por los de Wawas pet.</p>' : '<p class="nota">Precios «desde»: el valor final depende del tamaño, el pelaje y el comportamiento.</p>') +
      '<ul class="lista-serv">' + S.servicios.map((s) => '<li><span class="ls-nombre"><b>' + esc(s.nombre) + '</b><small>' + s.duracion + ' min' + (s.activo === false ? ' · oculto' : '') + '</small></span><span class="ls-precios">' + C.TAMANOS.map((t) => '<span><small>' + t.nombre + '</small>' + C.pesos(s.precios[t.id]) + '</span>').join('') + '</span><button type="button" class="btn btn-o btn-chico" data-acc="editarServ" data-id="' + s.id + '">Editar</button></li>').join('') + '</ul></section>' +
    (D.modo !== 'demo' ? '' : '<section class="tarjeta ancho zona-demo"><h2 class="h-tarjeta">Demo</h2><p>Esta demo guarda todo solo en este navegador. «Reiniciar demo» borra lo que haya anotado y vuelve a poner los datos de ejemplo de esta semana.</p><button type="button" class="btn btn-peligro" data-acc="reiniciar">Reiniciar demo</button></section>') +
    '</div>';
}
function hojaTrabajadora(t) {
  abrirHoja(t ? 'Editar a ' + t.nombre : 'Agregar trabajadora',
    '<form class="form" novalidate>' +
      '<label class="campo"><span>Nombre</span><input name="nombre" value="' + esc(t ? t.nombre : '') + '" autocomplete="off" autofocus></label>' +
      '<fieldset class="campo"><legend>Cómo se le paga</legend><div class="opciones">' +
        '<label class="opcion"><input type="radio" name="pagoTipo" value="porcentaje"' + (!t || t.pagoTipo !== 'fijo' ? ' checked' : '') + '><span>Porcentaje de cada servicio</span></label>' +
        '<label class="opcion"><input type="radio" name="pagoTipo" value="fijo"' + (t && t.pagoTipo === 'fijo' ? ' checked' : '') + '><span>Monto fijo por día</span></label>' +
      '</div></fieldset>' +
      '<label class="campo" data-si="porcentaje"><span>Comisión por servicio (%)</span><input name="comision" inputmode="decimal" value="' + (t ? t.comision : 40) + '" autocomplete="off"></label>' +
      '<label class="campo" data-si="fijo"><span>Monto fijo por día trabajado</span><span class="con-peso"><input name="pagoFijoDia" inputmode="numeric" value="' + (t && t.pagoFijoDia ? miles(t.pagoFijoDia) : '') + '" autocomplete="off"></span></label>' +
      '<p class="nota">Al cerrar el día se le propone este pago y se puede cambiar antes de registrarlo.</p>' +
      '<label class="check"><input type="checkbox" name="activo" value="si"' + (!t || t.activo !== false ? ' checked' : '') + '><span>Aparece en la agenda (desmarque si ya no trabaja aquí)</span></label>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Guardar</button>' +
    '</form>',
    (p) => {
      const form = $('form', p);
      const mostrar = () => { const v = form.pagoTipo.value; $$('[data-si]', form).forEach((el) => { el.hidden = el.dataset.si !== v; }); };
      form.addEventListener('change', mostrar);
      mostrar();
      formulario(form, async (f) => {
        const x = await D.guardarTrabajador({ id: t ? t.id : undefined, nombre: f.nombre, comision: f.pagoTipo === 'fijo' ? (t ? t.comision : 0) : f.comision, pagoTipo: f.pagoTipo, pagoFijoDia: f.pagoFijoDia, activo: f.activo === 'si' });
        cerrarHoja();
        await refrescar();
        aviso('Guardado: ' + x.nombre + (x.pagoTipo === 'fijo' ? ', fijo ' + C.pesos(x.pagoFijoDia) + ' por día.' : ', ' + x.comision + ' %.'));
      });
    });
}
function hojaServicio(s) {
  const duraciones = [...new Set([15, 30, 45, 60, 90, 105, 120, 150, 165, 180, ...(s ? [s.duracion] : [])])].sort((a, b) => a - b);
  abrirHoja(s ? 'Editar servicio' : 'Agregar servicio',
    '<form class="form" novalidate>' +
      '<label class="campo"><span>Nombre</span><input name="nombre" value="' + esc(s ? s.nombre : '') + '" autocomplete="off" autofocus></label>' +
      '<label class="campo"><span>Duración</span><select name="duracion">' + duraciones.map((d) => '<option value="' + d + '"' + ((s ? s.duracion : 60) === d ? ' selected' : '') + '>' + d + ' minutos</option>').join('') + '</select></label>' +
      '<fieldset class="campo"><legend>Precio según tamaño</legend><div class="tres-col">' + C.TAMANOS.map((t) => '<label class="campo"><span>' + t.nombre + '</span><span class="con-peso"><input name="precio-' + t.id + '" inputmode="numeric" value="' + (s ? miles(s.precios[t.id]) : '') + '" autocomplete="off"></span></label>').join('') + '</div></fieldset>' +
      '<label class="check"><input type="checkbox" name="activo" value="si"' + (!s || s.activo !== false ? ' checked' : '') + '><span>Se puede elegir al agendar</span></label>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Guardar</button>' +
    '</form>',
    (p) => formulario($('form', p), async (f) => {
      const x = await D.guardarServicio({ id: s ? s.id : undefined, nombre: f.nombre, duracion: f.duracion, activo: f.activo === 'si', precios: { chico: f['precio-chico'], mediano: f['precio-mediano'], grande: f['precio-grande'] } });
      cerrarHoja();
      await refrescar();
      aviso('Servicio guardado: ' + x.nombre + '.');
    }));
}

/* ============================================================
   Acciones (clics con data-acc)
   ============================================================ */
const ACC = {
  agMover: (b) => { ui.fecha = C.sumarDias(ui.fecha, Number(b.dataset.n)); render(); },
  agHoy: () => { ui.fecha = C.hoy(); render(); },
  agDia: (b) => { ui.fecha = b.dataset.fecha; render(); },
  agVerDia: (b) => { ui.fecha = b.dataset.fecha; ui.modo = 'dia'; render(); },
  agModo: (b) => { ui.modo = b.dataset.modo; render(); },
  agTrab: (b) => { ui.trab = b.dataset.trab; render(); },
  agendar: (b) => hojaAgendar({ fecha: ui.vista === 'agenda' ? ui.fecha : C.hoy(), mascotaId: b.dataset.masc || null }),
  agendarEn: (b, ev) => {
    let hora = null;
    if (b.classList.contains('gd-col')) {
      const r = b.getBoundingClientRect();
      const slots = Number(b.dataset.slots);
      const k = Math.max(0, Math.min(slots - 1, Math.floor((ev.clientY - r.top) / (r.height / slots))));
      hora = C.deMin(Number(b.dataset.ini) + k * 30);
    }
    hojaAgendar({ fecha: b.dataset.fecha, trabajadorId: b.dataset.trab, hora });
  },
  verCita: (b) => hojaCita(b.dataset.id),
  anotarAtencion: (b) => { const c = S.citas.find((x) => x.id === b.dataset.id); if (c && puedeAnotar(c)) hojaAtencion(c); },
  fichaTec: (b) => { const m = M.masc.get(b.dataset.id); if (m && (!esTrab() || atiendeHoy(m.id))) hojaFichaTecnica(m); },
  editarCita: (b) => hojaAgendar({ cita: S.citas.find((c) => c.id === b.dataset.id) }),
  estado: async (b) => {
    const c = S.citas.find((x) => x.id === b.dataset.id);
    if (!c || c.estado === b.dataset.estado) return;
    if (b.dataset.estado === 'finalizada' && !c.cobro && !esTrab()) { hojaCobro(c.id); return; }
    if (b.dataset.estado === 'cancelada' && !(await confirmar('¿Cancelar la cita de ' + citaInfo(c).m.nombre + ' a las ' + c.hora + '?', 'Sí, cancelar'))) return;
    if (b.dataset.estado === 'no_vino' && !(await confirmar('¿Marcar que ' + citaInfo(c).m.nombre + ' no vino a su hora de las ' + c.hora + '? Queda anotado como falta en su ficha.', 'Sí, no vino'))) return;
    await D.cambiarEstado(c.id, b.dataset.estado);
    await refrescar();
    aviso(citaInfo(c).m.nombre + ': ' + C.NOMBRE_ESTADO[b.dataset.estado].toLowerCase() + '.');
  },
  cobrar: (b) => hojaCobro(b.dataset.id),
  finalizarSinCobro: async (b) => {
    await D.cambiarEstado(b.dataset.id, 'finalizada');
    cerrarHoja();
    await refrescar();
    aviso('Quedó finalizada y por cobrar. La verá en la Caja.');
  },
  anularMov: async (b) => {
    const mv = S.movimientos.find((x) => x.id === b.dataset.id);
    if (!mv) return;
    const extra = mv.origen === 'servicio' ? ' La cita quedará por cobrar.' : mv.origen === 'venta' ? ' Se devuelven ' + mv.cantidad + ' al stock.' : '';
    if (!(await confirmar('¿Anular «' + mv.detalle + '» por ' + C.pesos(mv.monto) + '?' + extra, 'Sí, anular'))) return;
    await D.anularMovimiento(mv.id);
    await refrescar();
    aviso('Movimiento anulado.');
  },
  nuevoTutor: () => hojaTutor(null),
  masFichas: () => { ui.limFichas = (ui.limFichas || FICHAS_POR_VEZ) + 100; $('#lista-fichas').innerHTML = listaFichas(); },
  editarTutor: (b) => hojaTutor(M.tutor.get(b.dataset.id)),
  nuevaMascota: (b) => hojaMascota(null, b.dataset.tutor),
  editarMascota: (b) => hojaMascota(M.masc.get(b.dataset.id)),
  gasto: () => hojaGasto(),
  vender: (b) => hojaVender(b.dataset.id),
  ingreso: (b) => hojaIngreso(b.dataset.id),
  nuevoArticulo: () => hojaArticulo(null),
  editarArticulo: (b) => hojaArticulo(M.art.get(b.dataset.id)),
  pagar: (b) => hojaPagar(b.dataset.id, Number(b.dataset.monto)),
  verComisiones: (b) => { ui.fechaCom = b.dataset.fecha; },
  fecha: (b) => {
    const k = b.dataset.clave;
    const nueva = C.sumarDias(ui[k], Number(b.dataset.n));
    ui[k] = nueva > C.hoy() ? C.hoy() : nueva;
    render();
  },
  fechaHoy: (b) => { ui[b.dataset.clave] = C.hoy(); render(); },
  editarTrab: (b) => hojaTrabajadora(b.dataset.id ? M.trab.get(b.dataset.id) : null),
  editarServ: (b) => hojaServicio(b.dataset.id ? M.serv.get(b.dataset.id) : null),
  reiniciar: async () => {
    if (!(await confirmar('¿Reiniciar la demo? Se borra lo que haya anotado en este navegador y vuelven los datos de ejemplo.', 'Sí, reiniciar'))) return;
    await D.reiniciar();
    Object.assign(ui, { fecha: C.hoy(), fechaCaja: C.hoy(), fechaCom: C.hoy(), trab: 'todas', buscar: '', buscarInv: '' });
    location.hash = '#agenda';
    await refrescar();
    aviso('Demo reiniciada con los datos de ejemplo.');
  }
};

/* ============================================================
   Pintar la vista
   ============================================================ */
const VISTAS = { agenda: vistaAgenda, fichas: vistaFichas, tutor: vistaTutor, mascota: vistaMascota, caja: vistaCaja, comisiones: vistaComisiones, inventario: vistaInventario, ajustes: vistaAjustes };
const TITULOS = { agenda: 'Agenda', fichas: 'Fichas', tutor: 'Ficha del tutor', mascota: 'Ficha de la mascota', caja: 'Caja', comisiones: 'Pago a trabajadoras', inventario: 'Inventario', ajustes: 'Ajustes' };
function leerRuta() {
  const [v, id] = (location.hash.slice(1) || 'agenda').split('/');
  ui.vista = VISTAS[v] && (!esTrab() || VISTAS_TRAB.has(v)) ? v : 'agenda';
  ui.id = id || null;
}
function pintarMarca() {
  const n = S.config.nombre.trim();
  const i = n.lastIndexOf(' ');
  const html = i > 0 ? esc(n.slice(0, i)) + ' <em>' + esc(n.slice(i + 1)) + '</em>' : esc(n);
  $$('[data-marca] b').forEach((b) => { b.innerHTML = html; });
  const sub = $('.lateral [data-marca] small');
  if (sub) sub.textContent = S.config.subtitulo || '';
}
function render() {
  const trab = esTrab();
  document.body.dataset.modo = D.modo;
  document.body.dataset.rol = trab ? 'trabajador' : 'admin';
  const menu = { tutor: 'fichas', mascota: trab ? 'agenda' : 'fichas' }[ui.vista] || ui.vista;
  $$('.menu a').forEach((a) => {
    a.hidden = trab && !VISTAS_TRAB.has(a.dataset.vista);
    if (a.dataset.vista === menu) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const pago = $('.menu a[data-vista="comisiones"] span');
  if (pago) pago.textContent = trab ? 'Mi pago' : 'Pagos';
  $$('[data-ajustes]').forEach((a) => { a.hidden = trab; });
  $$('[data-salir], [data-clave], [data-sesion]').forEach((x) => { x.hidden = D.modo !== 'real'; });
  const quien = $('[data-quien]');
  if (quien) quien.textContent = D.perfil ? D.perfil.nombre : '';
  $('.fab').hidden = ui.vista !== 'agenda' || trab;
  document.body.dataset.vista = ui.vista;
  document.title = TITULOS[ui.vista] + ' · ' + S.config.nombre;
  pintarMarca();
  const main = $('#principal');
  main.innerHTML = VISTAS[ui.vista]();
  if (ui.vista === 'ajustes') {
    formulario($('#f-local'), async (f) => { await D.guardarConfig(f); await refrescar(); aviso('Datos del local guardados.'); });
  }
}

/* ---------- Eventos globales ---------- */
document.addEventListener('click', async (ev) => {
  const enlace = ev.target.closest('a[href^="#"]');
  if (enlace && enlace.closest('#hoja')) cerrarHoja();
  const b = ev.target.closest('[data-acc]');
  if (!b || b.disabled) return;
  const fn = ACC[b.dataset.acc];
  if (!fn) return;
  if (esTrab() && SOLO_ADMIN.has(b.dataset.acc)) return;
  try { await fn(b, ev); } catch (e) { console.warn(e); aviso(e.message || 'No se pudo hacer.', 'error'); }
});
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.buscar === 'fichas') { ui.buscar = t.value; ui.limFichas = 0; $('#lista-fichas').innerHTML = listaFichas(); }
  if (t.dataset.buscar === 'inv') { ui.buscarInv = t.value; $('#lista-inv').innerHTML = listaInventario(); }
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.fechaInput && t.value) { ui[t.dataset.fechaInput] = t.value > C.hoy() ? C.hoy() : t.value; render(); }
});
$('#hoja').addEventListener('click', (ev) => {
  if (ev.target === ev.currentTarget || ev.target.closest('[data-cerrar]')) cerrarHoja();
});
$('#hoja').addEventListener('close', () => { hojaActual = null; $('#hoja-cont').innerHTML = ''; });
window.addEventListener('hashchange', () => {
  if (!S) return;
  leerRuta();
  render();
  window.scrollTo(0, 0);
  $('#principal').focus({ preventScroll: true });
});

/* ---------- Entrar y salir (modo real) ---------- */
function mostrarLogin(si) {
  $('[data-login]').hidden = !si;
  $('.app').hidden = si;
  if (si) window.setTimeout(() => { const c = $('#login-correo'); if (c) c.focus(); }, 0);
}
$('[data-login]').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.currentTarget, err = $('[data-login-error]'), btn = $('[type="submit"]', f);
  err.textContent = '';
  btn.disabled = true;
  try {
    await D.entrar(f.correo.value, f.clave.value);
    f.clave.value = '';
    mostrarLogin(false);
    await arrancar();
  } catch (e) {
    mostrarLogin(true);
    err.textContent = e.message || 'No se pudo entrar.';
  } finally {
    btn.disabled = false;
  }
});
document.addEventListener('click', async (ev) => {
  if (!ev.target.closest('[data-salir]')) return;
  if (!(await confirmar('¿Cerrar la sesión en este aparato?', 'Sí, salir'))) return;
  await D.salir();
  S = null;
  location.hash = '#agenda';
  $('#principal').innerHTML = '';
  mostrarLogin(true);
});

/* Cambiar la clave propia (modo real). Si la cuenta sigue con la clave inicial, se ofrece al entrar. */
function hojaClave(primeraVez = false) {
  abrirHoja('Cambiar mi clave',
    '<form class="form" novalidate>' +
      (primeraVez ? '<p class="nota">Su cuenta todavía tiene la clave inicial, que es la misma para todo el equipo. Ponga una clave solo suya para que nadie más entre con su cuenta.</p>' : '') +
      '<label class="campo"><span>Clave actual</span><input name="actual" type="password" autocomplete="current-password" autofocus></label>' +
      '<label class="campo"><span>Clave nueva</span><input name="nueva" type="password" autocomplete="new-password" minlength="8"></label>' +
      '<label class="campo"><span>Repita la clave nueva</span><input name="repetir" type="password" autocomplete="new-password" minlength="8"></label>' +
      '<p class="nota">Al menos 8 caracteres. Mejor si mezcla letras y números.</p>' +
      '<p class="error" role="alert"></p>' +
      '<button class="btn btn-p btn-ancho btn-grande" type="submit">Guardar mi clave nueva</button>' +
      (primeraVez ? '<button class="btn-link" type="button" data-cerrar>Más tarde</button>' : '') +
    '</form>',
    (p) => {
      formulario($('form', p), async (f) => {
        await D.cambiarClave(f);
        cerrarHoja();
        aviso('Listo: su clave nueva quedó guardada.');
      });
    });
}
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('[data-clave]') || !S || D.modo !== 'real') return;
  hojaClave(false);
});

/* Con varias personas usando el sistema a la vez, se vuelve a leer al volver a la pestaña y cada minuto
   (solo si no hay una hoja abierta, para no interrumpir lo que se está anotando). */
async function refrescarSiSePuede() {
  if (!S || document.hidden || $('#hoja').open || $('#confirmar').open) return;
  try { await refrescar(); } catch (e) { console.warn(e); }
}
document.addEventListener('visibilitychange', refrescarSiSePuede);

/* ---------- Partida ---------- */
async function arrancar() {
  leerRuta();
  S = await D.cargar();
  indexar();
  if (window.matchMedia('(max-width: 899px)').matches) ui.modo = 'dia';
  render();
  if (D.modo === 'real' && !D.clavePropia) hojaClave(true);
}
(async function iniciar() {
  try {
    D = await crearDatos();
    if (D.modo === 'real') {
      window.setInterval(refrescarSiSePuede, 60000);
      const sesion = await D.sesion().catch((e) => { $('[data-login-error]').textContent = e.message || ''; return null; });
      if (!sesion) { mostrarLogin(true); return; }
    }
    await arrancar();
  } catch (e) {
    console.error(e);
    $('#principal').innerHTML = '<p class="vacio">No se pudo abrir el sistema: ' + esc(e.message) + '</p>';
  }
})();
