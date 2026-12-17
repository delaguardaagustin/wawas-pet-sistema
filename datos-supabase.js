/* ============================================================
   Wawas pet · capa de datos MODO REAL (Supabase)

   Mismas funciones que datos-local.js, para que app.js no cambie. Además: sesion(), entrar() y salir().
   · Quién puede qué lo decide la base (supabase/esquema.sql): la dueña y Gleyra (admin) ven todo;
     cada trabajador ve solo sus citas, las mascotas de esas citas y sus cobros y pagos.
   · Las operaciones que tocan varias tablas (cobrar, vender, ingresar mercadería, anular, cambiar estado)
     se hacen con funciones de la base, todo o nada.
   · Los movimientos de caja no se borran: se anulan (quedan en la base con la fecha y quién lo hizo).
   Lee la dirección y la clave pública del proyecto desde config.js.
   ============================================================ */
import * as C from './calculos.js';

const POR_PAGINA = 1000;      // Supabase entrega hasta 1.000 filas por consulta: se pide en páginas
const DIAS_ATRAS = 400;       // citas y movimientos que se cargan: un poco más de un año hacia atrás

const texto = (s) => String(s ?? '').trim();
function fallo(mensaje, campo) { const e = new Error(mensaje); if (campo) e.campo = campo; return e; }
function traducir(error) {
  const t = (error.code || '') + ' ' + (error.message || '');
  if (/42501|row-level security|permission denied/i.test(t)) return fallo('Su cuenta no tiene permiso para hacer eso.');
  if (/Failed to fetch|NetworkError|network|fetch failed/i.test(t)) return fallo('Sin conexión. Revise el internet e inténtelo de nuevo.');
  if (/JWT expired|invalid JWT|not authenticated/i.test(t)) return fallo('La sesión se cerró. Vuelva a entrar.');
  if (/23503|foreign key/i.test(t)) return fallo('No se puede: hay otros datos que dependen de este.');
  if (/23505|articulos_codigo/i.test(t)) return fallo('Ese código ya está en otro artículo.', 'codigo');
  if (error.code === 'P0001' && error.message) return fallo(error.message);   // mensajes de las funciones de la base, ya en español
  return fallo(error.message || 'No se pudo guardar. Inténtelo de nuevo.');
}
function revisar({ data, error }) { if (error) throw traducir(error); return data; }

/* ---------- De la base a la forma que usan las pantallas (la misma de datos-local.js) ---------- */
const hhmm = (t) => String(t || '').slice(0, 5);
const num = (v) => (v === null || v === undefined || v === '' ? '' : Number(v));
const aConfig = (f) => ({
  nombre: f.nombre, subtitulo: f.subtitulo, apertura: hhmm(f.apertura), cierre: hhmm(f.cierre),
  aperturaDomingo: hhmm(f.apertura_domingo), cierreDomingo: hhmm(f.cierre_domingo), intervalo: f.intervalo_min,
  faltasParaAbono: f.faltas_para_abono, ivaPct: Number(f.iva_pct)
});
const aTrabajador = (f) => ({
  id: f.id, nombre: f.nombre, comision: Number(f.comision_pct), color: f.color, activo: f.activo,
  funcion: f.funcion, pagoTipo: f.pago_tipo, pagoFijoDia: f.pago_fijo_dia
});
const aServicio = (f) => ({ id: f.id, nombre: f.nombre, especie: f.especie, duracion: f.duracion_min, precios: f.precios || {}, duraciones: f.duraciones || {}, activo: f.activo, orden: f.orden });
const aTutor = (f) => ({ id: f.id, nombre: f.nombre, telefono: f.telefono, correo: f.correo, otroContacto: f.otro_contacto, notas: f.notas });
const aMascota = (f) => ({
  id: f.id, tutorId: f.tutor_id, nombre: f.nombre, especie: f.especie, raza: f.raza, tamano: f.tamano, peso: num(f.peso),
  comportamiento: f.comportamiento, alergias: f.alergias, medicas: f.medicas, preferencias: f.preferencias, notas: f.notas,
  publicarFotos: f.publicar_fotos
});
const aMovimiento = (f) => ({
  id: f.id, fecha: f.fecha, hora: hhmm(f.hora), tipo: f.tipo, origen: f.origen, metodo: f.metodo, monto: f.monto, detalle: f.detalle,
  citaId: f.cita_id, trabajadorId: f.trabajador_id, comisionPct: f.comision_pct === null ? undefined : Number(f.comision_pct),
  diaComision: f.dia_comision, articuloId: f.articulo_id, cantidad: f.cantidad, precioUnit: f.precio_unit, entradaId: f.entrada_id
});
const aCita = (f, cobros) => {
  const mv = cobros && cobros.get(f.id);
  return {
    id: f.id, fecha: f.fecha, hora: hhmm(f.hora), duracion: f.duracion_min, mascotaId: f.mascota_id, servicioId: f.servicio_id,
    trabajadorId: f.trabajador_id || '', ayudanteId: f.ayudante_id || '', precio: f.precio, estado: f.estado,
    retiro: f.retiro_domicilio, notas: f.notas, observaciones: f.observaciones || '', creada: String(f.creada || '').slice(0, 10),
    cobro: mv ? { movId: mv.id, monto: mv.monto, metodo: mv.metodo, fecha: mv.fecha, hora: mv.hora } : null
  };
};
const aArticulo = (f) => ({ id: f.id, nombre: f.nombre, codigo: f.codigo || '', categoria: f.categoria, precio: f.precio, minimo: f.minimo, stock: f.stock, activo: f.activo });
const aEntrada = (f) => ({ id: f.id, articuloId: f.articulo_id, cantidad: f.cantidad, costo: f.costo, fecha: f.fecha, nota: f.nota });

export function crearDatosSupabase(CONFIG, opciones = {}) {
  let sb = opciones.cliente || null;
  async function cliente() {
    if (sb) return sb;
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
    sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_CLAVE_PUBLICA);
    return sb;
  }
  let perfil = null;   // { nombre, rol, trabajadorId }

  async function todas(armar) {
    const salida = [];
    for (let desde = 0; ; desde += POR_PAGINA) {
      const parte = revisar(await armar().range(desde, desde + POR_PAGINA - 1)) || [];
      salida.push(...parte);
      if (parte.length < POR_PAGINA) return salida;
    }
  }
  async function miPerfil() {
    if (perfil) return perfil;
    const s = await cliente();
    const { data: u } = await s.auth.getUser();
    if (!u || !u.user) throw fallo('La sesión se cerró. Vuelva a entrar.');
    const f = revisar(await s.from('perfiles').select('*').eq('user_id', u.user.id).maybeSingle());
    if (!f) throw fallo('Su cuenta todavía no tiene permisos en el sistema. Avise a SENTRY-CODE.');
    perfil = { nombre: f.nombre, rol: f.rol, trabajadorId: f.trabajador_id || '' };
    api.rol = perfil.rol;
    api.perfil = { ...perfil };
    /* Las cuentas parten con una clave común; hasta que cada persona ponga la suya se le ofrece cambiarla. */
    api.clavePropia = !!(u.user.user_metadata && u.user.user_metadata.clave_propia);
    return perfil;
  }
  const esAdmin = () => perfil && perfil.rol === 'admin';
  function soloAdmin() { if (!esAdmin()) throw fallo('Solo la administración puede hacer eso.'); }

  /* Validaciones: las mismas de la demo, para que los mensajes sean iguales. */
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

  /* Crea (sin id) o actualiza (con id) una fila y la devuelve. */
  async function guardarFila(tabla, id, fila) {
    const s = await cliente();
    const q = id ? s.from(tabla).update(fila).eq('id', id) : s.from(tabla).insert(fila);
    return revisar(await q.select('*').single());
  }
  async function rpc(nombre, args) {
    const s = await cliente();
    return revisar(await s.rpc(nombre, args));
  }
  async function una(tabla, id, que) {
    const s = await cliente();
    const f = revisar(await s.from(tabla).select('*').eq('id', id).maybeSingle());
    if (!f) throw fallo(que + ' ya no existe.');
    return f;
  }

  const api = {
    modo: 'real',
    rol: null,
    perfil: null,

    /* ---------- Sesión ---------- */
    async sesion() {
      const s = await cliente();
      const { data } = await s.auth.getSession();
      if (!data.session) return null;
      await miPerfil();
      return { correo: data.session.user.email, ...perfil };
    },
    async entrar(correo, clave) {
      const s = await cliente();
      const email = texto(correo).toLowerCase();
      if (!email || !clave) throw fallo('Escriba su correo y su clave.');
      const { error } = await s.auth.signInWithPassword({ email, password: clave });
      if (error) {
        throw fallo(/invalid login/i.test(error.message) ? 'Correo o clave incorrectos.'
          : /not confirmed/i.test(error.message) ? 'La cuenta todavía no está confirmada. Avise a SENTRY-CODE.'
          : traducir(error).message);
      }
      perfil = null;
      try { await miPerfil(); } catch (e) { await s.auth.signOut(); throw e; }
      return { correo: email, ...perfil };
    },
    async salir() {
      const s = await cliente();
      await s.auth.signOut();
      perfil = null; api.rol = null; api.perfil = null; api.clavePropia = false;
    },
    /* Cambia la clave de la cuenta con la que se entró. Pide la actual para que nadie la cambie
       en un aparato que quedó con la sesión abierta. */
    async cambiarClave({ actual, nueva, repetir } = {}) {
      const s = await cliente();
      const { data: u } = await s.auth.getUser();
      if (!u || !u.user) throw fallo('La sesión se cerró. Vuelva a entrar.');
      if (!actual) throw fallo('Escriba su clave actual.', 'actual');
      if (!nueva || String(nueva).length < 8) throw fallo('La clave nueva debe tener al menos 8 caracteres.', 'nueva');
      if (/^(\d)\1+$|^(0123456789|123456789|12345678|87654321)$/.test(String(nueva))) throw fallo('Esa clave es muy fácil de adivinar. Elija otra.', 'nueva');
      if (nueva === actual) throw fallo('La clave nueva debe ser distinta de la actual.', 'nueva');
      if (nueva !== repetir) throw fallo('Las dos claves nuevas no son iguales.', 'repetir');
      const r = await s.auth.signInWithPassword({ email: u.user.email, password: actual });
      if (r.error) throw fallo(/invalid login/i.test(r.error.message) ? 'La clave actual no es correcta.' : traducir(r.error).message, 'actual');
      const { error } = await s.auth.updateUser({ password: nueva, data: { clave_propia: true } });
      if (error) {
        throw fallo(/different from the old/i.test(error.message) ? 'La clave nueva debe ser distinta de la actual.'
          : /weak|short|at least/i.test(error.message) ? 'Esa clave es muy débil. Use al menos 8 caracteres, mezclando letras y números.'
          : traducir(error).message, 'nueva');
      }
      api.clavePropia = true;
    },

    /* ---------- Lectura: todo lo que la cuenta puede ver ---------- */
    async cargar() {
      await miPerfil();
      const s = await cliente();
      const desde = C.sumarDias(C.hoy(), -DIAS_ATRAS);
      const [cfg, trabs, servs, tuts, mascs, citas, movs, arts, ents] = await Promise.all([
        s.from('config').select('*').eq('id', 1).maybeSingle(),
        todas(() => s.from('trabajadores').select('*').order('creado').order('id')),
        todas(() => s.from('servicios').select('*').order('orden').order('nombre').order('id')),
        todas(() => s.from('tutores').select('*').order('nombre').order('id')),
        todas(() => s.from('mascotas').select('*').order('nombre').order('id')),
        todas(() => s.from('citas').select('*').gte('fecha', desde).order('fecha').order('hora').order('id')),
        todas(() => s.from('movimientos').select('*').is('anulado_en', null).gte('fecha', desde).order('fecha').order('hora').order('id')),
        todas(() => s.from('articulos').select('*').order('nombre').order('id')),
        todas(() => s.from('entradas').select('*').gte('fecha', desde).order('fecha', { ascending: false }).order('id'))
      ]);
      /* El trabajador ve su propia ficha completa y, del resto del equipo, solo nombre y color (para la agenda). */
      let equipo = trabs.map(aTrabajador);
      if (!esAdmin()) {
        const otros = revisar(await s.rpc('equipo_agenda')) || [];
        const mios = new Set(equipo.map((t) => t.id));
        equipo = equipo.concat(otros.filter((t) => !mios.has(t.id)).map((t) => ({ id: t.id, nombre: t.nombre, color: t.color, activo: t.activo, funcion: t.funcion, comision: 0, pagoTipo: '', pagoFijoDia: 0, soloNombre: true })));
      }
      /* El trabajador no lee la tabla de tutores: solo nombre y teléfono de los tutores con cita hoy, para poder llamarlos. */
      let tutores = tuts.map(aTutor);
      if (!esAdmin()) {
        const deHoy = revisar(await s.rpc('tutores_agenda')) || [];
        const ya = new Set(tutores.map((t) => t.id));
        tutores = tutores.concat(deHoy.filter((t) => !ya.has(t.id)).map((t) => ({ id: t.id, nombre: t.nombre, telefono: t.telefono, correo: '', otroContacto: '', notas: '' })));
      }
      const movimientos = movs.map(aMovimiento);
      const cobros = new Map(movimientos.filter((m) => m.origen === 'servicio' && m.citaId).map((m) => [m.citaId, m]));
      return {
        config: aConfig(revisar(cfg) || {}),
        trabajadores: equipo,
        servicios: servs.map(aServicio),
        tutores,
        mascotas: mascs.map(aMascota),
        citas: citas.map((f) => aCita(f, cobros)),
        movimientos,
        articulos: arts.map(aArticulo),
        entradas: ents.map(aEntrada)
      };
    },

    /* ---------- Ajustes ---------- */
    async guardarConfig(c) {
      soloAdmin();
      const nombre = texto(c.nombre);
      if (!nombre) throw fallo('Escriba el nombre del local.', 'nombre');
      const s = await cliente();
      const f = revisar(await s.from('config').update({ nombre, subtitulo: texto(c.subtitulo), actualizado: new Date().toISOString() }).eq('id', 1).select('*').single());
      return aConfig(f);
    },
    async guardarTrabajador(t) {
      soloAdmin();
      const nombre = texto(t.nombre);
      if (!nombre) throw fallo('Escriba el nombre.', 'nombre');
      const pct = Number(String(t.comision ?? '').replace(',', '.'));
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw fallo('El porcentaje debe estar entre 0 y 100.', 'comision');
      const fila = { nombre, comision_pct: pct, activo: t.activo !== false };
      fila.pago_tipo = t.pagoTipo === 'fijo' ? 'fijo' : 'porcentaje';
      if (fila.pago_tipo === 'fijo') fila.pago_fijo_dia = montoValido(t.pagoFijoDia, 'pagoFijoDia');
      if (!t.id) {
        const COLORES = ['#3f7d5c', '#b5603f', '#4a6fa5', '#8a5a9e', '#a07d1c', '#2f7f86'];
        const s = await cliente();
        const n = (revisar(await s.from('trabajadores').select('id')) || []).length;
        fila.color = COLORES[n % COLORES.length];
      }
      return aTrabajador(await guardarFila('trabajadores', t.id, fila));
    },
    async guardarServicio(sv) {
      soloAdmin();
      const nombre = texto(sv.nombre);
      if (!nombre) throw fallo('Escriba el nombre del servicio.', 'nombre');
      const duracion = entero(sv.duracion, 'duracion', 15);
      const precios = {};
      C.TAMANOS.forEach((t) => { precios[t.id] = montoValido(sv.precios?.[t.id], 'precio-' + t.id, true); });
      return aServicio(await guardarFila('servicios', sv.id, { nombre, duracion_min: duracion, precios, activo: sv.activo !== false }));
    },

    /* ---------- Fichas ---------- */
    async guardarTutor(t) {
      soloAdmin();
      const nombre = texto(t.nombre);
      if (!nombre) throw fallo('Escriba el nombre del tutor.', 'nombre');
      const tel = texto(t.telefono);
      const telefono = tel ? C.telefonoNormal(tel) : '';
      if (tel && !telefono) throw fallo('Escriba un celular de Chile, por ejemplo +56 9 1234 5678.', 'telefono');
      return aTutor(await guardarFila('tutores', t.id, { nombre, telefono, correo: texto(t.correo), otro_contacto: texto(t.otroContacto), notas: texto(t.notas) }));
    },
    async guardarMascota(m) {
      soloAdmin();
      const nombre = texto(m.nombre);
      if (!nombre) throw fallo('Escriba el nombre de la mascota.', 'nombre');
      if (!m.tutorId) throw fallo('El tutor ya no existe.');
      if (!C.ESPECIES.some((x) => x.id === m.especie)) throw fallo('Elija si es perro o gato.', 'especie');
      if (!C.NOMBRE_TAMANO[m.tamano]) throw fallo('Elija el tamaño.', 'tamano');
      const comportamiento = C.NOMBRE_COMPORTAMIENTO[m.comportamiento] ? m.comportamiento : 'tranquilo';
      const pesoTxt = texto(m.peso).replace(',', '.');
      const peso = pesoTxt === '' ? null : Number(pesoTxt);
      if (peso !== null && (!Number.isFinite(peso) || peso <= 0 || peso > 120)) throw fallo('Escriba el peso en kilos, por ejemplo 7,5.', 'peso');
      return aMascota(await guardarFila('mascotas', m.id, {
        tutor_id: m.tutorId, nombre, especie: m.especie, raza: texto(m.raza), tamano: m.tamano, peso, comportamiento,
        alergias: texto(m.alergias), medicas: texto(m.medicas), preferencias: texto(m.preferencias), notas: texto(m.notas)
      }));
    },

    /* Ficha técnica: la administración siempre; el trabajador, solo de las mascotas que atiende hoy (lo revisa la base). */
    async guardarFichaTecnica(m) {
      if (!C.NOMBRE_TAMANO[m.tamano]) throw fallo('Elija el tamaño.', 'tamano');
      const comportamiento = C.NOMBRE_COMPORTAMIENTO[m.comportamiento] ? m.comportamiento : 'tranquilo';
      const pesoTxt = texto(m.peso).replace(',', '.');
      const peso = pesoTxt === '' ? null : Number(pesoTxt);
      if (peso !== null && (!Number.isFinite(peso) || peso <= 0 || peso > 120)) throw fallo('Escriba el peso en kilos, por ejemplo 7,5.', 'peso');
      return aMascota(await rpc('guardar_ficha_tecnica', {
        p_mascota: m.id, p_raza: texto(m.raza), p_tamano: m.tamano, p_peso: peso, p_comportamiento: comportamiento,
        p_alergias: texto(m.alergias), p_medicas: texto(m.medicas), p_preferencias: texto(m.preferencias), p_notas: texto(m.notas)
      }));
    },

    /* Cómo le fue en la atención: quien la atiende, el mismo día o hasta 7 días después; la administración siempre (lo revisa la base). */
    async anotarAtencion(id, txt) {
      const r = await rpc('anotar_atencion', { p_cita: id, p_texto: texto(txt).slice(0, 1000) });
      return aCita(r);
    },

    /* ---------- Agenda ---------- */
    async guardarCita(c) {
      soloAdmin();
      const masc = await una('mascotas', c.mascotaId, 'La mascota');
      const serv = await una('servicios', c.servicioId, 'El servicio');
      await una('trabajadores', c.trabajadorId, 'La trabajadora');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.fecha || '')) throw fallo('Elija el día.', 'fecha');
      if (!/^\d{2}:\d{2}$/.test(c.hora || '')) throw fallo('Elija la hora.', 'hora');
      const precio = montoValido(c.precio, 'precio', true);
      if (c.id) {
        const s = await cliente();
        const cobrada = revisar(await s.from('movimientos').select('id').eq('cita_id', c.id).eq('origen', 'servicio').is('anulado_en', null).limit(1));
        if (cobrada && cobrada.length) throw fallo('Esta cita ya está cobrada. Anule el cobro antes de cambiarla.');
      }
      const duracion = Number((serv.duraciones || {})[masc.tamano]) || serv.duracion_min;
      const fila = {
        fecha: c.fecha, hora: c.hora, duracion_min: duracion, mascota_id: c.mascotaId, servicio_id: c.servicioId,
        trabajador_id: c.trabajadorId, precio, notas: texto(c.notas)
      };
      if (c.ayudanteId !== undefined) fila.ayudante_id = c.ayudanteId || null;
      return aCita(await guardarFila('citas', c.id, fila));
    },
    async cambiarEstado(id, estado) {
      if (!C.NOMBRE_ESTADO[estado]) throw fallo('Estado desconocido.');
      return aCita(await rpc('cambiar_estado_cita', { p_cita: id, p_estado: estado }));
    },
    /* El cobro entra a la caja del día de la cita si ese día ya pasó (lo decide la base). */
    async cobrarCita(id, { monto, metodo, extra }) {
      soloAdmin();
      const n = montoValido(monto);
      metodoValido(metodo);
      const mv = aMovimiento(await rpc('cobrar_cita', { p_cita: id, p_monto: n, p_metodo: metodo, p_extra: texto(extra) }));
      const cita = aCita(await una('citas', id, 'La cita'), new Map([[id, mv]]));
      return { cita, movimiento: mv };
    },

    /* ---------- Caja ---------- */
    async registrarGasto({ monto, metodo, detalle }) {
      soloAdmin();
      const d = texto(detalle);
      if (!d) throw fallo('Escriba en qué se gastó.', 'detalle');
      return aMovimiento(await guardarFila('movimientos', null, { tipo: 'egreso', origen: 'gasto', metodo: metodoValido(metodo), monto: montoValido(monto), detalle: d }));
    },
    // Otro ingreso que no da comisión (por ejemplo, el retiro a domicilio que se cobra aparte).
    // fecha (opcional): un día anterior, para que el retiro de una cita pasada quede en la caja de ese día.
    async registrarIngreso({ monto, metodo, detalle, fecha }) {
      soloAdmin();
      const d = texto(detalle);
      if (!d) throw fallo('Escriba de qué es el ingreso.', 'detalle');
      const fila = { tipo: 'ingreso', origen: 'otro', metodo: metodoValido(metodo), monto: montoValido(monto), detalle: d };
      if (fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha < C.hoy()) { fila.fecha = fecha; fila.hora = '12:00'; }
      return aMovimiento(await guardarFila('movimientos', null, fila));
    },
    async pagarTrabajadora({ trabajadorId, dia, monto, metodo }) {
      soloAdmin();
      const t = await una('trabajadores', trabajadorId, 'La trabajadora');
      return aMovimiento(await guardarFila('movimientos', null, {
        tipo: 'egreso', origen: 'comision', metodo: metodoValido(metodo), monto: montoValido(monto),
        detalle: 'Pago a ' + t.nombre + ' (trabajo del ' + C.ddmm(dia) + ')', trabajador_id: t.id, dia_comision: dia
      }));
    },
    async anularMovimiento(id) {
      soloAdmin();
      return aMovimiento(await rpc('anular_movimiento', { p_id: id }));
    },

    /* ---------- Inventario ---------- */
    async guardarArticulo(a) {
      soloAdmin();
      const nombre = texto(a.nombre);
      if (!nombre) throw fallo('Escriba el nombre del artículo.', 'nombre');
      const codigo = texto(a.codigo).replace(/\s+/g, '');
      if (codigo.length > 40) throw fallo('El código es muy largo.', 'codigo');
      const fila = { nombre, codigo: codigo || null, categoria: texto(a.categoria) || 'Otros', precio: montoValido(a.precio, 'precio', true), minimo: entero(a.minimo, 'minimo'), stock: entero(a.stock, 'stock') };
      return aArticulo(await guardarFila('articulos', a.id, fila));
    },
    async venderArticulo({ articuloId, cantidad, metodo }) {
      soloAdmin();
      const n = entero(cantidad, 'cantidad', 1);
      metodoValido(metodo);
      let mv;
      try { mv = aMovimiento(await rpc('vender_articulo', { p_articulo: articuloId, p_cantidad: n, p_metodo: metodo })); }
      catch (e) { if (/quedan/i.test(e.message)) e.campo = 'cantidad'; throw e; }
      return { articulo: aArticulo(await una('articulos', articuloId, 'El artículo')), movimiento: mv };
    },
    async ingresoMercaderia({ articuloId, cantidad, costo, pagarDeCaja, metodo, nota }) {
      soloAdmin();
      const n = entero(cantidad, 'cantidad', 1);
      const c = texto(costo) === '' ? 0 : montoValido(costo, 'costo', true);
      if (pagarDeCaja && c <= 0) throw fallo('Para descontarlo de la caja, escriba cuánto costó.', 'costo');
      if (pagarDeCaja) metodoValido(metodo);
      const en = aEntrada(await rpc('ingreso_mercaderia', {
        p_articulo: articuloId, p_cantidad: n, p_costo: c, p_pagar_de_caja: !!pagarDeCaja, p_metodo: pagarDeCaja ? metodo : 'efectivo', p_nota: texto(nota)
      }));
      return { articulo: aArticulo(await una('articulos', articuloId, 'El artículo')), entrada: en };
    },

    /* ---------- Solo en la demo ---------- */
    async reiniciar() { throw fallo('Esto es el sistema real: no se puede reiniciar.'); }
  };
  return api;
}
