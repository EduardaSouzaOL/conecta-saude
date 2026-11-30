import { Link } from 'react-router';
import type { VacinaSituacao } from '../api/tipos';
import { fraseDaVacina } from '../util/situacao';
import { DataPrevista } from './DataPrevista';
import { Etapas } from './Etapas';
import { IconeSeta } from './Icones';
import { Orientacoes } from './Orientacoes';

/**
 * Cartão da vacina (protótipo "Minha Vacinação"): nome e seta, data prevista (se atrasada), frase
 * da situação, etapas do esquema (ou a periodicidade), "Veja onde tomar essa vacina" (desabilitado
 * em Próximas), "Ver detalhes" e "Ver documentos".
 */
export function CartaoVacina({ idPessoa, vacina: v }: { idPessoa: number; vacina: VacinaSituacao }) {
  const detalhe = `/vacinas/${idPessoa}/${v.vacina.id}`;
  // a mesma orientação em várias doses aparece uma vez no cartão; no detalhe, em cada dose
  const orientacoes = [...new Map(v.trilhaDoses.flatMap((d) => d.orientacoes).map((o) => [o.codigo, o])).values()];

  return (
    <article className={`cartao-vacina cartao-vacina-${v.statusAba === 'PROXIMAS' ? 'apagado' : 'normal'}`}>
      <Link to={detalhe} className="cartao-vacina-topo">
        <h3>{v.vacina.nome}</h3>
        <IconeSeta />
      </Link>
      <DataPrevista data={v.dataPrevistaAtraso} />
      <p className="cartao-vacina-frase">{fraseDaVacina(v)}</p>
      <Orientacoes orientacoes={orientacoes} />
      {v.periodicidadeTexto && <p className="cartao-vacina-nota">{v.periodicidadeTexto}</p>}
      {v.trilhaDoses.length > 1 && <Etapas vacina={v} />}
      <OndeTomar vacina={v} />
      <Link to={detalhe} className="botao botao-contorno">
        Ver detalhes
      </Link>
      {/* sem ação: o comprovante por vacina ainda não existe (D27) */}
      <button type="button" className="botao botao-contorno" disabled>
        Ver documentos
      </button>
    </article>
  );
}

/** Um só botão: abre o mapa quando já dá para tomar; em Próximas aparece desabilitado. */
function OndeTomar({ vacina: v }: { vacina: VacinaSituacao }) {
  const texto = 'Veja onde tomar essa vacina';
  if (v.podeVerOndeTomar) {
    return <Link to="/mapa" className="botao botao-primario">{texto}</Link>;
  }
  if (v.statusAba !== 'PROXIMAS') return null;
  return <button type="button" className="botao botao-primario" disabled>{texto}</button>;
}
