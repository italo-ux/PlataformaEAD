import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminCourseImport from "../components/AdminCourseImport";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function jsonFile(value: unknown) {
  const content = JSON.stringify(value);
  const file = new File([content], "cursos.json", { type: "application/json" });
  Object.defineProperty(file, "text", { value: async () => content });
  return file;
}

describe("importação de cursos", () => {
  it("mostra a estrutura e importa somente após confirmação", async () => {
    const data = { cursos: [{ nome: "Excel", modulos: [{ titulo: "Introdução", aulas: [{ titulo: "Primeira aula", tipo: "video", url_video: "https://youtu.be/dQw4w9WgXcQ" }] }] }] };
    vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ cursos: [{ id: "1", nome: "Excel" }] }), { status: 201 }));
    render(<AdminCourseImport />);
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText("Selecionar JSON"), jsonFile(data));
    expect(await screen.findByText("Excel")).toBeTruthy();
    expect(screen.getByText("Introdução")).toBeTruthy();
    expect(screen.getByText(/abra e salve o vídeo/)).toBeTruthy();
    expect(apiFetch).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Importar como rascunho" }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/cursos/importar", expect.objectContaining({ method: "POST", body: JSON.stringify(data) })));
    expect(await screen.findByText(/1 curso\(s\) importado/)).toBeTruthy();
  });

  it("bloqueia arquivos com campos ou tipos não reconhecidos", async () => {
    render(<AdminCourseImport />);
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText("Selecionar JSON"), jsonFile({ cursos: [{ nome: "Curso", modulos: [{ titulo: "Módulo", aulas: [{ titulo: "Anexo", tipo: "pdf", url: "https://example.com/material.pdf" }] }] }] }));
    expect(await screen.findByText(/tipo aceito: video, link ou imagem/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Importar como rascunho" })).toBeNull();
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
