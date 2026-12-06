import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminRanking from "../components/dashboard/AdminRanking";
import DashboardAluno from "../pages/DashboardAluno";
import Navbar from "../components/Navbar/Navbar";
import { AuthContext } from "../context/auth-context";
import journeyService from "../services/journeyService";
import certificateService from "../services/certificateService";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Ranking administrativo", () => {
  it("mostra participantes e contagens retornados pela API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([
      { userId: "1", name: "Ana", position: 1, achievementsCount: 2, completedCoursesCount: 5, certificatesCount: 5 },
      { userId: "2", name: "Bruno", position: 2, achievementsCount: 1, completedCoursesCount: 2, certificatesCount: 2 },
    ]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("localStorage", { getItem: () => "token-admin" });
    render(<AdminRanking />);
    expect(screen.getByText("Carregando ranking...")).toBeTruthy();
    const row = (await screen.findByText("Ana")).closest("tr")!;
    expect(within(row).getByText("1º")).toBeTruthy();
    expect(within(row).getByText("2")).toBeTruthy();
    expect(screen.getByText("Bruno")).toBeTruthy();
    expect(fetchMock.mock.calls[0][0]).toContain("/admin/ranking");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer token-admin");
  });

  it("informa quando o ranking está vazio ou indisponível", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("[]", { status: 200 }))
      .mockResolvedValueOnce(new Response("", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<AdminRanking />);
    expect(await screen.findByText("Nenhum aluno cadastrado.")).toBeTruthy();
    view.unmount();
    render(<AdminRanking />);
    expect((await screen.findByRole("alert")).textContent).toContain("Não foi possível carregar o ranking");
  });
});

describe("Navegação pública e do aluno", () => {
  it("exibe login e cadastro no menu móvel da página de login", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/login"]}><Navbar user={null} /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(screen.getAllByRole("link", { name: "Login" }).some((link) => link.getAttribute("href") === "/login")).toBe(true);
    expect(screen.getAllByRole("link", { name: "Cadastre-se" }).some((link) => link.getAttribute("href") === "/register")).toBe(true);
  });

  it("não mostra ranking no painel do aluno mesmo por acesso direto à aba", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
    vi.spyOn(journeyService, "listEnrollments").mockResolvedValue([]);
    vi.spyOn(certificateService, "list").mockResolvedValue([]);
    const auth = { user: { id: "a", name: "Ana", email: "a@example.com", role: "aluno" as const }, loading: false, refresh: vi.fn(), logout: vi.fn() };
    render(<AuthContext.Provider value={auth}><MemoryRouter initialEntries={["/dashboard?aba=ranking"]}><DashboardAluno /></MemoryRouter></AuthContext.Provider>);
    expect(screen.queryByRole("tab", { name: "Ranking" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Cursos" }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByText("Você ainda não iniciou nenhum curso.")).toBeTruthy();
  });
});
