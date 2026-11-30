import { buscarComprovantePdf, useEu } from '../api/consultas';
import type { VacinaSituacao } from '../api/tipos';
import { BaixarPdf } from './BaixarPdf';

/** "Ver documentos" (D28): o comprovante em PDF das doses registradas daquela vacina, só com gov.br. */
export function VerDocumentos({ idPessoa, vacina: v }: { idPessoa: number; vacina: VacinaSituacao }) {
  const eu = useEu();
  const rotulo = 'Ver documentos';
  if (!eu.data) return null;
  if (!eu.data.recursos.carteiraPdf) {
    return <p className="cartao-vacina-nota">Para ver o comprovante, entre com a sua conta gov.br.</p>;
  }
  if (!v.temComprovante) {
    return <button type="button" className="botao botao-contorno" disabled>{rotulo}</button>;
  }
  return (
    <BaixarPdf
      buscar={() => buscarComprovantePdf(idPessoa, v.vacina.id)}
      arquivo={`comprovante-vacina-${idPessoa}-${v.vacina.id}.pdf`}
      className="botao botao-contorno"
    >
      {rotulo}
    </BaixarPdf>
  );
}
