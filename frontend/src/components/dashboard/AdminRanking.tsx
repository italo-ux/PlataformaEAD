import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Participant = { userId: string; name: string; position: number; achievementsCount: number; completedCoursesCount: number; certificatesCount: number };

export default function AdminRanking() {
  const [participants, setParticipants] = useState<Participant[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch("/admin/ranking").then((response) => {
      if (!response.ok) throw new Error("Falha ao carregar ranking");
      return response.json() as Promise<Participant[]>;
    }).then((data) => { if (active) setParticipants(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  return <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6">
    <h2 className="text-xl font-bold text-[#25304a]">Ranking de alunos</h2>
    <p className="mt-1 text-sm text-slate-500">Ordenado por conquistas e cursos concluídos.</p>
    {error ? <p role="alert" className="mt-4 text-red-700">Não foi possível carregar o ranking.</p> :
      participants === null ? <p className="mt-4">Carregando ranking...</p> :
      participants.length === 0 ? <p className="mt-4">Nenhum aluno cadastrado.</p> :
      <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th>Posição</th><th>Aluno</th><th>Conquistas</th><th>Cursos concluídos</th><th>Certificados válidos</th></tr></thead>
        <tbody>{participants.map((p) => <tr key={p.userId} className="border-t border-slate-100">
          <td className="py-3">{p.position}º</td><td>{p.name}</td><td>{p.achievementsCount}</td><td>{p.completedCoursesCount}</td><td>{p.certificatesCount}</td>
        </tr>)}</tbody>
      </table></div>}
  </section>;
}
