import { useCarteiraPdf, useEu } from '../api/consultas';
import { IconeDocumento } from './Icones';

function salvar(pdf: Blob, nome: string) {
  const url = URL.createObjectURL(pdf);
  const link = Object.assign(document.createElement('a'), { href: url, download: nome });
  link.click();
  URL.revokeObjectURL(url);
}

/** Baixar a carteira em PDF (RF09, D22): botão para quem entrou com gov.br, explicação para os demais. */
export function CarteiraPdf({ idPessoa }: { idPessoa: number }) {
  const eu = useEu();
  const pdf = useCarteiraPdf();
  if (!eu.data) return null;
  if (!eu.data.recursos.carteiraPdf) {
    return <p className="detalhe">Para baixar a carteira em PDF, entre com a sua conta gov.br.</p>;
  }
  return (
    <>
      <button
        type="button"
        className="botao botao-secundario"
        disabled={pdf.isPending}
        aria-busy={pdf.isPending}
        onClick={() => pdf.mutate(idPessoa, { onSuccess: (arquivo) => salvar(arquivo as Blob, `carteira-vacinacao-${idPessoa}.pdf`) })}
      >
        <IconeDocumento /> {pdf.isPending ? 'Gerando o PDF…' : 'Baixar carteira em PDF'}
      </button>
      {pdf.isError && <p className="erro-campo" role="alert">Não foi possível gerar o PDF agora. Tente de novo.</p>}
    </>
  );
}
