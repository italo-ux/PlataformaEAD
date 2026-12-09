import { useCallback, useEffect, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { ArrowUpDown, ChevronDown, ChevronRight, ChevronUp, ClipboardList, FileText, GripVertical, Image as ImageIcon, Link2, Pencil, PlusCircle, Save, Trash2, Video, X } from "lucide-react";
import courseService, { type Aula, type AulaInput, type Modulo, type AulaTipo, type PerguntaQuestionario } from "../services/courseService";
import { formatDigitalDuration, parseDigitalDuration } from "../utils/duration";
import YoutubeDurationPreview from "./YoutubeDurationPreview";

const QUIZ_PASS_PERCENTAGE = 70;

type ManagementMode = "editable" | "repair" | "readonly";
interface Props {
  courseId: string;
  mode?: ManagementMode;
  unavailableLessonIds?: string[];
  onVideoRepaired?: () => void | Promise<void>;
}
interface FormState {
  titulo: string; descricao: string; tipo: AulaTipo; url_video: string;
  duracao: string; nota_minima: string;
  max_tentativas: string; pontos_base: string; perguntas: PerguntaQuestionario[];
  pdfFile: File | null; pdfName: string;
}

const newQuestion = (): PerguntaQuestionario => ({
  enunciado: "", pontos: 1,
  alternativas: [{ texto: "", correta: true }, { texto: "", correta: false }],
});
const emptyForm = (): FormState => ({
  titulo: "", descricao: "", tipo: "video", url_video: "", duracao: "",
  nota_minima: String(QUIZ_PASS_PERCENTAGE), max_tentativas: "", pontos_base: "0", perguntas: [newQuestion()],
  pdfFile: null, pdfName: "",
});
const fieldClass = "mt-2 w-full rounded-lg border-2 border-gray-200 bg-white px-4 py-3 text-slate-900 transition focus:border-blue-600 focus:outline-none";
const typeLabels: Record<AulaTipo, string> = { video: "Vídeo", pdf: "PDF", link: "Link", imagem: "Imagem", questionario: "Questionário" };

function toForm(lesson: Aula): FormState {
  return {
    titulo: lesson.titulo, descricao: lesson.descricao ?? "", tipo: lesson.tipo ?? "video",
    url_video: lesson.url_video ?? "", duracao: lesson.duracao_segundos ? formatDigitalDuration(lesson.duracao_segundos) : "",
    nota_minima: String(lesson.questionario?.nota_minima ?? QUIZ_PASS_PERCENTAGE),
    max_tentativas: "",
    pontos_base: String(lesson.questionario?.pontos_base ?? 0),
    perguntas: lesson.questionario?.perguntas.map((question) => ({ ...question, alternativas: question.alternativas.map((alternative) => ({ ...alternative })) })) ?? [newQuestion()],
    pdfFile: null, pdfName: lesson.pdf_anexo?.nome_arquivo ?? "",
  };
}

function toPayload(form: FormState): AulaInput {
  const payload: AulaInput = { titulo: form.titulo.trim(), descricao: form.descricao.trim(), tipo: form.tipo };
  if (form.tipo === "video") {
    const duration = parseDigitalDuration(form.duracao);
    if (duration === null) throw new Error("A duração ainda não foi obtida. Inicie a prévia do vídeo ou confira o link e tente novamente.");
    payload.url_video = form.url_video.trim(); payload.duracao_segundos = duration;
  } else if (form.tipo === "link" || form.tipo === "imagem") {
    if (!form.url_video.trim()) throw new Error("Informe a URL do conteúdo.");
    payload.url_video = form.url_video.trim();
  } else if (form.tipo === "questionario") {
    if (!form.perguntas.length) throw new Error("Adicione ao menos uma pergunta.");
    form.perguntas.forEach((question, index) => {
      if (!question.enunciado.trim()) throw new Error(`Informe o enunciado da pergunta ${index + 1}.`);
      if (question.alternativas.length < 2 || question.alternativas.some((item) => !item.texto.trim())) throw new Error(`A pergunta ${index + 1} precisa de duas alternativas preenchidas.`);
      if (question.alternativas.filter((item) => item.correta).length !== 1) throw new Error(`Selecione uma alternativa correta na pergunta ${index + 1}.`);
    });
    payload.questionario = {
      nota_minima: Number(form.nota_minima), max_tentativas: null,
      pontos_base: Number(form.pontos_base || 0),
      perguntas: form.perguntas.map((question) => ({ enunciado: question.enunciado.trim(), pontos: Number(question.pontos), alternativas: question.alternativas.map((item) => ({ texto: item.texto.trim(), correta: item.correta })) })),
    };
  }
  return payload;
}

const MAX_PDF_BYTES = 6 * 1024 * 1024;

function readPdfBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o PDF."));
    reader.onload = () => {
      const value = reader.result;
      if (typeof value !== "string" || !value.includes(",")) {
        reject(new Error("Não foi possível ler o PDF."));
        return;
      }
      resolve(value.slice(value.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}

export default function CourseLessonsEditor({
  courseId,
  mode = "editable",
  unavailableLessonIds = [],
  onVideoRepaired,
}: Props) {
  const [lessons, setLessons] = useState<Aula[]>([]);
  const [modules, setModules] = useState<Modulo[]>([]);
  const [selectedModule, setSelectedModule] = useState("");
  const [moduleBusy, setModuleBusy] = useState(false);
  const [moduleAction, setModuleAction] = useState<"create" | "rename" | "delete" | null>(null);
  const [moduleName, setModuleName] = useState("");
  const [moduleError, setModuleError] = useState("");
  const [collapsedModules, setCollapsedModules] = useState<string[]>([]);
  const activeModule = modules.find(module => module.id === selectedModule) ?? modules[0];
  const moduleIdOf = (lesson: Aula) => lesson.id_modulo || modules[0]?.id;
  const visibleLessons = lessons.filter(lesson => moduleIdOf(lesson) === activeModule?.id);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failedPreview, setFailedPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [error, setError] = useState(""); const [status, setStatus] = useState("");
  const fetchStructure = useCallback(() => Promise.all([
    courseService.listLessons(courseId), courseService.listModules(courseId),
  ]), [courseId]);
  const load = async () => {
    const [items, groups] = await fetchStructure();
    setLessons(items);
    setModules(groups);
  };
  async function modifyModule(action: () => Promise<unknown>): Promise<boolean> {
    setModuleBusy(true);
    setError("");
    try {
      await action();
      await load();
      reset();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível atualizar os módulos.");
      return false;
    } finally {
      setModuleBusy(false);
    }
  }
  async function saveModuleName() {
    const title = moduleName.trim();
    if (!title) { setModuleError("Informe o nome do módulo."); return; }
    const action = moduleAction;
    if (action !== "create" && (action !== "rename" || !activeModule)) return;
    const ok = await modifyModule(async () => {
      if (action === "create") setSelectedModule((await courseService.createModule(courseId, title)).id);
      else if (activeModule) await courseService.renameModule(courseId, activeModule.id, title);
    });
    if (ok) { setModuleAction(null); setModuleName(""); setStatus(action === "create" ? "Módulo adicionado com sucesso." : "Módulo renomeado com sucesso."); }
  }
  function reorderModule(direction: number) {
    if (!activeModule) return;
    const ids = modules.map(module => module.id);
    const index = ids.indexOf(activeModule.id);
    const next = index + direction;
    if (next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    void modifyModule(() => courseService.reorderModules(courseId, ids));
  }

  useEffect(() => {
    let cancelled = false; setLoading(true);
    fetchStructure().then(([items, groups]) => { if (!cancelled) { setLessons(items); setModules(groups); } })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Não foi possível carregar as aulas."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fetchStructure]);

  const reset = () => { setFailedPreview(""); setEditingId(null); setForm(emptyForm()); };
  const change = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => { const { name, value } = event.target; if (name === "url_video") setFailedPreview(""); setForm((current) => ({ ...current, [name]: value, ...(name === "url_video" ? { duracao: "" } : {}) })); };
  const updateQuestion = (index: number, patch: Partial<PerguntaQuestionario>) => setForm((current) => ({ ...current, perguntas: current.perguntas.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  const updateAlternative = (qi: number, ai: number, texto: string) => setForm((current) => ({ ...current, perguntas: current.perguntas.map((question, i) => i !== qi ? question : { ...question, alternativas: question.alternativas.map((alternative, j) => j === ai ? { ...alternative, texto } : alternative) }) }));
  const setCorrect = (qi: number, ai: number) => setForm((current) => ({ ...current, perguntas: current.perguntas.map((question, i) => i !== qi ? question : { ...question, alternativas: question.alternativas.map((alternative, j) => ({ ...alternative, correta: j === ai })) }) }));

  const saveOrder = async (reordered: Aula[], previous: Aula[]) => {
    const normalized = reordered.map((lesson, index) => ({ ...lesson, ordem: index + 1 }));
    setLessons(normalized);
    setDraggingId(null);
    setSavingOrder(true);
    setError("");
    setStatus("");
    try {
      const saved = await courseService.reorderLessons(courseId, normalized.map((lesson) => lesson.id));
      setLessons(saved);
      setStatus("Ordem das aulas atualizada.");
    } catch (reason) {
      setLessons(previous);
      setError(reason instanceof Error ? reason.message : "Não foi possível atualizar a ordem das aulas.");
    } finally {
      setSavingOrder(false);
    }
  };

  const dropLesson = async (targetId: string) => {
    if (!draggingId || draggingId === targetId || savingOrder) return;
    const previous = lessons;
    const sourceIndex = lessons.findIndex((lesson) => lesson.id === draggingId);
    const targetIndex = lessons.findIndex((lesson) => lesson.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    if (moduleIdOf(lessons[sourceIndex]) !== moduleIdOf(lessons[targetIndex])) { setDraggingId(null); return; }
    const reordered = [...lessons];
    const [moved] = reordered.splice(sourceIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    await saveOrder(reordered, previous);
  };

  const moveLesson = async (lessonId: string, direction: -1 | 1) => {
    if (savingOrder) return;
    const sourceIndex = lessons.findIndex((lesson) => lesson.id === lessonId);
    if (sourceIndex < 0) return;
    const siblings = lessons.filter((item) => moduleIdOf(item) === moduleIdOf(lessons[sourceIndex]));
    const siblingIndex = siblings.findIndex((item) => item.id === lessonId);
    const target = siblings[siblingIndex + direction];
    if (!target) return;
    const targetIndex = lessons.findIndex((item) => item.id === target.id);
    if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= lessons.length) return;
    const previous = lessons;
    const reordered = [...lessons];
    [reordered[sourceIndex], reordered[targetIndex]] = [reordered[targetIndex], reordered[sourceIndex]];
    await saveOrder(reordered, previous);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError(""); setStatus("");
    try {
      if (mode === "repair") {
        if (!editingId) throw new Error("Selecione o vídeo que precisa ser corrigido.");
        const url = form.url_video.trim();
        if (!url) throw new Error("Informe a nova URL do vídeo.");
        await courseService.repairLessonVideo(courseId, editingId, url);
        setStatus("Vídeo validado e atualizado com sucesso.");
        reset();
        await load();
        await onVideoRepaired?.();
      } else {
        const payload = toPayload(form);
        if (form.tipo === "pdf") {
          if (!form.pdfFile && !form.pdfName) throw new Error("Anexe um PDF para esta aula.");
          if (form.pdfFile) {
            if (form.pdfFile.size > MAX_PDF_BYTES) throw new Error("O PDF deve ter no máximo 6 MiB.");
            payload.pdf_arquivo = {
              nome_arquivo: form.pdfFile.name,
              dados_base64: await readPdfBase64(form.pdfFile),
            };
          }
        }
        if (editingId) await courseService.updateLesson(courseId, editingId, payload);
        else await courseService.createLesson(courseId, { ...payload, ...(activeModule ? { id_modulo: activeModule.id } : {}) });
        setStatus(editingId ? "Aula atualizada com sucesso." : "Aula adicionada com sucesso.");
        reset();
        await load();
      }
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível salvar a aula."); }
    finally { setSaving(false); }
  };
  const remove = async (lesson: Aula) => {
    if (!window.confirm(`Excluir a aula "${lesson.titulo}"?`)) return; setDeletingId(lesson.id);
    try { await courseService.deleteLesson(courseId, lesson.id); if (editingId === lesson.id) reset(); await load(); setStatus("Aula excluída com sucesso."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível excluir a aula."); }
    finally { setDeletingId(null); }
  };

  if (mode !== "editable") {
    const unavailable = new Set(unavailableLessonIds);
    return <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="rounded-lg border border-blue-100 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-bold uppercase text-blue-600">Conteúdo do curso</p>
        <h2 className="mt-1 text-2xl font-black text-[#25304a]">{mode === "repair" ? "Reparar vídeo indisponível" : "Curso publicado"}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{mode === "repair" ? "Por segurança, somente a URL dos vídeos marcados como indisponíveis pode ser alterada. A nova URL será validada antes de ser salva." : "Este curso está disponível para os alunos e não pode mais ser editado."}</p>
        {error && <p role="alert" className="mt-5 rounded-lg bg-red-100 p-4 text-sm font-semibold text-red-700">{error}</p>}
        {status && <p role="status" className="mt-5 rounded-lg bg-emerald-100 p-4 text-sm font-semibold text-emerald-700">{status}</p>}
        {mode === "repair" && editingId && <form onSubmit={submit} className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <p className="font-black text-amber-950">{form.titulo}</p>
          <label className="mt-4 block text-sm font-bold text-[#25304a]">Nova URL do vídeo no YouTube<input name="url_video" aria-label="Nova URL do vídeo no YouTube" type="url" value={form.url_video} onChange={change} className={fieldClass} required/></label>
          <YoutubeDurationPreview key={form.url_video} videoUrl={form.url_video} onError={() => setFailedPreview(form.url_video)} />
          <p className="mt-3 text-xs text-slate-600">Título, descrição, duração, tipo e ordem permanecem inalterados.</p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={reset} disabled={saving} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-60">Cancelar</button>
            <button type="submit" disabled={saving || ((mode === "repair" || form.tipo === "video") && !!failedPreview && failedPreview === form.url_video)} className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"><Save size={17}/>{saving ? "Validando vídeo..." : "Validar e salvar URL"}</button>
          </div>
        </form>}
      </div>
      <aside className="h-fit rounded-lg border border-blue-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-black text-[#25304a]">Aulas cadastradas</h2>
        {loading ? <p className="mt-4 text-sm text-slate-500">Carregando aulas...</p> : <ol className="mt-4 space-y-3">{lessons.map((lesson) => {
          const canRepair = mode === "repair" && lesson.tipo === "video" && unavailable.has(lesson.id);
          return <li key={lesson.id} className={`rounded-lg border p-4 ${canRepair ? "border-amber-300 bg-amber-50" : "border-slate-200"}`}>
            <p className="text-xs font-bold uppercase text-blue-600">Aula {lesson.ordem} · {typeLabels[lesson.tipo ?? "video"]}</p>
            <p className="mt-1 font-black text-slate-800">{lesson.titulo}</p>
            {canRepair ? <button type="button" onClick={() => { setEditingId(lesson.id); setForm(toForm(lesson)); setError(""); setStatus(""); }} className="mt-3 inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-800"><Pencil size={14}/> Corrigir URL</button> : <p className="mt-2 text-xs font-semibold text-emerald-700">Bloqueada para edição</p>}
          </li>;
        })}</ol>}
      </aside>
    </section>;
  }

  return <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
    <div className="rounded-lg border border-blue-100 bg-white p-5 lg:col-span-2">
      <label className="block font-bold">Módulo
        <select className={fieldClass} value={activeModule?.id ?? ""} disabled={moduleBusy || saving}
          onChange={event => { setSelectedModule(event.target.value); setModuleAction(null); setModuleError(""); reset(); }}>
          {modules.map(module => <option key={module.id} value={module.id}>{module.titulo}</option>)}
        </select>
      </label>
      <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold text-blue-700">
        <button type="button" disabled={moduleBusy} onClick={() => { setModuleAction("create"); setModuleName(""); setModuleError(""); }}>Adicionar módulo</button>
        {activeModule && <>
          <button type="button" disabled={moduleBusy} onClick={() => { setModuleAction("rename"); setModuleName(activeModule.titulo); setModuleError(""); }}>Renomear módulo</button>
          <button type="button" className="disabled:cursor-not-allowed disabled:text-slate-400" disabled={moduleBusy || activeModule === modules[0]} onClick={() => reorderModule(-1)}>Mover módulo para cima</button>
          <button type="button" className="disabled:cursor-not-allowed disabled:text-slate-400" disabled={moduleBusy || activeModule === modules.at(-1)} onClick={() => reorderModule(1)}>Mover módulo para baixo</button>
          <button type="button" className="disabled:cursor-not-allowed disabled:text-slate-400" disabled={moduleBusy || modules.length === 1 || visibleLessons.length > 0} onClick={() => { setModuleAction("delete"); setModuleError(""); }}>Excluir módulo vazio</button>
        </>}
      </div>
      {(moduleAction === "create" || moduleAction === "rename") && <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-4">
        <label className="block text-sm font-bold text-slate-800" htmlFor="module-name">{moduleAction === "create" ? "Nome do novo módulo" : "Nome do módulo"}</label>
        <input id="module-name" autoFocus maxLength={255} value={moduleName} disabled={moduleBusy} aria-invalid={Boolean(moduleError)} aria-describedby={moduleError ? "module-name-error" : undefined} onChange={event => { setModuleName(event.target.value); setModuleError(""); }} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void saveModuleName(); } if (event.key === "Escape") setModuleAction(null); }} className={fieldClass} />
        {moduleError && <p id="module-name-error" role="alert" className="mt-2 text-sm text-red-700">{moduleError}</p>}
        <div className="mt-3 flex gap-2"><button type="button" disabled={moduleBusy} onClick={() => void saveModuleName()} className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-60">{moduleBusy ? "Salvando..." : "Salvar módulo"}</button><button type="button" disabled={moduleBusy} onClick={() => setModuleAction(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700">Cancelar</button></div>
      </div>}
      {moduleAction === "delete" && activeModule && <div role="group" aria-label="Confirmar exclusão do módulo" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-sm font-semibold text-red-900">Excluir o módulo vazio “{activeModule.titulo}”?</p>
        <div className="mt-3 flex gap-2"><button type="button" disabled={moduleBusy} onClick={() => { void modifyModule(() => courseService.deleteModule(courseId, activeModule.id)).then(ok => { if (ok) { setModuleAction(null); setStatus("Módulo excluído com sucesso."); } }); }} className="rounded-lg bg-red-700 px-4 py-2 font-bold text-white disabled:opacity-60">{moduleBusy ? "Excluindo..." : "Confirmar exclusão"}</button><button type="button" disabled={moduleBusy} onClick={() => setModuleAction(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700">Cancelar</button></div>
      </div>}
    </div>
    <form onSubmit={submit} className="rounded-lg border border-blue-100 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6 flex items-start justify-between gap-4"><div><p className="text-sm font-bold uppercase text-blue-600">Conteúdo do curso</p><h2 className="mt-1 text-2xl font-black text-[#25304a]">{editingId ? "Editar aula" : "Adicionar aula"}</h2></div>{editingId && <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-sm font-bold text-slate-500"><X size={16}/> Cancelar edição</button>}</div>
      <p className="mb-3 text-sm font-bold text-[#25304a]">Tipo de conteúdo</p>
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">{([
        ["video", "Vídeo", Video, false], ["pdf", "PDF", FileText, false], ["link", "Link", Link2, false], ["imagem", "Imagem", ImageIcon, false], ["questionario", "Questionário", ClipboardList, false],
      ] as const).map(([type, label, Icon, disabled]) => <button key={type} type="button" disabled={disabled} onClick={() => { setForm((current) => ({ ...current, tipo: type })); setError(""); setStatus(""); }} aria-pressed={form.tipo === type} className={`flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold ${form.tipo === type ? "border-2 border-blue-600 bg-blue-50 text-blue-700" : disabled ? "cursor-not-allowed border border-slate-200 bg-slate-50 text-slate-400" : "border border-slate-200 text-slate-600"}`}><Icon size={21}/>{label}{disabled && <span className="text-[10px] uppercase">Em breve</span>}</button>)}</div>
      {error && <p role="alert" className="mb-5 rounded-lg bg-red-100 p-4 text-sm font-semibold text-red-700">{error}</p>}{status && <p role="status" className="mb-5 rounded-lg bg-emerald-100 p-4 text-sm font-semibold text-emerald-700">{status}</p>}
      <label className="mb-5 block text-sm font-bold text-[#25304a]">{form.tipo === "questionario" ? "Título do questionário" : "Título da aula"}<input name="titulo" aria-label="Título da aula" value={form.titulo} onChange={change} className={fieldClass} required/></label>
      <label className="mb-5 block text-sm font-bold text-[#25304a]">Descrição da aula<textarea name="descricao" aria-label="Descrição da aula" value={form.descricao} onChange={change} className={`${fieldClass} min-h-24 resize-y`}/></label>
      {form.tipo === "video" ? <div className="grid gap-5 sm:grid-cols-2">
        <label className="sm:col-span-2 text-sm font-bold text-[#25304a]">URL do vídeo no YouTube<input name="url_video" type="url" value={form.url_video} onChange={change} className={fieldClass} required/></label>
        <YoutubeDurationPreview key={`${editingId ?? "new"}:${form.url_video.trim()}`} videoUrl={form.url_video.trim()} onError={() => setFailedPreview(form.url_video)} onDuration={(seconds) => setForm((current) => ({ ...current, duracao: formatDigitalDuration(seconds) }))} />
        <label className="text-sm font-bold text-[#25304a]">Duração do vídeo (MM:SS)<input name="duracao" aria-label="Duração do vídeo (MM:SS)" value={form.duracao} readOnly placeholder="Aguardando vídeo" className={`${fieldClass} cursor-default bg-slate-50`} /><span className="mt-2 block text-xs font-normal text-slate-600">Preenchida automaticamente pelo YouTube. Se necessário, inicie a prévia para carregar a duração.</span></label>

      </div> : form.tipo === "pdf" ? <div className="space-y-3">
        <label className="block text-sm font-bold text-[#25304a]">Anexar PDF (até 6 MiB)<input type="file" accept=".pdf,application/pdf" aria-label="Anexar PDF" onChange={(event) => setForm((current) => ({ ...current, pdfFile: event.target.files?.[0] ?? null }))} className={fieldClass}/></label>
        {form.pdfName && !form.pdfFile && <p className="text-sm text-slate-600">PDF atual: {form.pdfName}. Selecione outro arquivo somente se quiser substituí-lo.</p>}
        {form.pdfFile && <p className="text-sm text-slate-600">Selecionado: {form.pdfFile.name}</p>}
      </div> : form.tipo === "link" || form.tipo === "imagem" ? <label className="block text-sm font-bold text-[#25304a]">{form.tipo === "link" ? "URL do link" : "URL da imagem"}<input name="url_video" type="url" value={form.url_video} onChange={change} className={fieldClass} required/></label> : <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3"><label className="text-sm font-bold text-[#25304a]">Nota mínima (%)<select name="nota_minima" value={form.nota_minima} onChange={change} className={fieldClass}>
          {Array.from({ length: 11 }, (_, i) => i * 10).map((nota) => <option key={nota} value={nota}>{nota}%</option>)}
        </select></label><p className="text-sm font-bold text-[#25304a]">Tentativas ilimitadas</p><label className="text-sm font-bold text-[#25304a]">Pontos bônus<input name="pontos_base" type="number" min="0" value={form.pontos_base} onChange={change} className={fieldClass}/></label></div>
        {form.perguntas.map((question, qi) => <fieldset key={qi} className="rounded-2xl border border-slate-200 bg-slate-50 p-5"><div className="flex items-center justify-between"><legend className="font-black text-[#25304a]">Pergunta {qi + 1}</legend>{form.perguntas.length > 1 && <button type="button" onClick={() => setForm((current) => ({ ...current, perguntas: current.perguntas.filter((_, i) => i !== qi) }))} className="text-sm font-bold text-red-600">Remover pergunta</button>}</div>
          <label className="mt-4 block text-sm font-bold text-[#25304a]">Enunciado<textarea aria-label={`Enunciado da pergunta ${qi + 1}`} value={question.enunciado} onChange={(event) => updateQuestion(qi, { enunciado: event.target.value })} className={`${fieldClass} min-h-20`} required/></label>
          <label className="mt-4 block max-w-36 text-sm font-bold text-[#25304a]">Pontos<input type="number" min="1" value={question.pontos} onChange={(event) => updateQuestion(qi, { pontos: Number(event.target.value) })} className={fieldClass}/></label>
          <div className="mt-4 space-y-3">{question.alternativas.map((alternative, ai) => <div key={ai} className="flex items-center gap-3"><input type="radio" name={`correta-${qi}`} checked={alternative.correta} onChange={() => setCorrect(qi, ai)} aria-label={`Alternativa correta ${ai + 1} da pergunta ${qi + 1}`}/><input aria-label={`Alternativa ${ai + 1} da pergunta ${qi + 1}`} value={alternative.texto} onChange={(event) => updateAlternative(qi, ai, event.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5" required/>{question.alternativas.length > 2 && <button type="button" aria-label={`Remover alternativa ${ai + 1}`} onClick={() => updateQuestion(qi, { alternativas: question.alternativas.filter((_, i) => i !== ai) })} className="text-red-500"><Trash2 size={17}/></button>}</div>)}</div>
          <button type="button" onClick={() => updateQuestion(qi, { alternativas: [...question.alternativas, { texto: "", correta: false }] })} className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700"><PlusCircle size={16}/> Adicionar alternativa</button>
        </fieldset>)}
        <button type="button" onClick={() => setForm((current) => ({ ...current, perguntas: [...current.perguntas, newQuestion()] }))} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-4 py-2.5 text-sm font-bold text-blue-700"><PlusCircle size={17}/> Adicionar pergunta</button>
      </div>}
      <div className="mt-7 flex justify-end"><button type="submit" disabled={saving || (form.tipo === "video" && !!failedPreview && failedPreview === form.url_video)} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60">{editingId ? <Save size={19}/> : <PlusCircle size={19}/>} {saving ? "Salvando aula..." : editingId ? "Salvar aula" : "Adicionar aula"}</button></div>
    </form>
    <aside aria-label="Estrutura do curso" className="h-fit rounded-lg border border-blue-100 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-black text-[#25304a]">Estrutura do curso</h2>
        {lessons.length > 1 && <button type="button" onClick={() => { setOrdering((current) => !current); setDraggingId(null); }} disabled={savingOrder} aria-pressed={ordering} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition ${ordering ? "border-blue-600 bg-blue-600 text-white" : "border-blue-200 text-blue-700"}`}><ArrowUpDown size={15}/> {ordering ? "Concluir" : "Ordenar"}</button>}
      </div>
      {ordering && <p className="mt-3 rounded-lg bg-blue-50 p-3 text-xs font-semibold text-blue-800">Arraste ou use as setas para ordenar aulas dentro do mesmo módulo.</p>}
      {loading ? <p className="mt-4 text-sm text-slate-500">Carregando aulas...</p> : modules.length === 0 ? <p className="mt-4 text-sm text-slate-500">Nenhum módulo cadastrado.</p> : <ul className="mt-4 space-y-0.5">{modules.map((module) => {
        const moduleLessons = lessons.filter((lesson) => moduleIdOf(lesson) === module.id);
        const expanded = !collapsedModules.includes(module.id);
        const selected = activeModule?.id === module.id;
        return <li key={module.id}>
          <button type="button" aria-expanded={expanded} aria-controls={`module-lessons-${module.id}`} onClick={() => setCollapsedModules((current) => expanded ? [...current, module.id] : current.filter((id) => id !== module.id))} className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 ${selected ? "bg-blue-50" : ""}`}>
            {expanded ? <ChevronDown size={15} className="shrink-0 text-slate-500" /> : <ChevronRight size={15} className="shrink-0 text-slate-500" />}
            <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-800">{module.titulo}</span>
            <span className="shrink-0 text-xs text-slate-400" aria-label={`${moduleLessons.length} ${moduleLessons.length === 1 ? "aula" : "aulas"}`}>{moduleLessons.length}</span>
          </button>
          {expanded && <div id={`module-lessons-${module.id}`} className="ml-4 border-l border-slate-200 pb-1 pl-4">
            {!selected && <button type="button" onClick={() => { setSelectedModule(module.id); setModuleAction(null); setModuleError(""); reset(); }} disabled={saving || moduleBusy} className="my-1 rounded px-1 py-1 text-left text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">+ Adicionar aula aqui</button>}
            {moduleLessons.length === 0 ? <p className="px-1 py-1 text-xs text-slate-400">Nenhuma aula neste módulo.</p> : <ol aria-label={`Aulas de ${module.titulo}`} className="space-y-0.5">{moduleLessons.map((lesson, index) => <li key={lesson.id} draggable={ordering && !savingOrder} onDragStart={(event: DragEvent<HTMLLIElement>) => { event.dataTransfer.effectAllowed = "move"; setDraggingId(lesson.id); }} onDragOver={(event) => { if (ordering) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }} onDrop={(event) => { event.preventDefault(); void dropLesson(lesson.id); }} onDragEnd={() => setDraggingId(null)} className={`rounded-md px-1 py-2 hover:bg-slate-50 ${ordering ? "cursor-grab" : ""} ${draggingId === lesson.id ? "opacity-50" : ""}`}>
              <div className="flex items-start gap-2">
                {ordering && <div className="flex shrink-0 items-center gap-1"><GripVertical className="text-blue-500" size={17}/><div className="flex flex-col"><button type="button" aria-label={`Mover ${lesson.titulo} para cima`} disabled={index === 0 || savingOrder} onClick={() => void moveLesson(lesson.id, -1)} className="rounded text-blue-600 disabled:opacity-25"><ChevronUp size={16}/></button><button type="button" aria-label={`Mover ${lesson.titulo} para baixo`} disabled={index === moduleLessons.length - 1 || savingOrder} onClick={() => void moveLesson(lesson.id, 1)} className="rounded text-blue-600 disabled:opacity-25"><ChevronDown size={16}/></button></div></div>}
                <FileText size={16} className="mt-0.5 shrink-0 text-slate-400" /><div className="min-w-0 flex-1"><p className="break-words text-sm font-medium text-slate-700">{lesson.titulo}</p><p className="mt-0.5 text-xs text-slate-400">{typeLabels[lesson.tipo ?? "video"]}{lesson.tipo === "video" ? ` · ${formatDigitalDuration(lesson.duracao_segundos)}` : ""}</p>
                  {modules.length > 1 && <label className="mt-2 block text-xs text-slate-600">Mover aula para<select aria-label={`Mover ${lesson.titulo} para o módulo`} value={module.id} disabled={moduleBusy} onChange={event => { const target = event.target.value; void modifyModule(() => courseService.moveToModule(courseId, lesson.id, target)); }} className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs">{modules.map(item => <option key={item.id} value={item.id}>{item.titulo}</option>)}</select></label>}
                  {!ordering && <div className="mt-1 flex flex-wrap gap-3"><button type="button" aria-label={`Editar ${lesson.titulo}`} onClick={() => { setSelectedModule(module.id); setEditingId(lesson.id); setForm(toForm(lesson)); setError(""); }} className="inline-flex items-center gap-1 py-1 text-xs font-semibold text-blue-700"><Pencil size={13}/> Editar</button><button type="button" aria-label={`Excluir ${lesson.titulo}`} onClick={() => void remove(lesson)} disabled={deletingId === lesson.id} className="inline-flex items-center gap-1 py-1 text-xs font-semibold text-red-700"><Trash2 size={13}/> {deletingId === lesson.id ? "Excluindo..." : "Excluir"}</button></div>}
                </div>
              </div>
            </li>)}</ol>}
          </div>}
          {!expanded && <div id={`module-lessons-${module.id}`} hidden />}
        </li>;
      })}</ul>}
      {savingOrder && <p className="mt-3 text-xs font-bold text-blue-700">Salvando nova ordem...</p>}
    </aside>
  </section>;
}
