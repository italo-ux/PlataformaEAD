import { apiFetch } from "./api";

export interface Curso {
  id: string;
  nome: string;
  descricao: string | null;
  url_foto: string | null;
  carga_horaria: number | null;
  categoria: string | null;
  nivel: string | null;
  ambiente_teste: boolean;
  id_instrutor: string;
  status: "rascunho" | "publicado" | "arquivado";
  certificado_id?: string | null;
  publicado_em?: string | null;
  conteudo_indisponivel?: boolean;
  validacao_pendente?: boolean;
  status_conteudo?: "disponivel" | "indisponivel" | "validacao_pendente";
  videos_indisponiveis?: Array<{ id: string; titulo: string }>;
  publico_alvo?: string | null;
}

export interface CursoInput {
  nome?: string;
  descricao?: string;
  url_foto?: string;
  carga_horaria?: number;
  categoria?: string;
  ambiente_teste?: boolean;
  certificado_id?: string; 
  publico_alvo?: string;
}

export interface Aula {
  id: string;
  titulo: string;
  descricao: string | null;
  tipo: AulaTipo;
  url_video: string | null;
  duracao_minutos: number | null;
  duracao_segundos: number | null;
  youtube_video_id: string | null;
  youtube_embeddable: boolean | null;
  youtube_validado_em: string | null;
  ordem: number;
  questionario: Questionario | null;
  pdf_anexo?: { nome_arquivo: string; tamanho_bytes: number } | null;
}

export type AulaTipo = "video" | "pdf" | "link" | "imagem" | "questionario";

export interface AlternativaQuestionario {
  id?: string;
  texto: string;
  ordem?: number;
  correta: boolean;
}

export interface PerguntaQuestionario {
  id?: string;
  enunciado: string;
  ordem?: number;
  pontos: number;
  alternativas: AlternativaQuestionario[];
}

export interface Questionario {
  id?: string;
  nota_minima: number;
  max_tentativas: number | null;
  pontos_base?: number;
  perguntas: PerguntaQuestionario[];
}

export interface AulaInput {
  titulo: string;
  descricao?: string | null;
  tipo: AulaTipo;
  url_video?: string | null;
  duracao_segundos?: number | null;
  questionario?: Questionario | null;
  pdf_arquivo?: {
    nome_arquivo: string;
    dados_base64: string;
  } | null;
}

function getErrorMessage(data: unknown, fallback: string) {
  if (!data || typeof data !== "object" || !("message" in data)) return fallback;
  const message = (data as { message?: unknown }).message;
  return Array.isArray(message) ? message.join(" ") : typeof message === "string" ? message : fallback;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, options);

  if (!response.ok) {
    let data: unknown;
    try { data = await response.json(); } catch { data = null; }
    throw new Error(getErrorMessage(data, "Não foi possível concluir a operação."));
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const courseService = {
  listCourses: () =>
    request<Curso[]>("/cursos"),
  getCourse: (id: string) =>
    request<Curso>(`/cursos/${id}`),
  createCourse: (curso: CursoInput) =>
    request<Curso>("/cursos", { method: "POST", body: JSON.stringify(curso) }),
  updateCourse: (id: string, curso: Partial<CursoInput>) =>
    request<Curso>(`/cursos/${id}`, { method: "PATCH", body: JSON.stringify(curso) }),
  deleteCourse: (id: string) =>
    request<void>(`/cursos/${id}`, { method: "DELETE" }),
  publishCourse: (id: string) =>
    request<Curso>(`/cursos/${id}/publicar`, { method: "POST" }),
  archiveCourse: (id: string) =>
    request<Curso>(`/cursos/${id}/arquivar`, { method: "PATCH" }),
  unarchiveCourse: (id: string) =>
    request<Curso>(`/cursos/${id}/reativar`, { method: "PATCH" }),
  listLessons: (courseId: string) =>
    request<Aula[]>(`/cursos/${courseId}/aulas`),
  createLesson: (courseId: string, aula: AulaInput) =>
    request<Aula>(`/cursos/${courseId}/aulas`, {
      method: "POST",
      body: JSON.stringify(aula),
    }),
  updateLesson: (courseId: string, lessonId: string, aula: Partial<AulaInput>) =>
    request<Aula>(`/cursos/${courseId}/aulas/${lessonId}`, {
      method: "PATCH",
      body: JSON.stringify(aula),
    }),
  repairLessonVideo: (courseId: string, lessonId: string, urlVideo: string) =>
    request<Aula>(`/cursos/${courseId}/aulas/${lessonId}/reparar-video`, {
      method: "PATCH",
      body: JSON.stringify({ url_video: urlVideo }),
    }),
  deleteLesson: (courseId: string, lessonId: string) =>
    request<void>(`/cursos/${courseId}/aulas/${lessonId}`, {
      method: "DELETE",
    }),
  reorderLessons: (courseId: string, lessonIds: string[]) =>
    request<Aula[]>(`/cursos/${courseId}/aulas/ordem`, {
      method: "PATCH",
      body: JSON.stringify({ aula_ids: lessonIds }),
    }),
};

export default courseService;