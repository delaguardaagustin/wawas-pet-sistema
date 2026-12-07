/* Configuración del sistema de Wawas pet: modo REAL, conectado a la base compartida en Supabase
   (proyecto «wawas-pet», organización sentry-code-paneles).
   · La clave de abajo es la «publishable»: es pública por diseño y va en el navegador.
     Lo que protege los datos son las reglas de supabase/esquema.sql (cada persona entra con su correo y su clave).
   · La clave «secret» / «service_role» y la contraseña de la base NUNCA van en este archivo ni en el repositorio.
   · Para ver la demo con datos de ejemplo sin tocar la base: agregar ?demo a la dirección. */
export const CONFIG = {
  MODO: 'real',
  SUPABASE_URL: 'https://ateywpdllfqmckbefsef.supabase.co',
  SUPABASE_CLAVE_PUBLICA: 'sb_publishable_7dYSYwb26a_sSbZphBjN-Q_2m3AoP_s'
};
