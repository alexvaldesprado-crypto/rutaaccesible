import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EventoChat } from "@/lib/chat";
import { PantallaAsistente, SUGERENCIAS, type DependenciasAsistente } from "./PantallaAsistente";

const SESION = "11111111-1111-4111-8111-111111111111";

function deps(
  eventos: EventoChat[] | (() => EventoChat[]),
  o: Partial<DependenciasAsistente> = {},
) {
  const base = {
    enviar: vi.fn<DependenciasAsistente["enviar"]>(async (_p, alEvento) => {
      for (const e of typeof eventos === "function" ? eventos() : eventos) alEvento(e);
      return { ok: true };
    }),
    decidir: vi.fn<DependenciasAsistente["decidir"]>(async () => ({ ok: true })),
    token: vi.fn(async () => "jwt"),
    sesionId: () => SESION,
    ubicar: vi.fn(async () => ({ ok: true as const, lat: -33.425512, lng: -70.614567 })),
    dictado: () => null,
    lectura: () => true,
    leer: vi.fn(() => () => undefined),
  } satisfies DependenciasAsistente;
  // Los overrides reemplazan dobles; se tipan como la base para acceder a .mock.
  return { ...base, ...o } as typeof base;
}

const fin = (citas: { slug: string; titulo: string; fuente_url: string }[] = []): EventoChat => ({
  tipo: "fin",
  intencion: "guia",
  iteraciones: 1,
  citas,
});

afterEach(cleanup);

describe("PantallaAsistente", () => {
  it("vacío: muestra 3 sugerencias y una envía la pregunta con la ubicación", async () => {
    const d = deps([{ tipo: "token", texto: "Hola." }, fin()]);
    render(<PantallaAsistente deps={d} />);
    const botones = within(screen.getByRole("region", { name: "¿En qué te ayudo?" })).getAllByRole(
      "button",
    );
    expect(botones.map((b) => b.textContent)).toEqual(SUGERENCIAS);
    await waitFor(() => expect(screen.getByText(/ubicación aproximada/)).toBeTruthy());
    fireEvent.click(botones[0] as HTMLElement);
    await screen.findByText("Hola.");
    expect(d.enviar.mock.calls[0]?.[0]).toMatchObject({
      sesionId: SESION,
      mensaje: SUGERENCIAS[0],
      token: "jwt",
      ubicacion: { lat: -33.425512, lng: -70.614567 },
    });
  });

  it("muestra los tokens, las tools usadas, las citas y anuncia la respuesta completa", async () => {
    const d = deps([
      { tipo: "tool", nombre: "consultar_guia", parametros_resumen: {} },
      { tipo: "token", texto: "La multa es " },
      { tipo: "token", texto: "**grave**." },
      { tipo: "evaluacion", aprobado: true, puntaje: 9, problemas: [] },
      fin([{ slug: "ley", titulo: "Ley de Tránsito", fuente_url: "https://www.bcn.cl/ley" }]),
    ]);
    render(<PantallaAsistente deps={d} />);
    fireEvent.change(screen.getByLabelText("Tu pregunta"), { target: { value: "¿multa?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("· Consulté la guía de RutaAccesible")).toBeTruthy();
    expect(screen.getByText("grave").tagName).toBe("STRONG");
    const enlace = screen.getByRole("link", { name: /Ley de Tránsito/ });
    expect(enlace.getAttribute("href")).toBe("https://www.bcn.cl/ley");
    expect(enlace.getAttribute("rel")).toContain("noopener");
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe(
        "Respuesta del asistente: La multa es **grave**.",
      ),
    );
    expect(screen.getByRole("button", { name: "Escuchar" })).toBeTruthy();
  });

  it("si el evaluador reprueba, marca Revisando… y reemplaza el texto", async () => {
    let soltar: () => void = () => undefined;
    const d = deps([], {
      enviar: vi.fn<DependenciasAsistente["enviar"]>(async (_p, alEvento) => {
        alEvento({ tipo: "token", texto: "Av. Inventada 123." });
        alEvento({ tipo: "evaluacion", aprobado: false, puntaje: 3, problemas: ["inventa"] });
        await new Promise<void>((r) => (soltar = r));
        alEvento({
          tipo: "reemplazo",
          texto: "No encontré estacionamientos.",
          motivo: "regenerada",
        });
        alEvento(fin());
        return { ok: true };
      }),
    });
    render(<PantallaAsistente deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: SUGERENCIAS[0] }));
    expect(await screen.findByText(/Revisando…/)).toBeTruthy();
    soltar();
    expect(await screen.findByText("No encontré estacionamientos.")).toBeTruthy();
    expect(screen.queryByText("Av. Inventada 123.")).toBeNull();
    expect(screen.queryByText(/Revisando…/)).toBeNull();
    expect(screen.getByText("Respuesta revisada y corregida.")).toBeTruthy();
  });

  it("tarjeta de confirmación: nada se guarda hasta confirmar, y confirma con el token y el JWT", async () => {
    const d = deps([
      { tipo: "tool", nombre: "reportar_estado", parametros_resumen: {} },
      {
        tipo: "confirmacion",
        token: "tok-1",
        estacionamiento_id: "e1",
        direccion: "Av. Andrés Bello 2425",
        estado: "ocupado",
      },
      { tipo: "token", texto: "Confírmalo en la pantalla." },
      fin(),
    ]);
    render(<PantallaAsistente deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: SUGERENCIAS[0] }));
    const tarjeta = await screen.findByRole("region", { name: "Confirmar reporte" });
    expect(
      within(tarjeta).getByText(
        "¿Confirmas reportar el estacionamiento de Av. Andrés Bello 2425 como ocupado?",
      ),
    ).toBeTruthy();
    expect(d.decidir).not.toHaveBeenCalled();
    fireEvent.click(within(tarjeta).getByRole("button", { name: "Confirmar" }));
    expect(await within(tarjeta).findByText("Reporte guardado. Gracias por ayudar.")).toBeTruthy();
    expect(d.decidir).toHaveBeenCalledWith({
      sesionId: SESION,
      token: "tok-1",
      decision: "confirmar",
      jwt: "jwt",
    });
  });

  it("una propuesta vencida explica qué hacer y oculta los botones", async () => {
    const d = deps(
      [
        {
          tipo: "confirmacion",
          token: "t",
          estacionamiento_id: "e",
          direccion: null,
          estado: "libre",
        },
        fin(),
      ],
      { decidir: vi.fn(async () => ({ ok: false as const, fallo: "vencida" as const })) },
    );
    render(<PantallaAsistente deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: SUGERENCIAS[0] }));
    const tarjeta = await screen.findByRole("region", { name: "Confirmar reporte" });
    expect(
      within(tarjeta).getByText("¿Confirmas reportar este estacionamiento como libre?"),
    ).toBeTruthy();
    fireEvent.click(within(tarjeta).getByRole("button", { name: "Cancelar" }));
    expect(await within(tarjeta).findByRole("alert")).toBeTruthy();
    expect(within(tarjeta).queryByRole("button")).toBeNull();
  });

  it("si el asistente está caído: error, reintentar y enlace al mapa", async () => {
    const d = deps([
      {
        tipo: "error",
        codigo: "servicio_no_disponible",
        mensaje: "El asistente no está disponible.",
      },
    ]);
    render(<PantallaAsistente deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: SUGERENCIAS[1] }));
    const alerta = await screen.findByRole("alert");
    expect(within(alerta).getByText("El asistente no está disponible.")).toBeTruthy();
    expect(within(alerta).getByRole("link", { name: "Ir al mapa" }).getAttribute("href")).toBe("/");
    fireEvent.click(within(alerta).getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(d.enviar).toHaveBeenCalledTimes(2));
    expect(d.enviar.mock.calls[1]?.[0].mensaje).toBe(SUGERENCIAS[1]);
  });

  it("un 429 explica que hay que esperar, sin enlace al mapa", async () => {
    const d = deps([], {
      enviar: vi.fn(async () => ({ ok: false as const, fallo: "demasiadas_solicitudes" as const })),
    });
    render(<PantallaAsistente deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: SUGERENCIAS[0] }));
    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain("Espera un momento");
    expect(within(alerta).queryByRole("link")).toBeNull();
  });

  it("sin soporte de dictado no muestra el micrófono; con soporte, dicta al campo", async () => {
    const { unmount } = render(<PantallaAsistente deps={deps([])} />);
    expect(screen.queryByRole("button", { name: "Dictar pregunta" })).toBeNull();
    unmount();

    let alTexto: (t: string, f: boolean) => void = () => undefined;
    class Reconocedor {
      lang = "";
      interimResults = false;
      continuous = false;
      onresult: ((e: { results: unknown }) => void) | null = null;
      onerror = null;
      onend: (() => void) | null = null;
      start() {
        alTexto = (t) =>
          this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: true })] });
      }
      stop() {}
    }
    render(<PantallaAsistente deps={deps([], { dictado: () => Reconocedor as never })} />);
    fireEvent.click(screen.getByRole("button", { name: "Dictar pregunta" }));
    expect(screen.getByText(/Escuchando… habla con calma/)).toBeTruthy();
    alTexto("estacionamientos en Ñuñoa", true);
    await waitFor(() =>
      expect((screen.getByLabelText("Tu pregunta") as HTMLTextAreaElement).value).toBe(
        "estacionamientos en Ñuñoa",
      ),
    );
  });

  it("primer dictado: avisa del proveedor de voz; «Prefiero escribir» no dicta", async () => {
    const start = vi.fn();
    class Reconocedor {
      lang = "";
      interimResults = false;
      continuous = false;
      onresult = null;
      onerror = null;
      onend = null;
      start = start;
      stop() {}
    }
    const avisoVoz = { visto: vi.fn(() => false), marcar: vi.fn() };
    render(
      <PantallaAsistente deps={deps([], { dictado: () => Reconocedor as never, avisoVoz })} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Dictar pregunta" }));
    expect(screen.getByText(/puede enviar el audio a su proveedor/)).toBeTruthy();
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Prefiero escribir" }));
    expect(screen.queryByText(/puede enviar el audio/)).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText("Tu pregunta"));
    expect(avisoVoz.marcar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Dictar pregunta" }));
    fireEvent.click(screen.getByRole("button", { name: "Entendido, dictar" }));
    expect(avisoVoz.marcar).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();
    expect(screen.getByText(/Escuchando… habla con calma/)).toBeTruthy();
  });

  it("sin el aviso de ubicación visto no la pide al abrir; el botón la pide y lo marca", async () => {
    const avisoUbicacion = { visto: () => false, marcar: vi.fn() };
    const d = deps([], { avisoUbicacion });
    render(<PantallaAsistente deps={d} />);
    expect(screen.getByText(/Sin tu ubicación/)).toBeTruthy();
    expect(d.ubicar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Usar mi ubicación" }));
    await screen.findByText(/ubicación aproximada \(unos 100 m\)/);
    expect(avisoUbicacion.marcar).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Usar mi ubicación" })).toBeNull();
  });

  it("informa quién procesa los mensajes y enlaza a Privacidad", () => {
    render(<PantallaAsistente deps={deps([])} />);
    expect(screen.getByText(/IA externa \(Anthropic\) y se guardan 24 horas/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Privacidad" }).getAttribute("href")).toBe(
      "/privacidad",
    );
  });

  it("Escuchar lee la respuesta y se puede detener", async () => {
    const detener = vi.fn();
    const d = deps([{ tipo: "token", texto: "Hay dos." }, fin()], { leer: vi.fn(() => detener) });
    render(<PantallaAsistente deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: SUGERENCIAS[0] }));
    fireEvent.click(await screen.findByRole("button", { name: "Escuchar" }));
    expect(d.leer).toHaveBeenCalledWith("Hay dos.", expect.any(Function));
    fireEvent.click(screen.getByRole("button", { name: "Detener lectura" }));
    expect(detener).toHaveBeenCalled();
  });
});
