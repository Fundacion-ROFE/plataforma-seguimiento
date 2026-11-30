// Roles de la plataforma y vista inicial de cada uno. Única fuente de verdad en la app: coincide con el
// tipo public.rol_plataforma de la base. Adaptado de proyecto-final-jc src/lib/permisos.ts
// (rolesDe, inicioPorRol). Los permisos reales los aplica RLS en la base; esto solo orienta la interfaz.

export const ROLES = [
  "superadministrador",
  "administrador_programa",
  "coordinador",
  "consulta",
  "monitor_sede",
  "monitor_sesion",
] as const;

export type Rol = (typeof ROLES)[number];

export const ETIQUETA_ROL: Record<Rol, string> = {
  superadministrador: "Superadministración",
  administrador_programa: "Administración de programa",
  coordinador: "Coordinación",
  consulta: "Dirección (consulta)",
  monitor_sede: "Monitor de sede",
  monitor_sesion: "Monitor de sesión",
};

/** Vista de llegada de cada rol (mapa de navegación por rol de docs/prototipos/1-mapa-y-flujos.html). */
export const VISTA_INICIAL: Record<Rol, string> = {
  superadministrador: "/plataforma",
  administrador_programa: "/programa",
  coordinador: "/sedes",
  consulta: "/indicadores",
  monitor_sede: "/pendientes",
  monitor_sesion: "/sesiones",
};

export const VISTA_SIN_ACCESO = "/sin-acceso";

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && (ROLES as readonly string[]).includes(valor);
}

/**
 * Roles válidos, sin repetir, ordenados por alcance (ROLES va de mayor a menor alcance).
 * Ignora valores desconocidos.
 */
export function rolesDe(valores: readonly unknown[]): Rol[] {
  const validos = new Set(valores.filter(esRol));
  return ROLES.filter((rol) => validos.has(rol));
}

/**
 * Vista inicial después de iniciar sesión. Con varios roles gana el de mayor alcance
 * (superadministrador > administrador de programa > coordinador > dirección > monitor de sede >
 * monitor de sesión); el menú suma los demás. Sin roles, la vista de "sin acceso".
 */
export function inicioPorRol(roles: readonly unknown[]): string {
  const [principal] = rolesDe(roles);
  return principal ? VISTA_INICIAL[principal] : VISTA_SIN_ACCESO;
}

/** ¿Puede entrar a la vista inicial de `rol`? Solo si tiene ese rol. */
export function puedeVerVistaDe(roles: readonly unknown[], rol: Rol): boolean {
  return rolesDe(roles).includes(rol);
}

/**
 * Roles del claim roles_app del token (Auth Hook). Solo orienta la navegación: la autorización la hace
 * RLS. Tolera claims ausentes o mal formados devolviendo [].
 */
export function rolesDesdeClaim(claim: unknown): Rol[] {
  if (!Array.isArray(claim)) return [];
  return rolesDe(
    claim.map((item: unknown) =>
      typeof item === "object" && item !== null && "rol" in item ? item.rol : undefined,
    ),
  );
}
