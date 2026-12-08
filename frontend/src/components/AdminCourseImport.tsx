import { useState, type ChangeEvent } from "react";
import { FileJson, Upload } from "lucide-react";
import { apiFetch } from "../services/api";

type Lesson = { titulo: string; descricao?: string; tipo: "video" | "link" | "imagem"; url?: string; url_video?: string; duracao_segundos?: number };
type Module = { titulo: string; aulas: Lesson[] };
type Course = { nome: string; descricao?: string; carga_horaria?: number; categoria?: string; publico_alvo?: "geral" | "funcionarios"; modulos: Module[] };
type ImportData = { cursos: Course[] };
const example: ImportData = { cursos: [{ nome: "Excel básico", descricao: "Introdução ao Excel.", carga_horaria: 8, categoria: "Informática", publico_alvo: "geral", modulos: [{ titulo: "Introdução", aulas: [{ titulo: "Conhecendo o Excel", tipo: "video", url_video: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, { titulo: "Material complementar", tipo: "link", url: "https://example.com/material" }] }] }] };
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
function validate(value: unknown): { data?: ImportData; errors: string[]; warnings: string[] } {
  const errors: string[] = []; const warnings: string[] = [];
  const keys = (obj: Record<string, unknown>, allowed: string[], label: string) => { const extra = Object.keys(obj).filter((key) => !allowed.includes(key)); if (extra.length) errors.push(`${label}: campos não reconhecidos: ${extra.join(", ")}.`); };
  const name = (v: unknown, label: string) => { if (typeof v !== "string" || !v.trim() || v.length > 255) errors.push(`${label}: informe um texto de até 255 caracteres.`); };
  const optionalString = (v: unknown, label: string, max: number) => { if (v !== undefined && (typeof v !== "string" || v.length > max)) errors.push(`${label}: informe um texto de até ${max} caracteres.`); };
  if (!object(value)) return { errors: ["O arquivo deve conter um objeto com a lista cursos."], warnings };
  keys(value, ["cursos"], "Arquivo");
  if (!Array.isArray(value.cursos) || value.cursos.length < 1 || value.cursos.length > 50) return { errors: [...errors, "Informe de 1 a 50 cursos na lista cursos."], warnings };
  value.cursos.forEach((course, ci) => {
    const c = `Curso ${ci + 1}`;
    if (!object(course)) { errors.push(`${c}: formato inválido.`); return; }
    keys(course, ["nome", "descricao", "carga_horaria", "categoria", "publico_alvo", "modulos"], c);
    name(course.nome, `${c}, nome`); optionalString(course.descricao, `${c}, descrição`, 10000); optionalString(course.categoria, `${c}, categoria`, 255);
    if (course.carga_horaria !== undefined && (!Number.isInteger(course.carga_horaria) || (course.carga_horaria as number) < 0 || (course.carga_horaria as number) > 2147483647)) errors.push(`${c}: carga_horaria deve ser um número inteiro não negativo.`);
    if (course.publico_alvo !== undefined && !["geral", "funcionarios"].includes(String(course.publico_alvo))) errors.push(`${c}: publico_alvo deve ser geral ou funcionarios.`);
    if (!Array.isArray(course.modulos) || course.modulos.length > 100) { errors.push(`${c}: informe uma lista de até 100 módulos.`); return; }
    if (!course.modulos.length) warnings.push(`${c}: será criado um módulo inicial vazio.`);
    course.modulos.forEach((module, mi) => {
      const m = `${c}, módulo ${mi + 1}`;
      if (!object(module)) { errors.push(`${m}: formato inválido.`); return; }
      keys(module, ["titulo", "aulas"], m); name(module.titulo, `${m}, título`);
      if (!Array.isArray(module.aulas) || module.aulas.length > 200) { errors.push(`${m}: informe uma lista de até 200 aulas.`); return; }
      if (!module.aulas.length) warnings.push(`${m}: está vazio e precisará de uma aula antes da publicação.`);
      module.aulas.forEach((lesson, ai) => {
        const a = `${m}, aula ${ai + 1}`;
        if (!object(lesson)) { errors.push(`${a}: formato inválido.`); return; }
        keys(lesson, ["titulo", "descricao", "tipo", "url", "url_video", "duracao_segundos"], a); name(lesson.titulo, `${a}, título`); optionalString(lesson.descricao, `${a}, descrição`, 10000);
        if (!["video", "link", "imagem"].includes(String(lesson.tipo))) errors.push(`${a}: tipo aceito: video, link ou imagem.`);
        if (lesson.url !== undefined && (typeof lesson.url !== "string" || lesson.url.length > 500)) errors.push(`${a}: url deve ser texto de até 500 caracteres.`);
        if (lesson.url_video !== undefined && (typeof lesson.url_video !== "string" || lesson.url_video.length > 500)) errors.push(`${a}: url_video deve ser texto de até 500 caracteres.`);
        if (lesson.url && lesson.url_video && lesson.url !== lesson.url_video) errors.push(`${a}: informe apenas uma URL.`);
        const address = lesson.url_video || lesson.url;
        try { const u = new URL(String(address || "")); if (!["http:", "https:"].includes(u.protocol)) throw new Error(); if (lesson.tipo === "video") { const host = u.hostname.toLowerCase().replace(/^www\./, ""); const parts = u.pathname.split("/").filter(Boolean); const id = host === "youtu.be" ? parts[0] : ["youtube.com", "m.youtube.com"].includes(host) ? u.pathname === "/watch" ? u.searchParams.get("v") : ["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : null : null; if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error(); } } catch { errors.push(`${a}: informe uma URL ${lesson.tipo === "video" ? "válida de vídeo do YouTube" : "HTTP ou HTTPS válida"}.`); }
        if (lesson.duracao_segundos !== undefined && (!Number.isInteger(lesson.duracao_segundos) || (lesson.duracao_segundos as number) < 1 || (lesson.duracao_segundos as number) > 86400 || lesson.tipo !== "video")) errors.push(`${a}: duração deve ser um inteiro entre 1 e 86400, somente para vídeos.`);
        if (lesson.tipo === "video") warnings.push(`${a}: abra e salve o vídeo no editor para validar a reprodução e a duração antes de publicar.`);
      });
    });
  });
  const totalLessons = value.cursos.reduce((sum: number, course: unknown) => sum + (object(course) && Array.isArray(course.modulos) ? course.modulos.reduce((count: number, module: unknown) => count + (object(module) && Array.isArray(module.aulas) ? module.aulas.length : 0), 0) : 0), 0);
  if (totalLessons > 2000) errors.push("O arquivo pode conter no máximo 2000 aulas.");
  return { ...(errors.length ? {} : { data: value as ImportData }), errors, warnings };
}

export default function AdminCourseImport() {
  const [result, setResult] = useState<ReturnType<typeof validate> | null>(null);
  const [fileName, setFileName] = useState(""); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [failure, setFailure] = useState("");
  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = ""; setResult(null); setMessage(""); setFailure(""); setFileName(file?.name ?? ""); if (!file) return;
    if (file.size > 1024 * 1024) { setFailure("O arquivo deve ter no máximo 1 MB."); return; }
    try { setResult(validate(JSON.parse(await file.text()))); } catch { setFailure("Não foi possível ler o JSON. Verifique se o arquivo está bem formatado."); }
  };
  const downloadExample = () => { const url = URL.createObjectURL(new Blob([JSON.stringify(example, null, 2)], { type: "application/json" })); const a = document.createElement("a"); a.href = url; a.download = "modelo-importacao-cursos.json"; a.click(); URL.revokeObjectURL(url); };
  const submit = async () => {
    if (!result?.data || busy) return; setBusy(true); setFailure(""); setMessage("");
    try { const response = await apiFetch("/cursos/importar", { method: "POST", body: JSON.stringify(result.data) }); const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join("; ") : body.message || "Não foi possível importar os cursos."); setMessage(`${body.cursos.length} curso(s) importado(s) como rascunho. Revise os vídeos e demais dados antes de publicar.`); setResult(null); setFileName(""); }
    catch (error) { setFailure(error instanceof Error ? error.message : "Não foi possível importar os cursos."); } finally { setBusy(false); }
  };
  return <section id="importar-cursos" className="scroll-mt-24">
    <p className="text-sm font-bold uppercase tracking-[0.14em] text-blue-600">Administração</p>
    <h2 className="mt-2 text-2xl font-black text-[#25304a]">Importar cursos</h2>
    <p className="mt-2 text-sm leading-6 text-slate-600">Selecione um JSON no modelo da plataforma para conferir os cursos antes da importação. Este modelo é uma proposta e não representa uma exportação oficial da Sympla.</p>
    <div className="mt-4 flex flex-wrap items-center gap-3"><label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700"><Upload size={17} /> Selecionar JSON<input type="file" accept=".json,application/json" className="sr-only" disabled={busy} onChange={(event) => void selectFile(event)} /></label><button type="button" onClick={downloadExample} className="inline-flex items-center gap-2 rounded-xl border border-blue-200 px-4 py-3 text-sm font-bold text-blue-700 hover:bg-blue-50"><FileJson size={17} /> Baixar modelo JSON</button></div>
    {fileName && <p className="mt-3 text-sm text-slate-600">Arquivo: {fileName}</p>}
    {failure && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{failure}</p>}
    {message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">{message}</p>}
    {result && <div className="mt-5 rounded-xl border border-slate-200 p-5"><h3 className="font-bold text-slate-900">Prévia da importação</h3>
      {result.errors.length > 0 && <div role="alert" className="mt-3 text-sm text-red-700"><p className="font-bold">Corrija o arquivo antes de importar:</p><ul className="mt-1 list-disc pl-5">{result.errors.map((error, i) => <li key={i}>{error}</li>)}</ul></div>}
      {result.warnings.length > 0 && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><p className="font-bold">Itens para revisar</p><ul className="mt-1 list-disc pl-5">{result.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></div>}
      {result.data && <><ul className="mt-4 space-y-3">{result.data.cursos.map((course, ci) => <li key={ci} className="rounded-lg bg-slate-50 p-4"><p className="font-bold text-slate-900">{course.nome}</p><p className="mt-1 text-xs text-slate-500">{course.modulos.length} módulos · {course.modulos.reduce((n, m) => n + m.aulas.length, 0)} aulas</p><ul className="mt-2 space-y-1 pl-3 text-sm text-slate-600">{course.modulos.map((module, mi) => <li key={mi}><span className="font-semibold">{module.titulo}</span><ul className="list-disc pl-5">{module.aulas.map((lesson, ai) => <li key={ai}>{lesson.titulo} <span className="text-xs text-slate-400">({lesson.tipo})</span></li>)}</ul></li>)}</ul></li>)}</ul><button type="button" onClick={() => void submit()} disabled={busy} className="mt-4 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? "Importando..." : "Importar como rascunho"}</button></>}
    </div>}
  </section>;
}
