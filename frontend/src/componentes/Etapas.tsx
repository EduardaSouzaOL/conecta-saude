import type { VacinaSituacao } from '../api/tipos';
import { ESTADOS, rotuloDose } from '../util/situacao';
import { capitalizar } from '../util/texto';

/** "Etapa X de N" (contado pela API) e uma barra por dose, com o nome embaixo (protótipo). */
export function Etapas({ vacina }: { vacina: VacinaSituacao }) {
  const { etapaAtual, totalEtapas, trilhaDoses } = vacina;
  return (
    <div className="etapas">
      <p className="etapas-titulo">
        Etapa {etapaAtual} de {totalEtapas}
      </p>
      <ol className="etapas-lista" aria-label={`${etapaAtual} de ${totalEtapas} doses tomadas`}>
        {trilhaDoses.map((d) => (
          <li key={d.idDose} className={`etapa etapa-${ESTADOS[d.estado].cor}`}>
            <span className="etapa-barra" aria-hidden="true" />
            <span className="etapa-nome">
              {capitalizar(d.nomeDose.replace('dose única', 'única').replace('reforço', 'ref.'))}
              <span className="sr-only">: {rotuloDose(d)}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
