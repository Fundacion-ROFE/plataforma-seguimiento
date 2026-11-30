// Validación del entorno al iniciar el servidor (solo runtime de Node, la llama src/instrumentation.ts).
// En producción, si falta algo obligatorio (por ejemplo IP_CABECERA_CLIENTE o la clave secreta de
// Supabase), muestra el error y termina el proceso: la app no arranca. Next solo registraría el error y
// seguiría vivo respondiendo 500. Ojo: esto ocurre al arrancar el servidor, no al compilar; en Vercel el
// despliegue se publica igual y cada arranque en frío falla (ver docs/pendientes-seguridad.md).
export async function validarEntornoAlArrancar(): Promise<void> {
  if (process.env.NODE_ENV !== "production") return;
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
