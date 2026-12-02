import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Clock3,
  Settings,
  PlayCircle,
  HelpCircle,
  LockKeyhole,
  AlertTriangle,
  FileText,
} from "lucide-react";
import Navbar from "../components/Navbar/Navbar";
import Footer from "../components/Footer/Footer";
import TrackedYoutubePlayer from "../components/TrackedYoutubePlayer";
import QuizLesson from "../components/QuizLesson";
import PdfLesson from "../components/PdfLesson";
import journeyService, {
  type CourseJourney,
  type JourneyLesson,
  type PlaybackUpdate,
} from "../services/journeyService";
import { useAuth } from "../context/auth-context";
import { formatDigitalDuration } from "../utils/duration";

export default function CourseView() {
  const navigate = useNavigate();
  const { courseId } = useParams();
  const { user } = useAuth();

  const [journey, setJourney] = useState<CourseJourney | null>(null);
  const [currentLessonId, setCurrentLessonId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const playerSectionRef = useRef<HTMLDivElement>(null);

  const loadJourney = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    try {
      const result = await journeyService.getJourney(courseId);
      setJourney(result);
      setCurrentLessonId(
        result.matricula?.ultima_aula_id ??
          result.aulas.find((lesson) => lesson.status !== "bloqueada")?.id ??
          result.aulas[0]?.id ??
          null,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível carregar o curso.",
      );
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void loadJourney();
  }, [loadJourney]);

  const currentLesson = useMemo(
    () =>
      journey?.aulas.find((lesson) => lesson.id === currentLessonId) ??
      journey?.aulas.find((lesson) => lesson.status !== "bloqueada") ??
      journey?.aulas[0],
    [currentLessonId, journey],
  );

  const course = journey?.curso;
  const canManage =
    user?.role === "admin" ||
    (user?.role === "professor" &&
      String(course?.id_instrutor) === String(user.id));
  const completedLessons =
    journey?.aulas.filter((lesson) => lesson.status === "concluida").length ?? 0;

  // Permite ações de aluno/estudante tanto para a role "aluno" quanto para "funcionario"
  const isStudentRole = user?.role === "aluno" || user?.role === "funcionario";

  const startCourse = async () => {
    if (!courseId) return;
    setStarting(true);
    setError("");
    try {
      const result = await journeyService.enroll(courseId);
      setJourney(result);
      window.dispatchEvent(new Event("ead.sidebar.refresh"));
      const first =
        result.aulas.find((lesson) => lesson.status === "disponivel") ??
        result.aulas[0];
      setCurrentLessonId(first?.id ?? null);
      playerSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível iniciar o curso.",
      );
    } finally {
      setStarting(false);
    }
  };

  const applyPlaybackUpdate = (
    lesson: JourneyLesson,
    update: PlaybackUpdate,
  ) => {
    setJourney((current) => {
      if (!current) return current;
      return {
        ...current,
        matricula: current.matricula
          ? {
              ...current.matricula,
              progresso: update.matricula.progresso,
              conclusao: update.matricula.conclusao,
              ultima_aula_id: update.proxima_aula_id,
            }
          : null,
        aulas: current.aulas.map((item) =>
          item.id === lesson.id
            ? {
                ...item,
                percentual: update.aula.percentual,
                posicao_segundos: update.aula.posicao_segundos,
                status: update.aula.concluida ? "concluida" : item.status,
              }
            : item,
        ),
      };
    });
    if (update.aula.concluida || update.matricula.conclusao) {
      window.dispatchEvent(new Event("ead.sidebar.refresh"));
      void loadJourney();
    }
  };

  const handleVideoError = (lesson: JourneyLesson, message: string) => {
    setError(message);
    if (!courseId) return;
    void journeyService
      .validateVideo(courseId, lesson.id)
      .then((validation) => {
        if (validation.disponivel) return;
        if (isStudentRole) {
          navigate("/courses", { replace: true });
          return;
        }
        void loadJourney();
      })
      .catch(() => {});
  };

  if (!courseId) {
    return <div className="p-8 font-bold text-red-600">ID do curso não especificado.</div>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#edf2f8] text-slate-900">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
        <button
          type="button"
          onClick={() => navigate("/courses")}
          className="mb-5 inline-flex items-center gap-2 rounded-lg px-1 py-2 text-sm font-semibold text-slate-600 transition hover:text-blue-600"
        >
          <ArrowLeft size={17} /> Voltar para cursos
        </button>

        {loading && (
          <div className="rounded-3xl border border-slate-200 bg-white py-16 text-center text-slate-600 shadow-sm">
            Carregando jornada do curso...
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 font-semibold text-red-700"
          >
            {error}
          </div>
        )}

        {course && journey && (
          <div className="space-y-6" ref={playerSectionRef}>
            {journey.modo === "preview" && course.conteudo_indisponivel && (
              <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950" role="alert">
                <AlertTriangle className="mt-0.5 shrink-0" size={22} />
                <div>
                  <p className="font-black">Curso indisponível para alunos</p>
                  <p className="mt-1 text-sm">
                    {course.validacao_pendente
                      ? "A validação de um ou mais vídeos está pendente."
                      : "Um ou mais vídeos foram removidos ou deixaram de permitir incorporação."}
                  </p>
                </div>
              </div>
            )}

            {/* Cabeçalho principal / Player Interativo na Mesma Tela */}
            <section className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-xl shadow-slate-300/50">
              <div className="grid lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,0.92fr)]">
                {/* Área do Player Dinâmico (Vídeo, Quiz, PDF ou Bloqueio) */}
                <div className={`relative min-h-[260px] overflow-hidden ${currentLesson?.tipo === "questionario" ? "bg-white" : "bg-[#0f172a]"} sm:min-h-[340px] lg:min-h-[410px] flex flex-col justify-center`}>
                  {!journey.matricula && isStudentRole ? (
                    <div className="flex aspect-video items-center justify-center px-8 text-center text-white">
                      <div>
                        <LockKeyhole className="mx-auto text-blue-300" size={42} />
                        <p className="mt-4 font-bold">
                          Inicie o curso para liberar a primeira aula.
                        </p>
                        <button
                          type="button"
                          onClick={startCourse}
                          disabled={starting || journey.aulas.length === 0}
                          className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#5dce73] px-5 py-2.5 font-black text-white hover:bg-[#4fbd65]"
                        >
                          {starting ? "Processando..." : "Matricule-se agora"}
                        </button>
                      </div>
                    </div>
                  ) : currentLesson?.status === "bloqueada" ? (
                    <div className="flex aspect-video flex-col items-center justify-center px-8 text-center text-white">
                      <LockKeyhole size={42} className="text-blue-300" />
                      <p className="mt-4 font-bold">
                        Conclua a aula anterior para desbloquear esta.
                      </p>
                    </div>
                  ) : currentLesson?.tipo === "questionario" ? (
                    <QuizLesson
                      courseId={course.id}
                      lesson={currentLesson}
                      isStudent={isStudentRole && journey.modo === "aluno"}
                      canSubmit={
                        isStudentRole &&
                        journey.modo === "aluno" &&
                        currentLesson.status !== "concluida"
                      }
                      onCompleted={() => void loadJourney()}
                    />
                  ) : currentLesson?.tipo === "pdf" ? (
                    <PdfLesson
                      key={currentLesson.id}
                      courseId={course.id}
                      lessonId={currentLesson.id}
                      filename={currentLesson.pdf_nome_arquivo ?? "aula.pdf"}
                      canComplete={
                        isStudentRole &&
                        journey.modo === "aluno" &&
                        currentLesson.status !== "concluida"
                      }
                      onCompleted={() => void loadJourney()}
                    />
                  ) : currentLesson?.url_video ? (
                    <TrackedYoutubePlayer
                      key={currentLesson.id}
                      videoUrl={currentLesson.url_video}
                      title={currentLesson.titulo}
                      resumeAt={currentLesson.posicao_segundos}
                      completed={
                        currentLesson.status === "concluida" ||
                        journey.modo === "preview"
                      }
                      onStart={(position) =>
                        journeyService.startPlayback(
                          course.id,
                          currentLesson.id,
                          position,
                        )
                      }
                      onHeartbeat={(sessionId, input) =>
                        journeyService.heartbeat(
                          course.id,
                          currentLesson.id,
                          sessionId,
                          input,
                        )
                      }
                      onEnd={(sessionId, input) =>
                        journeyService.endPlayback(
                          course.id,
                          currentLesson.id,
                          sessionId,
                          input,
                        )
                      }
                      onUpdate={(update) =>
                        applyPlaybackUpdate(currentLesson, update)
                      }
                      onError={(message) =>
                        handleVideoError(currentLesson, message)
                      }
                    />
                  ) : (
                    <div className="flex aspect-video items-center justify-center px-8 text-center text-white">
                      O conteúdo desta aula está indisponível.
                    </div>
                  )}
                </div>

                {/* Informações Gerais do Curso / Lado Direito */}
                <div className="flex flex-col p-6 sm:p-8 lg:p-10 justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {course.categoria && (
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-blue-700 ring-1 ring-blue-100">
                          {course.categoria}
                        </span>
                      )}
                      {course.status === "rascunho" && (
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                          Rascunho
                        </span>
                      )}
                    </div>

                    <h1 className="mt-4 text-2xl font-black leading-tight tracking-tight text-[#172033] sm:text-3xl">
                      {course.nome}
                    </h1>
                    <p className="mt-3 text-sm leading-6 text-slate-600 line-clamp-3">
                      {course.descricao ?? "Sem descrição disponível."}
                    </p>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-2">
                    {canManage && (
                      <Link
                        to={`/courses/${courseId}/editar`}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-blue-700"
                      >
                        <Settings size={16} /> Gerenciar curso
                      </Link>
                    )}
                  </div>

                  <div className="mt-6 grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-3">
                    <div className="flex items-center gap-3">
                      <span className="rounded-xl bg-blue-50 p-2 text-blue-700">
                        <Clock3 size={16} />
                      </span>
                      <span>
                        <span className="block text-[11px] font-semibold text-slate-400">
                          Carga horária
                        </span>
                        <span className="text-xs font-black text-[#25304a]">
                          {course.carga_horaria ? `${course.carga_horaria}h` : "N/I"}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-xl bg-blue-50 p-2 text-blue-700">
                        <BookOpen size={16} />
                      </span>
                      <span>
                        <span className="block text-[11px] font-semibold text-slate-400">
                          Aulas
                        </span>
                        <span className="text-xs font-black text-[#25304a]">
                          {journey.aulas.length}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-xl bg-blue-50 p-2 text-blue-700">
                        <Clock3 size={16} />
                      </span>
                      <span>
                        <span className="block text-[11px] font-semibold text-slate-400">
                          Concluídas
                        </span>
                        <span className="text-xs font-black text-[#25304a]">
                          {completedLessons}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Conteúdo da Aula Ativa e Lista Lateral */}
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_370px]">
              <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/60 sm:p-8">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black text-[#25304a]">
                    {currentLesson ? currentLesson.titulo : "Conteúdo da aula"}
                  </h2>
                  {currentLesson && (
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                      {Math.round(currentLesson.percentual)}% concluído
                    </span>
                  )}
                </div>
                <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-slate-700">
                  {currentLesson?.descricao ||
                    course.descricao ||
                    "Nenhuma descrição disponível."}
                </p>
              </article>

              <aside className="sticky top-24 overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-lg shadow-slate-200/60">
                <div className="bg-[#172033] px-5 py-5 text-white">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-300">
                        Programa
                      </p>
                      <h2 className="mt-1 text-lg font-black">Conteúdo do curso</h2>
                    </div>
                    <span className="rounded-full bg-blue-900/60 px-3 py-1 text-xs font-bold text-blue-200">
                      {journey.aulas.length} aulas
                    </span>
                  </div>
                </div>

                <div className="p-4">
                  {journey.aulas.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      Este curso ainda não possui aulas cadastradas.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {journey.aulas.map((lesson) => {
                        const isSelected = currentLesson?.id === lesson.id;
                        const isLocked = lesson.status === "bloqueada";

                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => {
                              if (!isLocked) setCurrentLessonId(lesson.id);
                            }}
                            disabled={isLocked}
                            className={`w-full flex items-center justify-between gap-3 rounded-xl p-3 transition text-left group ${
                              isSelected
                                ? "bg-blue-50 ring-1 ring-blue-200"
                                : isLocked
                                ? "opacity-50 cursor-not-allowed bg-slate-50"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition ${
                                  isSelected
                                    ? "bg-blue-600 text-white"
                                    : isLocked
                                    ? "bg-slate-200 text-slate-400"
                                    : "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white"
                                }`}
                              >
                                {isLocked ? (
                                  <LockKeyhole size={16} />
                                ) : lesson.tipo === "questionario" ? (
                                  <HelpCircle size={18} />
                                ) : lesson.tipo === "pdf" ? (
                                  <FileText size={18} />
                                ) : (
                                  <PlayCircle size={18} />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                                  Aula {lesson.ordem} • {lesson.tipo}
                                </p>
                                <p className="truncate text-sm font-bold text-slate-800">
                                  {lesson.titulo}
                                </p>
                              </div>
                            </div>

                            {lesson.tipo === "video" && lesson.duracao_segundos ? (
                              <span className="shrink-0 text-xs font-semibold text-slate-400">
                                {formatDigitalDuration(lesson.duracao_segundos)}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}