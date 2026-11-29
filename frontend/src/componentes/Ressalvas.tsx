/**
 * Ressalvas que a API manda junto da disponibilidade (na base sintética, "simulada"), cada texto
 * uma vez, sem mudar a redação.
 */
export function Ressalvas({ textos }: { textos: (string | null)[] }) {
  const unicos = [...new Set(textos.filter((t): t is string => t != null))];
  return unicos.map((t) => (
    <p key={t} className="detalhe">
      {t}
    </p>
  ));
}
