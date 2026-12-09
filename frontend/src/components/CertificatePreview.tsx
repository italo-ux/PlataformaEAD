import type { CertificateTemplate } from "../services/certificateService";

export default function CertificatePreview({ template }: { template: CertificateTemplate }) {
  return (
    <div
      className="relative aspect-[1.42/1] overflow-hidden rounded-xl bg-white p-4 shadow-inner sm:p-5"
      style={{ border: `8px solid ${template.accentColor}` }}
      aria-label={`Prévia do modelo ${template.name}`}
    >
      <span
        className="absolute -right-10 -top-12 h-32 w-32 rounded-full opacity-15"
        style={{ backgroundColor: template.primaryColor }}
      />
      <span
        className="absolute -bottom-14 -left-8 h-28 w-28 rotate-45 opacity-10"
        style={{ backgroundColor: template.primaryColor }}
      />
      <div className="relative flex h-full flex-col items-center justify-between text-center">
        <div>
          <p
            className="text-[7px] font-bold uppercase tracking-[0.2em] sm:text-[8px]"
            style={{ color: template.primaryColor }}
          >
            {template.eyebrow}
          </p>
          <div
            className="mx-auto mt-2 h-0.5 w-12 rounded-full"
            style={{ backgroundColor: template.primaryColor }}
          />
        </div>
        <div className="w-full min-w-0">
          {(template.logos?.length ?? 0) > 0 && (
            <div className="mx-auto mb-2 flex h-10 w-full items-center justify-center gap-2 sm:h-12" aria-label="Logos do certificado">
              {template.logos!.map((logo, index) => (
                <img key={`${logo.name}-${index}`} src={logo.src} alt={logo.name}
                  className="h-full min-w-0 max-w-24 flex-1 object-contain" />
              ))}
            </div>
          )}
          <p
            className="font-serif text-base font-bold sm:text-lg"
            style={{ color: template.accentColor }}
          >
            {template.title}
          </p>
          <p className="mx-auto mt-2 max-w-[88%] text-[8px] leading-3 text-slate-500 sm:text-[9px]">
            {template.body
              .replace("{aluno}", "Nome do aluno")
              .replace("{curso}", "Nome do curso")}
          </p>
        </div>
        <div className="flex w-full items-end justify-center gap-3" aria-label="Assinaturas do certificado">
          {(template.signatures ?? []).length > 0 ? (
            (template.signatures ?? []).map((signature, index) => (
              <div key={index} className="min-w-0 max-w-36 flex-1">
                {signature.src && <img src={signature.src} alt={`Assinatura de ${signature.identification || "signatário"}`} className="mb-1 h-8 w-full object-contain" />}
                <div className="mx-auto h-px w-full bg-slate-300" />
                <p className="mt-1 whitespace-pre-line break-words text-[7px] font-semibold text-slate-500">{signature.identification || "Identificação"}</p>
              </div>
            ))
          ) : (
            <div className="w-36">
              <div className="mx-auto h-px w-full bg-slate-300" />
              <p className="mt-1 whitespace-pre-line break-words text-[7px] font-semibold text-slate-500">{template.signature}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
