import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Play } from "lucide-react";
import courseService, { type Aula, type Curso } from "../services/courseService";

interface CoursePlayerProps {
  title?: string;
  currentLesson?: string;
  lessonContent?: string;
  lessonDuration?: string;
  lessonVideoName?: string;
  lessonVideoUrl?: string;
  image?: string;
  onBack?: () => void;
}

export default function CoursePlayer({
  title: propTitle,
  currentLesson: propCurrentLesson,
  lessonContent: propLessonContent,
  lessonDuration: propLessonDuration,
  lessonVideoName: propLessonVideoName,
  lessonVideoUrl: propLessonVideoUrl,
  image: propImage,
  onBack,
}: CoursePlayerProps) {
  const { courseId, lessonId } = useParams<{ courseId: string; lessonId: string }>();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Curso | null>(null);
  const [lesson, setLesson] = useState<Aula | null>(null);
  const [loading, setLoading] = useState(Boolean(courseId && lessonId && !propCurrentLesson));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!courseId || !lessonId || propCurrentLesson) return;
    let cancelled = false;

    Promise.all([
      courseService.getCourse(courseId),
      courseService.listLessons(courseId),
    ])
      .then(([courseData, lessonsData]) => {
        if (cancelled) return;
        setCourse(courseData);
        const current = lessonsData.find((l) => l.id === lessonId);
        if (!current) throw new Error("Aula não encontrada.");
        setLesson(current);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erro ao carregar a aula.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [courseId, lessonId, propCurrentLesson]);

  const handleBack = onBack || (() => {
    if (courseId) navigate(`/courses/${courseId}`);
    else navigate(-1);
  });

  if (loading) {
    return <div className="p-8 text-center text-slate-600">Carregando aula...</div>;
  }

  if (error) {
    return (
      <div className="p-8">
        <div className="rounded-xl bg-red-100 p-4 font-semibold text-red-700">{error}</div>
      </div>
    );
  }

  const title = propTitle || course?.nome || "";
  const currentLesson = propCurrentLesson || lesson?.titulo || "";
  const lessonContent = propLessonContent || lesson?.descricao || "";
  const lessonDuration = propLessonDuration || (lesson?.duracao_segundos ? `${Math.ceil(lesson.duracao_segundos / 60)} min` : "");
  const lessonVideoUrl = propLessonVideoUrl || lesson?.url_video || undefined;
  const lessonVideoName = propLessonVideoName || lesson?.titulo;
  const image = propImage || course?.url_foto || "";

  return (
    <div className="flex flex-col gap-4">
      <button
        onClick={handleBack}
        className="flex w-fit items-center gap-2 text-xs font-medium text-gray-700 transition hover:text-blue-600"
      >
        <ArrowLeft size={14} />
        Voltar para cursos
      </button>

      <div className="relative w-full overflow-hidden rounded-md bg-black shadow-sm">
        {lessonVideoUrl ? (
          <video
            className="aspect-[16/8.2] w-full bg-black object-contain"
            controls
            poster={image}
            src={lessonVideoUrl}
          >
            Seu navegador não suporta reprodução de vídeo.
          </video>
        ) : (
          <>
            <div className="aspect-[16/8.2]">
              <img
                src={image}
                alt={title}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="absolute inset-0 bg-black/40" />

            <button
              className="group absolute inset-0 flex items-center justify-center transition hover:bg-black/20"
              aria-label={`Reproduzir aula ${currentLesson}`}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 transition group-hover:scale-105 group-hover:bg-blue-700">
                <Play size={30} className="ml-1 fill-white text-white" />
              </div>
            </button>
          </>
        )}

        <div
          className={`absolute bottom-3 left-3 max-w-[78%] text-white sm:bottom-5 sm:left-5 ${
            lessonVideoUrl ? "rounded-md bg-black/65 px-3 py-2" : ""
          }`}
        >
          <p className="text-xs font-bold">Aula atual</p>
          <p className="text-lg font-black leading-tight">{currentLesson}</p>
          <p className="mt-1 text-xs font-semibold text-blue-100">
            {lessonDuration}
          </p>
          {lessonVideoName && (
            <p className="mt-1 truncate text-[11px] font-semibold text-white/80">
              Vídeo: {lessonVideoName}
            </p>
          )}
        </div>

        <div
          className="absolute right-5 top-5 hidden max-w-xs rounded-md bg-white/95 px-4 py-2 backdrop-blur sm:block"
        >
          <p className="text-xs font-black text-gray-900">{title}</p>
        </div>
      </div>

      <div className="rounded-md border border-gray-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-black text-gray-900">Conteúdo da aula</h2>
        <p className="mt-2 text-sm leading-6 text-gray-600">{lessonContent}</p>
      </div>
    </div>
  );
}