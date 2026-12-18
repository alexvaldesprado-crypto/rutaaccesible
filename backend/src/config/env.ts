/** Lee una variable de entorno por nombre; vacía cuenta como ausente. */
export function leerEnv(nombre: string): string | undefined {
  const valor = process.env[nombre];
  return valor && valor.trim() !== "" ? valor : undefined;
}
