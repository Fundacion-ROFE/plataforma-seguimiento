// Se ejecuta una vez al iniciar el servidor de Next, antes de atender peticiones. En el runtime de Node
// valida el entorno de producción (src/validar-entorno-al-arrancar.ts); el código solo de Node va en ese
// módulo aparte para que no entre en el runtime edge.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validarEntornoAlArrancar } = await import("./validar-entorno-al-arrancar");
    await validarEntornoAlArrancar();
  }
}
