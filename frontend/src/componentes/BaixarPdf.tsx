import type { ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';

function salvar(pdf: Blob, nome: string) {
  const url = URL.createObjectURL(pdf);
  const link = Object.assign(document.createElement('a'), { href: url, download: nome });
  link.click();
  URL.revokeObjectURL(url);
}

/** Botão que pede à API um PDF gerado na hora e o entrega à pessoa. */
export function BaixarPdf({
  buscar,
  arquivo,
  className,
  icone,
  children,
}: {
  buscar: () => Promise<Blob>;
  arquivo: string;
  className: string;
  icone?: ReactNode;
  children: ReactNode;
}) {
  const pdf = useMutation({ mutationFn: buscar, onSuccess: (blob) => salvar(blob, arquivo) });
  return (
    <>
      <button type="button" className={className} disabled={pdf.isPending} aria-busy={pdf.isPending} onClick={() => pdf.mutate()}>
        {icone} {pdf.isPending ? 'Gerando o PDF…' : children}
      </button>
      {pdf.isError && <p className="erro-campo" role="alert">Não foi possível gerar o PDF agora. Tente de novo.</p>}
    </>
  );
}
