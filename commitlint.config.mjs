// Conventional Commits (https://www.conventionalcommits.org/es/). Mensajes en español.
// Ejemplo: "feat(personas): normalizar documento al guardar".
const configuracion = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // Permite el asunto en español con mayúsculas propias (nombres, siglas como RLS o HU-01).
    "subject-case": [0],
    "body-max-line-length": [1, "always", 100],
  },
};

export default configuracion;
