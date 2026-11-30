// Se ejecuta una vez al iniciar el servidor de Next, antes de atender peticiones.
// En producción valida el entorno y, si falta algo obligatorio (por ejemplo IP_CABECERA_CLIENTE o la
// clave secreta de Supabase), muestra el error y termina el proceso: la app no arranca. Next solo
// registraría el error y seguiría vivo respondiendo 500; mejor fallar al desplegar que dejar el límite
// de intentos compartido por todas las personas.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  try {
    const { entornoPublico } = await import("@/shared/config/entorno");
    const { entornoServidor } = await import("@/shared/config/entorno-servidor");
    entornoPublico();
    entornoServidor();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    console.error("La app no arranca: corrige las variables de entorno (README).");
    process.exit(1);
  }
}
