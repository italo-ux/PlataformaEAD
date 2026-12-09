import CertificatePreview from "../components/CertificatePreview";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ListVideo,
  PlusCircle,
  Plus,
  X,
  Rocket,
  Save,
  UsersRound,
} from "lucide-react";
import Footer from "../components/Footer/Footer";
import Navbar from "../components/Navbar/Navbar";
import { canCreateCourses } from "../data/userMock";
import courseService, { type Curso, type CursoInput } from "../services/courseService";
import { getAuthenticatedUser } from "../services/userService";
import CourseLessonsEditor from "../components/CourseLessonsEditor";
import certificateService, { type CertificateTemplate } from "../services/certificateService";
import CertificateTemplatesPage from "./CertificateTemplatesPage";

interface CourseFormState {
  nome: string;
  descricao: string;
  url_foto: string;
  carga_horaria: string;
  disponibilidade_dias: string;
  categoria: string;
  publico_alvo: string;
  certificado_id: string;
}

const initialForm: CourseFormState = {
  nome: "",
  descricao: "",
  url_foto: "",
  carga_horaria: "",
  disponibilidade_dias: "",
  categoria: "",
  publico_alvo: "geral",
  certificado_id: "",
};

const fieldClass =
  "w-full rounded-lg border-2 border-gray-200 bg-white px-4 py-3 text-slate-900 transition focus:border-blue-600 focus:outline-none";

export default function ProfessorCourseCreatePage() {
  const navigate = useNavigate();
  const { courseId } = useParams();
  const [searchParams] = useSearchParams();
  const user = getAuthenticatedUser();
  const isEditing = Boolean(courseId);
  const [form, setForm] = useState(initialForm);
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [status, setStatus] = useState("");
  const [courseStatus, setCourseStatus] = useState<"rascunho" | "publicado" | "arquivado">(
    "rascunho",
  );
  const [publicationError, setPublicationError] = useState("");
  const [savedHours, setSavedHours] = useState<number | null>(null);
  const needsHours = !savedHours || savedHours !== Number(form.carga_horaria);
  const [publishing, setPublishing] = useState(false);
  const [unavailableVideos, setUnavailableVideos] = useState<Array<{ id: string; titulo: string }>>([]);
  const [validationPending, setValidationPending] = useState(false);
  const [templates, setTemplates] = useState<CertificateTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const defaultTemplate = templates.find((template) => template.isDefault);
  const [templatesError, setTemplatesError] = useState(false);
  const [step, setStep] = useState<"aulas" | "certificado" | "publico">("aulas");
  const [savingStep, setSavingStep] = useState(false);
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const [publicationComplete, setPublicationComplete] = useState(false);

  useEffect(() => {
    void certificateService.listTemplates().then((items) => setTemplates(Array.isArray(items) ? items : [])).catch(() => setTemplatesError(true)).finally(() => setTemplatesLoading(false));
  }, []);

  useEffect(() => {
    if (searchParams.get("created") === "1") {
      setStatus("Curso criado com sucesso. Agora adicione as aulas.");
    }
  }, [searchParams]);

  useEffect(() => {
    if (!courseId) return;

    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    courseService
      .getCourse(courseId)
      .then((course) => {
        if (cancelled) return;
        setForm({
          nome: course.nome,
          descricao: course.descricao ?? "",
          url_foto: course.url_foto ?? "",
          carga_horaria: course.carga_horaria?.toString() ?? "",
          disponibilidade_dias: course.disponibilidade_dias?.toString() ?? "",
          categoria: course.categoria ?? "",
          publico_alvo: course.publico_alvo ?? "geral",
          certificado_id: course.certificado_id ?? "",
        });
        setSavedHours(course.carga_horaria);
        setCourseStatus(course.status);
        setUnavailableVideos(course.videos_indisponiveis ?? []);
        setValidationPending(Boolean(course.validacao_pendente));
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setLoadFailed(true);
          setError(
            reason instanceof Error
              ? reason.message
              : "Não foi possível carregar o curso.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [courseId]);

  if (!user) return <Navigate to="/login" replace />;
  if (!canCreateCourses(user)) return <Navigate to="/home" replace />;
  const scheduleLocked = isEditing && courseStatus !== "rascunho";
  const lessonManagementMode = courseStatus === "rascunho"
    ? "editable"
    : unavailableVideos.length > 0
      ? "repair"
      : "readonly";

  const handleChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name } = event.target;
    const value =
      event.target instanceof HTMLInputElement &&
      event.target.type === "checkbox"
        ? event.target.checked
        : event.target.value;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const categories = form.categoria.split(",").map((item) => item.trim()).filter(Boolean);
  const addCategory = () => {
    const value = categoryDraft.trim();
    if (!value) {
      setCategoryError("Digite o nome da categoria.");
      return;
    }
    if (value.includes(",")) {
      setCategoryError("Adicione uma categoria por vez, sem vírgulas.");
      return;
    }
    if (categories.some((item) => item.toLocaleLowerCase("pt-BR") === value.toLocaleLowerCase("pt-BR"))) {
      setCategoryError("Esta categoria já foi adicionada.");
      return;
    }
    const next = [...categories, value].join(", ");
    if (next.length > 255) {
      setCategoryError("As categorias atingiram o limite de 255 caracteres.");
      return;
    }
    setForm((current) => ({ ...current, categoria: next }));
    setCategoryDraft("");
    setCategoryError("");
    setAddingCategory(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (categoryDraft.trim()) {
      setCategoryError("Adicione ou cancele a categoria antes de salvar o curso.");
      return;
    }
    setError("");
    setStatus("");
    setSaving(true);

    const payload: CursoInput = {
      nome: form.nome.trim(),
    };
    if (!isEditing) {
      payload.publico_alvo = form.publico_alvo;
      payload.certificado_id = form.certificado_id || null;
    }
    if (isEditing || form.descricao.trim()) payload.descricao = form.descricao.trim();
    if (form.url_foto.trim()) payload.url_foto = form.url_foto.trim();
    if (isEditing || categories.length > 0) payload.categoria = categories.join(", ");
    if (!scheduleLocked) {
      payload.disponibilidade_dias = form.disponibilidade_dias ? Number(form.disponibilidade_dias) : null;
      if (form.carga_horaria.trim()) payload.carga_horaria = Number(form.carga_horaria);
    }

    try {
      if (isEditing && courseId) {
        const updated = await courseService.updateCourse(courseId, payload);
        setSavedHours(updated.carga_horaria);
        setStatus("Curso atualizado com sucesso.");
      } else {
        const course = await courseService.createCourse(payload);
        navigate(`/courses/${course.id}/editar?created=1`, { replace: true });
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível salvar o curso.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!courseId) return;
    if (needsHours) return;
    setPublicationError("");
    setPublishing(true);
    setError("");
    setStatus("");
    try {
      await courseService.updateCourse(courseId, {
        certificado_id: form.certificado_id || null,
        publico_alvo: form.publico_alvo,
      });
      const course = await courseService.publishCourse(courseId);
      setCourseStatus(course.status);
      setUnavailableVideos([]);
      setValidationPending(false);
      window.dispatchEvent(new Event("ead.sidebar.refresh"));
      setPublicationComplete(true);
    } catch (reason) {
      setPublicationError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível publicar o curso.",
      );
    } finally {
      setPublishing(false);
    }
  };

  const saveStep = async (field: "certificado" | "publico") => {
    if (!courseId) return;
    setSavingStep(true);
    setError("");
    setStatus("");
    try {
      await courseService.updateCourse(courseId, field === "certificado"
        ? { certificado_id: form.certificado_id || null }
        : { publico_alvo: form.publico_alvo });
      setStatus(field === "certificado" ? "Certificado salvo com sucesso." : "Público salvo com sucesso.");
      if (field === "certificado") setStep("publico");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar a configuração.");
    } finally {
      setSavingStep(false);
    }
  };

  const refreshAvailabilityAfterRepair = async () => {
    if (!courseId) return;
    const course: Curso = await courseService.getCourse(courseId);
    setCourseStatus(course.status);
    setUnavailableVideos(course.videos_indisponiveis ?? []);
    setValidationPending(Boolean(course.validacao_pendente));
    window.dispatchEvent(new Event("ead.sidebar.refresh"));
    if (!course.conteudo_indisponivel) {
      setStatus("Vídeos validados. O curso voltou a ficar disponível para os alunos e está bloqueado para edição.");
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f9ff] text-slate-950">
      <Navbar user={user} />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase text-blue-600">
              Gestão de cursos
            </p>
            <h1 className="mt-2 text-3xl font-black text-[#25304a]">
              {isEditing ? "Editar curso" : "Adicionar novo curso"}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => navigate("/courses")}
            className="inline-flex items-center gap-2 font-bold text-blue-700"
          >
            <BookOpen size={18} />
            Ver cursos
          </button>
        </div>

        {(unavailableVideos.length > 0 || validationPending) && (
          <div className="mb-6 flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950" role="alert">
            <AlertTriangle className="mt-0.5 shrink-0" size={22} />
            <div>
              <p className="font-black">Curso indisponível para alunos</p>
              <p className="mt-1 text-sm">
                {validationPending
                  ? "A validação de um ou mais vídeos está pendente."
                  : "Corrija ou substitua os vídeos indisponíveis abaixo."}
              </p>
              {unavailableVideos.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-sm font-semibold">
                  {unavailableVideos.map((video) => (
                    <li key={video.id}>{video.titulo}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {loading ? (
          <p>Carregando curso...</p>
        ) : loadFailed ? (
          <div className="rounded-lg border border-red-200 bg-white p-6 shadow-sm">
            <p className="font-semibold text-red-700">{error}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => navigate("/courses")}
                className="rounded-lg border border-gray-200 px-5 py-3 font-bold text-slate-600"
              >
                Voltar aos cursos
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-blue-100 bg-white p-6 shadow-sm sm:p-8"
          >
            {error && (
              <div className="mb-6 rounded-lg bg-red-100 p-4 text-sm font-semibold text-red-700">
                {error}
              </div>
            )}
            {status && (
              <div
                role="status"
                className="mb-6 rounded-lg bg-emerald-100 p-4 text-sm font-semibold text-emerald-700"
              >
                {status}
              </div>
            )}

            {scheduleLocked && (
              <p className="mb-6 rounded-lg bg-blue-50 p-4 text-sm font-semibold text-blue-900">
                A carga horária e o prazo de disponibilidade só podem ser editados em rascunhos.
              </p>
            )}

            <label className="mb-5 block text-sm font-bold text-[#25304a]">
              Nome do curso
              <input
                name="nome"
                value={form.nome}
                onChange={handleChange}
                className={`${fieldClass} mt-2`}
                required
              />
            </label>

            <label className="mb-5 block text-sm font-bold text-[#25304a]">
              Descrição
              <textarea
                name="descricao"
                value={form.descricao}
                onChange={handleChange}
                className={`${fieldClass} mt-2 min-h-28 resize-y`}
              />
            </label>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="text-sm font-bold text-[#25304a]">
                URL da imagem
                <input
                  name="url_foto"
                  type="url"
                  value={form.url_foto}
                  onChange={handleChange}
                  className={`${fieldClass} mt-2`}
                />
              </label>
              <label className="text-sm font-bold text-[#25304a]">
                Carga horária (horas)
                <input
                  name="carga_horaria"
                  disabled={scheduleLocked}
                  type="number"
                  min="0"
                  step="1"
                  value={form.carga_horaria}
                  onChange={handleChange}
                  className={`${fieldClass} mt-2`}
                />
              </label>
              <label className="text-sm font-bold text-[#25304a]">
                Disponibilidade na plataforma (dias)
                <input name="disponibilidade_dias" disabled={scheduleLocked} type="number" min="1" max="36500" step="1" value={form.disponibilidade_dias} onChange={handleChange} className={`${fieldClass} mt-2`} />
                <span className="mt-2 block font-normal text-slate-600">Contados a partir da publicação. Deixe em branco para manter o curso disponível sem prazo.</span>
              </label>
              <div className="sm:col-span-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#25304a]">Categoria</span>
                  <button type="button" aria-label="Adicionar categoria" aria-expanded={addingCategory}
                    onClick={() => { setAddingCategory(true); setCategoryError(""); }}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600">
                    <Plus size={20} />
                  </button>
                </div>
                {categories.length > 0 && (
                  <ul aria-label="Categorias adicionadas" className="mt-2 flex flex-wrap gap-2">
                    {categories.map((category, index) => (
                      <li key={`${category}-${index}`} className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-1 pl-3 pr-1 text-sm font-semibold text-blue-800">
                        {category}
                        <button type="button" aria-label={`Remover categoria ${category}`}
                          onClick={() => setForm((current) => ({ ...current, categoria: categories.filter((_, i) => i !== index).join(", ") }))}
                          className="rounded-full p-1.5 hover:bg-blue-100">
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {addingCategory && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input aria-label="Nome da categoria" autoFocus value={categoryDraft} maxLength={255}
                      aria-invalid={Boolean(categoryError)} aria-describedby={categoryError ? "category-error" : undefined}
                      placeholder="Nome da categoria"
                      onChange={(event) => { setCategoryDraft(event.target.value); setCategoryError(""); }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") { event.preventDefault(); addCategory(); }
                        if (event.key === "Escape") { event.preventDefault(); setAddingCategory(false); setCategoryDraft(""); setCategoryError(""); }
                      }}
                      className={`${fieldClass} flex-1 basis-48`} />
                    <button type="button" onClick={addCategory} className="rounded-lg bg-blue-600 px-4 py-3 text-sm font-bold text-white">Adicionar</button>
                    <button type="button" aria-label="Cancelar categoria" onClick={() => { setAddingCategory(false); setCategoryDraft(""); setCategoryError(""); }} className="rounded-lg p-3 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                  </div>
                )}
                {categoryError && <p id="category-error" role="alert" className="mt-2 text-sm text-red-700">{categoryError}</p>}
              </div>
            </div>

            <div className="mt-8 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => navigate("/courses")}
                disabled={saving}
                className="rounded-lg border border-gray-200 px-5 py-3 font-bold text-slate-600 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60"
              >
                {isEditing ? <Save size={20} /> : <PlusCircle size={20} />}
                {saving
                  ? "Salvando..."
                  : isEditing
                    ? "Salvar alterações"
                    : "Salvar curso"}
              </button>
            </div>
          </form>
        )}
        {isEditing && courseId && !loading && !loadFailed && (
          <>
            <section
              aria-label="Etapas de configuração do curso"
              className="mt-8 rounded-xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6"
            >
              <ol className="grid gap-4 md:grid-cols-3">
                {([
                  { id: "aulas", number: 1, title: "Aulas", description: "Consulte o conteúdo do curso.", Icon: ListVideo },
                  { id: "certificado", number: 2, title: "Certificado", description: "Escolha o modelo de certificado do curso.", Icon: Award },
                  { id: "publico", number: 3, title: "Definir público", description: "Escolha quem pode se matricular.", Icon: UsersRound },
                ] as const).map(({ id, number, title, description, Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={step === id ? "step" : undefined}
                      disabled={savingStep}
                      onClick={() => { setStep(id); setError(""); setStatus(""); }}
                      className={`flex h-full w-full items-start gap-3 rounded-xl border-2 p-4 text-left transition focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 ${step === id ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-slate-50 hover:border-blue-300"}`}
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ${step === id ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"}`}>{number}</span>
                      <span>
                        <span className="flex items-center gap-2 font-black text-slate-900"><Icon size={18} className="text-blue-700" />{title}</span>
                        <span className="mt-1 block text-xs leading-5 text-slate-600">{description}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
            {step === "aulas" && (
              <>
                <CourseLessonsEditor
                  courseId={courseId}
                  mode={lessonManagementMode}
                  unavailableLessonIds={unavailableVideos.map((video) => video.id)}
                  onVideoRepaired={refreshAvailabilityAfterRepair}
                />
                <div className="mt-5 flex justify-end">
                  <button type="button" onClick={() => setStep("certificado")} className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white">Próxima etapa: certificado</button>
                </div>
              </>
            )}
            {step === "certificado" && (
              <section aria-labelledby="certificate-step-title" className="mt-6 rounded-xl border border-blue-100 bg-white p-6 shadow-sm">
                <h2 id="certificate-step-title" className="text-xl font-black text-[#25304a]">Certificado</h2>
                <p className="mt-1 text-sm text-slate-600">Selecione o modelo para as próximas emissões deste curso.</p>
                {templatesError && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">Não foi possível carregar os modelos de certificado. Recarregue a página para tentar novamente.</p>}
                {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p>}
                {status && <p role="status" className="mt-3 text-sm font-semibold text-emerald-700">{status}</p>}
                {templatesLoading && <p role="status" className="mt-4 text-sm">Carregando modelos…</p>}
                {!templatesLoading && !templatesError && (
                  <fieldset disabled={savingStep} className="mt-5 min-w-0">
                    <legend className="font-bold text-[#25304a]">Modelo de certificado</legend>
                    <div className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
                      {[
                        { id: "", name: "Usar padrão da plataforma", template: defaultTemplate },
                        ...templates.map((template) => ({ id: template.id, name: template.name, template })),
                      ].map(({ id, name, template }) => (
                        <label key={id} className="min-w-0 cursor-pointer rounded-xl border-2 border-slate-200 p-3 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 has-[:focus-visible]:outline has-[:focus-visible]:outline-offset-2">
                          {template && <div aria-hidden="true"><CertificatePreview template={template} /></div>}
                          <span className="mt-3 flex items-center gap-2 font-bold text-[#25304a]">
                            <input type="radio" name="certificate-template" aria-label={name} value={id} checked={form.certificado_id === id}
                              onChange={() => setForm((current) => ({ ...current, certificado_id: id }))} />
                            {name}
                          </span>
                          {!id && defaultTemplate && <span className="ml-5 text-sm text-slate-600">Atual: {defaultTemplate.name}</span>}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                {user.role === "admin" && <button type="button" disabled={savingStep || templatesLoading} onClick={() => setCreatingTemplate(true)} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 font-semibold text-blue-700 hover:bg-blue-50"><Plus size={18} />Criar modelo de certificado</button>}
                <div className="mt-5 flex flex-wrap justify-end gap-3">
                  <button type="button" onClick={() => setStep("aulas")} disabled={savingStep} className="rounded-lg border border-gray-200 px-5 py-3 font-bold text-slate-600">Voltar</button>
                  <button type="button" onClick={() => void saveStep("certificado")} disabled={savingStep || templatesError || templatesLoading} className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60">{savingStep ? "Salvando..." : "Salvar certificado"}</button>
                </div>
              </section>
            )}
            {step === "publico" && (
              <section aria-labelledby="audience-step-title" className="mt-6 rounded-xl border border-blue-100 bg-white p-6 shadow-sm">
                <h2 id="audience-step-title" className="text-xl font-black text-[#25304a]">Definir público</h2>
                <p className="mt-1 text-sm text-slate-600">Escolha quem poderá se matricular. Quem já está matriculado mantém o acesso.</p>
                {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p>}
                {status && <p role="status" className="mt-3 text-sm font-semibold text-emerald-700">{status}</p>}
                <label className="mt-5 block text-sm font-bold text-[#25304a]">
                  Público do curso
                  <select disabled={savingStep} value={form.publico_alvo} onChange={(event) => setForm((current) => ({ ...current, publico_alvo: event.target.value }))} className={`${fieldClass} mt-2 disabled:opacity-70`}>
                    <option value="geral">Público geral</option>
                    <option value="funcionarios">Exclusivo para funcionários</option>
                  </select>
                </label>
                <div className="mt-5 flex flex-wrap justify-end gap-3">
                  <button type="button" onClick={() => setStep("certificado")} disabled={savingStep} className="rounded-lg border border-gray-200 px-5 py-3 font-bold text-slate-600">Voltar</button>
                  <button type="button" onClick={() => void saveStep("publico")} disabled={savingStep} className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60">{savingStep ? "Salvando..." : "Salvar público"}</button>
                </div>
              </section>
            )}
            <section className="mt-6 rounded-xl border border-blue-100 bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-black text-[#25304a]">
                    Disponibilidade
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {courseStatus === "publicado" && unavailableVideos.length > 0
                      ? "Curso temporariamente indisponível. Confira as URLs na etapa Aulas."
                      : courseStatus === "publicado"
                        ? "Curso publicado. As aulas e os módulos estão bloqueados para edição."
                      : needsHours
                        ? "Informe a carga horária em horas inteiras acima de zero e clique em Salvar alterações antes de publicar."
                        : "Publique após cadastrar pelo menos uma aula."}
                  </p>
                </div>
                {publicationError && <p role="alert" className="text-sm font-semibold text-red-700">{publicationError}</p>}
                {courseStatus === "rascunho" && (
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={publishing || needsHours || saving}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 font-bold text-white disabled:opacity-60"
                  >
                    <Rocket size={18} />
                    {publishing ? "Publicando..." : "Publicar curso"}
                  </button>
                )}
              </div>
            </section>
          </>
        )}
        {creatingTemplate && <CertificateTemplatesPage embedded={{
          onClose: () => setCreatingTemplate(false),
          onCreated: (template) => {
            setTemplates((current) => [...current, template]);
            setForm((current) => ({ ...current, certificado_id: template.id }));
            setTemplatesError(false);
            setCreatingTemplate(false);
            setStatus("Modelo criado. Salve o certificado para vinculá-lo ao curso.");
          },
        }} />}
        {publicationComplete && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
            <div role="dialog" aria-modal="true" aria-labelledby="publication-complete-title" aria-describedby="publication-complete-description" className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-2xl" onKeyDown={(event) => { if (event.key === "Tab") event.preventDefault(); }}>
              <CheckCircle2 aria-hidden="true" size={52} className="mx-auto text-emerald-600" />
              <h2 id="publication-complete-title" className="mt-4 text-2xl font-black text-slate-900">Curso publicado!</h2>
              <p id="publication-complete-description" className="mt-3 text-sm leading-6 text-slate-600">Curso publicado e disponível para matrícula.</p>
              <button type="button" autoFocus onClick={() => { setForm(initialForm); setStatus(""); setError(""); setPublicationComplete(false); navigate("/courses", { replace: true }); }} className="mt-6 w-full rounded-lg bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Confirmar</button>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
