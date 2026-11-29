import { useCarteiraPdf, useEu } from '../api/consultas';
import { IconeDocumento } from './Icones';
import { SoGovBr } from './SoGovBr';

function salvar(pdf: Blob, nome: string) {
  const url = URL.createObjectURL(pdf);
  const link = Object.assign(document.createElement('a'), { href: url, download: nome });
  link.click();
  URL.revokeObjectURL(url);
}

/** Baixar a carteira em PDF (RF09): botão para quem tem o recurso, explicação para os demais. */
export function CarteiraPdf({ idPessoa }: { idPessoa: number }) {
  const eu = useEu();
  const pdf = useCarteiraPdf();
  if (!eu.data) return null;
  if (!eu.data.recursos.carteiraPdf) return <SoGovBr recurso="baixar a carteira em PDF" />;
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
