import { buscarCarteiraPdf, useEu } from '../api/consultas';
import { BaixarPdf } from './BaixarPdf';
import { IconeDocumento } from './Icones';

/** Baixar a carteira em PDF (RF09, D22): botão para quem entrou com gov.br, explicação para os demais. */
export function CarteiraPdf({ idPessoa }: { idPessoa: number }) {
  const eu = useEu();
  if (!eu.data) return null;
  if (!eu.data.recursos.carteiraPdf) {
    return <p className="detalhe">Para baixar a carteira em PDF, entre com a sua conta gov.br.</p>;
  }
  return (
    <BaixarPdf
      buscar={() => buscarCarteiraPdf(idPessoa)}
      arquivo={`carteira-vacinacao-${idPessoa}.pdf`}
      className="botao botao-secundario"
      icone={<IconeDocumento />}
    >
      Baixar carteira em PDF
    </BaixarPdf>
  );
}
