import { dataBr } from '../util/datas';

/** Linha com a data em que a dose atrasada era prevista; nada quando a vacina não está atrasada. */
export function DataPrevista({ data }: { data: string | null }) {
  return data ? <p className="data-prevista">Prevista para {dataBr(data)}</p> : null;
}
