import type { Metadata } from "next";
import { PantallaGuia } from "@/componentes/guia/PantallaGuia";

export const metadata: Metadata = { title: "Guía local · RutaAccesible" };

export default function Guia() {
  return <PantallaGuia />;
}
