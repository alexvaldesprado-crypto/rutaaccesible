import type { Metadata } from "next";
import { PantallaAsistente } from "@/componentes/asistente/PantallaAsistente";

export const metadata: Metadata = { title: "Asistente · RutaAccesible" };

export default function Asistente() {
  return <PantallaAsistente />;
}
