type DecisionTone = "neutral" | "active" | "success" | "danger";

export type DecisionTraceStage = {
  label: string;
  value: string;
  tone?: DecisionTone;
};

const toneClasses: Record<DecisionTone, string> = {
  neutral: "text-[#C4CBD0]",
  active: "text-[#F0D18B]",
  success: "text-[#A7DAB1]",
  danger: "text-[#E89F96]",
};

export default function DecisionTrace({ stages, className = "" }: { stages: DecisionTraceStage[]; className?: string }) {
  return (
    <section aria-label="Trace de décision" className={`decision-trace ${className}`}>
      <div className="decision-trace__heading">
        <span>TRACE DÉCISIONNELLE</span>
        <span>CONTEXTE → SCORE → NIVEAUX → RISQUE → CONFORMITÉ</span>
      </div>
      <ol className="decision-trace__steps">
        {stages.map((stage, index) => (
          <li key={stage.label} className="decision-trace__step">
            {index > 0 && <span aria-hidden className="decision-trace__link" />}
            <span className="decision-trace__label">{stage.label}</span>
            <span className={`decision-trace__value ${toneClasses[stage.tone ?? "neutral"]}`}>{stage.value}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
