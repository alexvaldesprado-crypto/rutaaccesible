import type { Metadata } from "next";
import { PantallaDetalle } from "@/componentes/detalle/PantallaDetalle";

export const metadata: Metadata = { title: "Detalle del estacionamiento · RutaAccesible" };

export default async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PantallaDetalle id={id} />;
}
