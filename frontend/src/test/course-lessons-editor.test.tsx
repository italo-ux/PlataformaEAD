import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import CourseLessonsEditor from "../components/CourseLessonsEditor";
import CourseView from "../pages/CourseView";
import ProfessorCourseCreatePage from "../pages/ProfessorCourseCreatePage";
import courseService, {
  type Aula,
  type Curso,
} from "../services/courseService";
import journeyService, { type CourseJourney } from "../services/journeyService";
import { AuthProvider } from "../context/AuthContext";
import certificateService from "../services/certificateService";

vi.mock("../components/Navbar/Navbar", () => ({ default: () => null }));
vi.mock("../components/Footer/Footer", () => ({ default: () => null }));
vi.mock("../components/TrackedYoutubePlayer", () => ({
  default: () => <div data-testid="tracked-youtube-player" />,
}));
vi.mock("../components/YoutubeDurationPreview", async () => {
  const { useEffect } = await import("react");
  return { default: ({ videoUrl, onDuration }: { videoUrl: string; onDuration?: (seconds: number) => void }) => {
    useEffect(() => { if (videoUrl === "https://youtu.be/dQw4w9WgXcQ") onDuration?.(600); }, [videoUrl]);
    return <div>Prévia do vídeo</div>;
  } };
});

const courseId = "11111111-1111-4111-8111-111111111111";
const lesson: Aula = {
  id: "22222222-2222-4222-8222-222222222222",
  titulo: "Aula inicial",
  descricao: "Descrição inicial",
  tipo: "video",
  url_video: "https://youtu.be/dQw4w9WgXcQ",
  duracao_minutos: 10,
  duracao_segundos: 600,
  youtube_video_id: "dQw4w9WgXcQ",
  youtube_embeddable: true,
  youtube_validado_em: "2026-09-13T12:00:00.000Z",
  ordem: 1,
  questionario: null,
};
const course: Curso = {
  id: courseId,
  nome: "Curso de testes",
  descricao: null,
  url_foto: null,
  carga_horaria: null,
  categoria: null,
  nivel: null,
  id_instrutor: "professor-owner",
  status: "rascunho",
};

function LocationMarker() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}

beforeEach(() => {
  vi.spyOn(courseService, "listModules").mockResolvedValue([{ id: "module1", titulo: "Módulo 1", ordem: 1 }]);
  const entries = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return entries.size;
    },
    clear: () => entries.clear(),
    getItem: (key) => entries.get(key) ?? null,
    key: (index) => [...entries.keys()][index] ?? null,
    removeItem: (key) => {
      entries.delete(key);
    },
    setItem: (key, value) => {
      entries.set(key, String(value));
    },
  };
  vi.stubGlobal("localStorage", storage);
  localStorage.setItem("token", "jwt-test-token");
  localStorage.setItem(
    "ead.auth.user",
    JSON.stringify({
      id: "professor-1",
      name: "Professor",
      email: "professor@example.com",
      role: "professor",
    }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      const current = JSON.parse(localStorage.getItem("ead.auth.user") ?? "{}");
      return new Response(JSON.stringify(current), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("CourseLessonsEditor", () => {
  it("exibe as aulas agrupadas em módulos que podem ser recolhidos", async () => {
    vi.mocked(courseService.listModules).mockResolvedValue([
      { id: "intro", titulo: "Introdução", ordem: 1 },
      { id: "practice", titulo: "Prática", ordem: 2 },
    ]);
    vi.spyOn(courseService, "listLessons").mockResolvedValue([
      { ...lesson, id_modulo: "intro" },
      { ...lesson, id: "lesson2", titulo: "Exercício", id_modulo: "practice", ordem: 2 },
    ]);
    render(<CourseLessonsEditor courseId={courseId} />);
    expect(within(await screen.findByRole("list", { name: "Aulas de Introdução" })).getByText("Aula inicial")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Aulas de Prática" })).getByText("Exercício")).toBeTruthy();
    const user = userEvent.setup();
    const heading = screen.getByRole("button", { name: /Introdução/ });
    await user.click(heading);
    expect(heading.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("list", { name: "Aulas de Introdução" })).toBeNull();
    expect(screen.getByRole("list", { name: "Aulas de Prática" })).toBeTruthy();
    await user.click(heading);
    expect(screen.getByRole("list", { name: "Aulas de Introdução" })).toBeTruthy();
  });
  it("cria, renomeia e exclui módulos usando controles na página", async () => {
    const first = { id: "module1", titulo: "Módulo 1", ordem: 1 };
    const second = { id: "module2", titulo: "Módulo novo", ordem: 2 };
    const renamed = { ...second, titulo: "Módulo atualizado" };
    vi.mocked(courseService.listModules)
      .mockResolvedValueOnce([first])
      .mockResolvedValueOnce([first, second])
      .mockResolvedValueOnce([first, renamed])
      .mockResolvedValue([first]);
    vi.spyOn(courseService, "listLessons").mockResolvedValue([]);
    const create = vi.spyOn(courseService, "createModule").mockResolvedValue(second);
    const rename = vi.spyOn(courseService, "renameModule").mockResolvedValue(renamed);
    const remove = vi.spyOn(courseService, "deleteModule").mockResolvedValue(undefined);
    render(<CourseLessonsEditor courseId={courseId} />);
    const user = userEvent.setup();
    await screen.findByRole("option", { name: "Módulo 1" });
    await user.click(screen.getByRole("button", { name: "Adicionar módulo" }));
    await user.click(screen.getByRole("button", { name: "Salvar módulo" }));
    expect(screen.getByText("Informe o nome do módulo.")).toBeTruthy();
    await user.type(screen.getByLabelText("Nome do novo módulo"), "Módulo novo{Enter}");
    await waitFor(() => expect(create).toHaveBeenCalledWith(courseId, "Módulo novo"));
    await screen.findByRole("option", { name: "Módulo novo" });
    await user.click(screen.getByRole("button", { name: "Renomear módulo" }));
    const name = screen.getByLabelText("Nome do módulo");
    await user.clear(name);
    await user.type(name, "Módulo atualizado");
    await user.click(screen.getByRole("button", { name: "Salvar módulo" }));
    await waitFor(() => expect(rename).toHaveBeenCalledWith(courseId, "module2", "Módulo atualizado"));
    await screen.findByRole("option", { name: "Módulo atualizado" });
    await user.click(screen.getByRole("button", { name: "Excluir módulo vazio" }));
    expect(remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith(courseId, "module2"));
  });
  it("move uma aula e a exibe apenas no módulo de destino", async () => {
    const groups = [
      { id: "intro", titulo: "Introdução", ordem: 1 },
      { id: "practice", titulo: "Prática", ordem: 2 },
    ];
    vi.mocked(courseService.listModules).mockResolvedValue(groups);
    vi.spyOn(courseService, "listLessons")
      .mockResolvedValueOnce([{ ...lesson, id_modulo: "intro" }])
      .mockResolvedValue([{ ...lesson, id_modulo: "practice" }]);
    const move = vi.spyOn(courseService, "moveToModule").mockResolvedValue(undefined);
    render(<CourseLessonsEditor courseId={courseId} />);
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText("Mover Aula inicial para o módulo"), "practice");
    await screen.findByText("Nenhuma aula neste módulo.");
    expect(move).toHaveBeenCalledWith(courseId, lesson.id, "practice");
    await user.selectOptions(screen.getByLabelText("Módulo", { exact: true }), "practice");
    expect(screen.getByText(lesson.titulo)).toBeTruthy();
  });

  it("limpa erro de PDF ao trocar para questionário", async () => {
    vi.spyOn(courseService, "listLessons").mockResolvedValue([]);
    render(<CourseLessonsEditor courseId={courseId} />);
    await screen.findByText(/Nenhuma aula neste módulo/);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "PDF" }));
    await user.type(screen.getByLabelText("Título da aula"), "Material");
    await user.click(screen.getByRole("button", { name: "Adicionar aula" }));
    expect(await screen.findByText("Anexe um PDF para esta aula.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Questionário" }));
    expect(screen.queryByText("Anexe um PDF para esta aula.")).toBeNull();
  });

  it("anexa um PDF ao criar a aula", async () => {
    const pdfLesson: Aula = {
      ...lesson,
      tipo: "pdf",
      url_video: null,
      duracao_minutos: null,
      duracao_segundos: null,
      youtube_video_id: null,
      youtube_embeddable: null,
      youtube_validado_em: null,
      pdf_anexo: { nome_arquivo: "material.pdf", tamanho_bytes: 25 },
    };
    vi.spyOn(courseService, "listLessons")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([pdfLesson]);
    const createLesson = vi.spyOn(courseService, "createLesson").mockResolvedValue(pdfLesson);
    render(<CourseLessonsEditor courseId={courseId} />);
    await screen.findByText(/Nenhuma aula neste módulo/);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "PDF" }));
    await user.type(screen.getByLabelText("Título da aula"), "Leia o material");
    const contents = "%PDF-1.4\n%%EOF\n";
    await user.upload(screen.getByLabelText("Anexar PDF"), new File([contents], "material.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Adicionar aula" }));
    await waitFor(() => expect(createLesson).toHaveBeenCalledWith(courseId, {
        id_modulo: "module1",
      titulo: "Leia o material",
      descricao: "",
      tipo: "pdf",
      pdf_arquivo: { nome_arquivo: "material.pdf", dados_base64: btoa(contents) },
    }));
    expect(await screen.findByText("Aula adicionada com sucesso.")).toBeTruthy();
  });

  it("creates a lesson and refreshes the ordered list", async () => {
    vi.spyOn(courseService, "listLessons")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([lesson]);
    const createLesson = vi
      .spyOn(courseService, "createLesson")
      .mockResolvedValue(lesson);
    render(<CourseLessonsEditor courseId={courseId} />);
    await screen.findByText(/Nenhuma aula neste módulo/);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Título da aula"), lesson.titulo);
    await user.type(
      screen.getByLabelText("URL do vídeo no YouTube"),
      lesson.url_video!,
    );
    const duration = screen.getByLabelText("Duração do vídeo (MM:SS)") as HTMLInputElement;
    await waitFor(() => expect(duration.value).toBe("10:00"));
    expect(duration.readOnly).toBe(true);
    await user.type(
      screen.getByLabelText("Descrição da aula"),
      lesson.descricao!,
    );
    await user.click(screen.getByRole("button", { name: "Adicionar aula" }));

    await waitFor(() =>
      expect(createLesson).toHaveBeenCalledWith(courseId, {
        id_modulo: "module1",
        titulo: lesson.titulo,
        descricao: lesson.descricao,
        tipo: "video",
        url_video: lesson.url_video,
        duracao_segundos: lesson.duracao_segundos,
      }),
    );
    expect(
      await screen.findByText("Aula adicionada com sucesso."),
    ).toBeTruthy();
    expect(screen.getByText(lesson.titulo)).toBeTruthy();
  });

  it("não salva vídeo sem duração automática e limpa a duração ao trocar o link", async () => {
    vi.spyOn(courseService, "listLessons").mockResolvedValue([]);
    const create = vi.spyOn(courseService, "createLesson");
    render(<CourseLessonsEditor courseId={courseId} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Título da aula"), "Aula de teste");
    const url = screen.getByLabelText("URL do vídeo no YouTube");
    await user.type(url, lesson.url_video!);
    const duration = screen.getByLabelText("Duração do vídeo (MM:SS)") as HTMLInputElement;
    await waitFor(() => expect(duration.value).toBe("10:00"));
    await user.clear(url);
    await user.type(url, "https://youtu.be/abcdefghijk");
    expect(duration.value).toBe("");
    await user.click(screen.getByRole("button", { name: "Adicionar aula" }));
    expect(await screen.findByText(/A duração ainda não foi obtida/)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("edits and deletes an existing lesson", async () => {
    const updatedLesson = { ...lesson, titulo: "Aula atualizada" };
    vi.spyOn(courseService, "listLessons")
      .mockResolvedValueOnce([lesson])
      .mockResolvedValueOnce([updatedLesson])
      .mockResolvedValueOnce([]);
    const updateLesson = vi
      .spyOn(courseService, "updateLesson")
      .mockResolvedValue(updatedLesson);
    const deleteLesson = vi
      .spyOn(courseService, "deleteLesson")
      .mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<CourseLessonsEditor courseId={courseId} />);

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: `Editar ${lesson.titulo}` }),
    );
    const title = screen.getByLabelText("Título da aula");
    await user.clear(title);
    await user.type(title, updatedLesson.titulo);
    await user.click(screen.getByRole("button", { name: "Salvar aula" }));
    await waitFor(() =>
      expect(updateLesson).toHaveBeenCalledWith(
        courseId,
        lesson.id,
        expect.objectContaining({ titulo: updatedLesson.titulo }),
      ),
    );

    await user.click(
      await screen.findByRole("button", {
        name: `Excluir ${updatedLesson.titulo}`,
      }),
    );
    await waitFor(() =>
      expect(deleteLesson).toHaveBeenCalledWith(courseId, lesson.id),
    );
    expect(await screen.findByText("Aula excluída com sucesso.")).toBeTruthy();
  });

  it("keeps the form available and shows mutation errors", async () => {
    vi.spyOn(courseService, "listLessons").mockResolvedValue([]);
    vi.spyOn(courseService, "createLesson").mockRejectedValue(
      new Error("Falha ao salvar aula."),
    );
    render(<CourseLessonsEditor courseId={courseId} />);
    await screen.findByText(/Nenhuma aula neste módulo/);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Título da aula"), lesson.titulo);
    await user.type(
      screen.getByLabelText("URL do vídeo no YouTube"),
      lesson.url_video!,
    );
    await waitFor(() => expect((screen.getByLabelText("Duração do vídeo (MM:SS)") as HTMLInputElement).value).toBe("10:00"));
    await user.click(screen.getByRole("button", { name: "Adicionar aula" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Falha ao salvar aula.",
    );
    expect(
      (screen.getByLabelText("Título da aula") as HTMLInputElement).value,
    ).toBe(lesson.titulo);
  });

  it("reorders registered lessons by dragging them", async () => {
    const secondLesson: Aula = {
      ...lesson,
      id: "33333333-3333-4333-8333-333333333333",
      titulo: "Aula final",
      ordem: 2,
    };
    const reordered = [
      { ...secondLesson, ordem: 1 },
      { ...lesson, ordem: 2 },
    ];
    vi.spyOn(courseService, "listLessons").mockResolvedValue([
      lesson,
      secondLesson,
    ]);
    const reorderLessons = vi
      .spyOn(courseService, "reorderLessons")
      .mockResolvedValue(reordered);
    render(<CourseLessonsEditor courseId={courseId} />);

    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Ordenar" }));
    const first = screen.getByText(lesson.titulo).closest("li")!;
    const second = screen.getByText(secondLesson.titulo).closest("li")!;
    const dataTransfer = { effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(second, { dataTransfer });
    fireEvent.dragOver(first, { dataTransfer });
    fireEvent.drop(first, { dataTransfer });

    await waitFor(() =>
      expect(reorderLessons).toHaveBeenCalledWith(courseId, [
        secondLesson.id,
        lesson.id,
      ]),
    );
    expect(await screen.findByText("Ordem das aulas atualizada.")).toBeTruthy();
  });

  it("allows only the URL of an unavailable published video to be repaired", async () => {
    const unavailableLesson = { ...lesson, youtube_embeddable: false };
    const repairedLesson = {
      ...unavailableLesson,
      url_video: "https://youtu.be/abcdefghijk",
      youtube_video_id: "abcdefghijk",
      youtube_embeddable: true,
    };
    vi.spyOn(courseService, "listLessons")
      .mockResolvedValueOnce([unavailableLesson])
      .mockResolvedValueOnce([repairedLesson]);
    const repairLessonVideo = vi
      .spyOn(courseService, "repairLessonVideo")
      .mockResolvedValue(repairedLesson);
    const onVideoRepaired = vi.fn();

    render(
      <CourseLessonsEditor
        courseId={courseId}
        mode="repair"
        unavailableLessonIds={[lesson.id]}
        onVideoRepaired={onVideoRepaired}
      />,
    );

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Corrigir URL" }),
    );
    expect(screen.queryByLabelText("Título da aula")).toBeNull();
    expect(screen.queryByRole("button", { name: /Excluir/ })).toBeNull();
    const url = screen.getByLabelText("Nova URL do vídeo no YouTube");
    await user.clear(url);
    await user.type(url, repairedLesson.url_video!);
    await user.click(
      screen.getByRole("button", { name: "Validar e salvar URL" }),
    );

    await waitFor(() =>
      expect(repairLessonVideo).toHaveBeenCalledWith(
        courseId,
        lesson.id,
        repairedLesson.url_video,
      ),
    );
    expect(onVideoRepaired).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Vídeo validado e atualizado com sucesso."),
    ).toBeTruthy();
  });
});

describe("ProfessorCourseCreatePage", () => {
  it("configura certificado e público nas respectivas etapas e salva as escolhas antes de publicar", async () => {
    vi.spyOn(courseService, "getCourse").mockResolvedValue({ ...course, carga_horaria: 2 });
    vi.spyOn(courseService, "listLessons").mockResolvedValue([]);
    vi.spyOn(certificateService, "listTemplates").mockResolvedValue([{
      id: "modelo-1", name: "Modelo de teste", eyebrow: "", title: "", body: "",
      signature: "", primaryColor: "", accentColor: "", isDefault: false, logos: [], signatures: [],
    }]);
    const update = vi.spyOn(courseService, "updateCourse").mockResolvedValue(course);
    const publish = vi.spyOn(courseService, "publishCourse").mockResolvedValue({ ...course, status: "publicado" });
    render(
      <MemoryRouter initialEntries={[`/courses/${courseId}/editar`]}>
        <Routes><Route path="/courses/:courseId/editar" element={<ProfessorCourseCreatePage />} /><Route path="/courses" element={<LocationMarker />} /></Routes>
      </MemoryRouter>,
    );
    const user = userEvent.setup();
    await screen.findByLabelText("Nome do curso");
    expect(screen.queryByLabelText("Modelo de certificado")).toBeNull();
    expect(screen.queryByLabelText("Público do curso")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Próxima etapa: certificado/ }));
    expect((await screen.findByRole("radio", { name: "Usar padrão da plataforma" }) as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole("radio", { name: "Modelo de teste" }));
    await user.click(screen.getByRole("button", { name: "Salvar certificado" }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(courseId, { certificado_id: "modelo-1" }));
    expect(await screen.findByLabelText("Público do curso")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Próxima etapa: público/ })).toBeNull();
    await user.selectOptions(screen.getByLabelText("Público do curso"), "funcionarios");
    await user.click(screen.getByRole("button", { name: "Salvar público" }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(courseId, { publico_alvo: "funcionarios" }));
    await user.click(screen.getByRole("button", { name: "Publicar curso" }));
    await waitFor(() => expect(publish).toHaveBeenCalledWith(courseId));
    expect(update).toHaveBeenLastCalledWith(courseId, { certificado_id: "modelo-1", publico_alvo: "funcionarios" });
    expect(await screen.findByRole("dialog", { name: "Curso publicado!" })).toBeTruthy();
    expect(screen.getByText("Curso publicado e disponível para matrícula.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByText("/courses")).toBeTruthy();
  });

  it("não apresenta conclusão quando a publicação falha", async () => {
    vi.spyOn(courseService, "getCourse").mockResolvedValue({ ...course, carga_horaria: 2 });
    vi.spyOn(courseService, "listLessons").mockResolvedValue([]);
    vi.spyOn(courseService, "updateCourse").mockResolvedValue(course);
    vi.spyOn(courseService, "publishCourse").mockRejectedValue(new Error("Adicione uma aula antes de publicar."));
    render(<MemoryRouter initialEntries={[`/courses/${courseId}/editar`]}><Routes><Route path="/courses/:courseId/editar" element={<ProfessorCourseCreatePage />} /></Routes></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Publicar curso" }));
    expect(await screen.findByText("Adicione uma aula antes de publicar.")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Curso publicado!" })).toBeNull();
  });
  it("does not open the editor for another professor's draft", async () => {
    vi.spyOn(courseService, "getCourse").mockRejectedValue(
      new Error("Curso não encontrado"),
    );
    vi.spyOn(courseService, "listLessons").mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={[`/courses/${courseId}/editar`]}>
        <Routes>
          <Route
            path="/courses/:courseId/editar"
            element={<ProfessorCourseCreatePage />}
          />
          <Route path="*" element={<LocationMarker />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Curso não encontrado")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Salvar alterações" })).toBeNull();
  });

  it("keeps a newly created course in the lesson-management flow", async () => {
    vi.spyOn(courseService, "createCourse").mockResolvedValue(course);
    render(
      <MemoryRouter initialEntries={["/professor/cursos/novo"]}>
        <Routes>
          <Route
            path="/professor/cursos/novo"
            element={<ProfessorCourseCreatePage />}
          />
          <Route path="*" element={<LocationMarker />} />
        </Routes>
      </MemoryRouter>,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nome do curso"), course.nome);
    expect(screen.queryByLabelText("Nível")).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Nome da categoria" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Adicionar categoria" }));
    await user.type(screen.getByRole("textbox", { name: "Nome da categoria" }), "Tecnologia{Enter}");
    await user.click(screen.getByRole("button", { name: "Adicionar categoria" }));
    await user.type(screen.getByRole("textbox", { name: "Nome da categoria" }), "tecnologia{Enter}");
    expect(screen.getByText("Esta categoria já foi adicionada.")).toBeTruthy();
    await user.clear(screen.getByRole("textbox", { name: "Nome da categoria" }));
    await user.type(screen.getByRole("textbox", { name: "Nome da categoria" }), "Educação{Enter}");
    await user.click(screen.getByRole("button", { name: "Remover categoria Tecnologia" }));
    await user.click(screen.getByRole("button", { name: "Salvar curso" }));
    await waitFor(() =>
      expect(courseService.createCourse).toHaveBeenCalledWith({
        nome: course.nome,
        disponibilidade_dias: null,
        publico_alvo: "geral",
        certificado_id: null,
        categoria: "Educação",
      }),
    );
    expect(
      await screen.findByText(`/courses/${courseId}/editar?created=1`),
    ).toBeTruthy();
  });

  it("locks a published course, repairs its unavailable video and returns to read-only mode", async () => {
    const unavailableLesson = { ...lesson, youtube_embeddable: false };
    const unavailableCourse: Curso = {
      ...course,
      status: "publicado",
      conteudo_indisponivel: true,
      status_conteudo: "indisponivel",
      videos_indisponiveis: [
        { id: unavailableLesson.id, titulo: unavailableLesson.titulo },
      ],
    };
    const recoveredCourse: Curso = {
      ...unavailableCourse,
      conteudo_indisponivel: false,
      status_conteudo: "disponivel",
      videos_indisponiveis: [],
    };
    const repairedLesson = {
      ...unavailableLesson,
      url_video: "https://youtu.be/abcdefghijk",
      youtube_video_id: "abcdefghijk",
      youtube_embeddable: true,
    };
    vi.spyOn(courseService, "getCourse")
      .mockResolvedValueOnce(unavailableCourse)
      .mockResolvedValueOnce(recoveredCourse);
    vi.spyOn(courseService, "listLessons")
      .mockResolvedValueOnce([unavailableLesson])
      .mockResolvedValueOnce([repairedLesson]);
    vi.spyOn(courseService, "repairLessonVideo").mockResolvedValue(
      repairedLesson,
    );

    render(
      <MemoryRouter initialEntries={[`/courses/${courseId}/editar`]}>
        <Routes>
          <Route
            path="/courses/:courseId/editar"
            element={<ProfessorCourseCreatePage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    const nameField = (await screen.findByLabelText(
      "Nome do curso",
    )) as HTMLInputElement;
    expect(nameField.matches(":disabled")).toBe(true);
    expect(screen.queryByRole("checkbox", { name: /Ambiente de teste/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Salvar alterações" }),
    ).toBeNull();

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Corrigir URL" }),
    );
    const url = screen.getByLabelText("Nova URL do vídeo no YouTube");
    await user.clear(url);
    await user.type(url, repairedLesson.url_video!);
    await user.click(
      screen.getByRole("button", { name: "Validar e salvar URL" }),
    );

    expect(
      await screen.findByText(
        "Vídeos validados. O curso voltou a ficar disponível para os alunos e está bloqueado para edição.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Este curso está publicado, disponível para os alunos e bloqueado para edição.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Corrigir URL" })).toBeNull();
  });
});

describe("CourseView", () => {
  const previewJourney: CourseJourney = {
    curso: course,
    modo: "preview",
    matricula: null,
    aulas: [
      {
        ...lesson,
        descricao: lesson.descricao,
        questionario: null,
        status: "disponivel",
        percentual: 0,
        posicao_segundos: 0,
      },
    ],
  };

  it("não oferece exclusão de curso publicado ao proprietário", async () => {
    localStorage.setItem(
      "ead.auth.user",
      JSON.stringify({
        id: "professor-owner",
        name: "Professor",
        email: "professor@example.com",
        role: "professor",
      }),
    );
    vi.spyOn(journeyService, "getJourney").mockResolvedValue({
      ...previewJourney,
      curso: { ...course, status: "publicado" },
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[`/courses/${courseId}`]}>
          <Routes>
            <Route path="/courses/:courseId" element={<CourseView />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole("button", { name: "Gerenciar" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();
  });

  it("exibe estado vazio correto para curso sem aulas", async () => {
    vi.spyOn(journeyService, "getJourney").mockResolvedValue({
      ...previewJourney,
      aulas: [],
    });
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[`/courses/${courseId}`]}>
          <Routes>
            <Route path="/courses/:courseId" element={<CourseView />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("Este curso ainda não possui aulas.")).toBeTruthy();
    expect(screen.queryByText("O vídeo desta aula está indisponível.")).toBeNull();
  });

  it("creates the real enrollment and releases the first lesson", async () => {
    localStorage.setItem(
      "ead.auth.user",
      JSON.stringify({
        id: "student-1",
        name: "Aluno",
        email: "aluno@example.com",
        role: "aluno",
      }),
    );
    const beforeEnrollment: CourseJourney = {
      ...previewJourney,
      modo: "aluno",
      aulas: [{ ...previewJourney.aulas[0], url_video: null }],
    };
    const afterEnrollment: CourseJourney = {
      ...previewJourney,
      modo: "aluno",
      matricula: {
        id: "enrollment-1",
        progresso: 0,
        conclusao: false,
        concluido_em: null,
        ultima_aula_id: lesson.id,
        segundos_estudados: 0,
      },
    };
    vi.spyOn(journeyService, "getJourney").mockResolvedValue(beforeEnrollment);
    const enroll = vi
      .spyOn(journeyService, "enroll")
      .mockResolvedValue(afterEnrollment);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[`/courses/${courseId}`]}>
          <Routes>
            <Route path="/courses/:courseId" element={<CourseView />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Matricule-se" }),
    );
    await waitFor(() => expect(enroll).toHaveBeenCalledWith(courseId));
    expect(await screen.findByTestId("tracked-youtube-player")).toBeTruthy();
  });

  it("hides management actions from a professor on another instructor's course", async () => {
    vi.spyOn(journeyService, "getJourney").mockResolvedValue(previewJourney);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[`/courses/${courseId}`]}>
          <Routes>
            <Route path="/courses/:courseId" element={<CourseView />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText(course.nome)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Gerenciar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();
  });
});
