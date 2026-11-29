/** Recurso liberado só para quem entrou com gov.br (D22). */
export function SoGovBr({ recurso }: { recurso: string }) {
  return <p className="detalhe">Para {recurso}, entre com a sua conta gov.br.</p>;
}
