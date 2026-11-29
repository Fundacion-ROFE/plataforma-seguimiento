import { z } from "zod";

// Validación de lo que escribe la persona en el formulario de ingreso. El mismo esquema se usa en el
// navegador y en el servidor (que siempre vuelve a validar).

export const CorreoIngreso = z
  .string({ error: "Escribe tu correo." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Escribe tu correo." })
  .max(254, { error: "El correo es demasiado largo." })
  .pipe(z.email({ error: "Escribe un correo válido, por ejemplo nombre@dominio.org." }));

export const ClaveIngreso = z
  .string({ error: "Escribe tu contraseña." })
  .min(1, { error: "Escribe tu contraseña." })
  .max(200, { error: "La contraseña es demasiado larga." });

export const IngresoConEnlace = z.strictObject({ correo: CorreoIngreso });

export const IngresoConClave = z.strictObject({ correo: CorreoIngreso, clave: ClaveIngreso });
