// Genera los íconos de la PWA y las imágenes livianas para la web desde assets/ (los originales
// no se tocan). Uso: npm run identidad -w frontend
import { copyFile, stat } from "node:fs/promises";
import sharp from "sharp";

const A = new URL("../../assets/", import.meta.url);
const P = new URL("../public/", import.meta.url);
const ruta = (base, f) => new URL(f, base).pathname;

const iconos = [
  ["logo-icono.svg", "iconos/icono-192.png", 192],
  ["logo-icono.svg", "iconos/icono-512.png", 512],
  // iOS y Android (maskable) recortan las esquinas: fondo a sangre y logo dentro de la zona segura.
  ["logo-icono-maskable.svg", "iconos/apple-touch-icon.png", 180],
  ["logo-icono-maskable.svg", "iconos/icono-maskable-512.png", 512],
];
for (const [origen, destino, lado] of iconos) {
  await sharp(ruta(A, origen), { density: 300 }).resize(lado, lado).png().toFile(ruta(P, destino));
}
// Favicon vectorial (convención de Next: app/icon.svg).
await copyFile(ruta(A, "logo-icono.svg"), new URL("../app/icon.svg", import.meta.url).pathname);

const imagenes = [
  ["ia-1-silla-ruedas.jpeg", "imagenes/silla-ruedas.webp", 800],
  ["ia-2-mapa-vacio.png", "imagenes/mapa-vacio.webp", 360],
  ["ia-3-asistente-voz.jpeg", "imagenes/asistente-voz.webp", 360],
];
for (const [origen, destino, ancho] of imagenes) {
  const info = await sharp(ruta(A, origen))
    .resize({ width: ancho })
    .webp({ quality: 78, alphaQuality: 90 })
    .toFile(ruta(P, destino));
  const kb = Math.round((await stat(ruta(P, destino))).size / 1024);
  console.log(
    JSON.stringify({ evento: "imagen", destino, ancho: info.width, alto: info.height, kb }),
  );
}
