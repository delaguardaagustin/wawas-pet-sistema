/* Elige de dónde salen los datos, según config.js:
   · MODO 'demo' (hoy): todo queda en este navegador, con datos de ejemplo (datos-local.js).
   · MODO 'real' (pendiente): base compartida (por ejemplo Supabase, en un datos-supabase.js con
     las MISMAS funciones que datos-local.js), con una cuenta por trabajadora.
   Las pantallas (app.js) solo hablan con el objeto que devuelve crearDatos(). */
import { CONFIG } from './config.js';

export async function crearDatos() {
  const forzarDemo = new URLSearchParams(location.search).has('demo');
  if (CONFIG.MODO === 'real' && !forzarDemo) {
    // const { crearDatosSupabase } = await import('./datos-supabase.js');
    // return crearDatosSupabase(CONFIG);
    throw new Error('El modo real todavía no está instalado. Use la demo (config.js con MODO: \'demo\').');
  }
  const { crearDatosLocal } = await import('./datos-local.js');
  return crearDatosLocal();
}
