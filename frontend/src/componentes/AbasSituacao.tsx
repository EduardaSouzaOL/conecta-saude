import { useEffect } from 'react';
import type { StatusAba } from '../api/tipos';
import { ABAS, ORDEM_ABAS } from '../util/situacao';

/** Abas do protótipo: Atrasada, Já posso tomar, Em dia, Próximas (sublinhado na ativa). */
export function AbasSituacao({
  aba,
  aoTrocar,
  idPainel,
}: {
  aba: StatusAba;
  aoTrocar: (s: StatusAba) => void;
  idPainel: string;
}) {
  useEffect(() => {
    document.getElementById(`aba-${idPainel}-${aba}`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [aba, idPainel]);
  return (
    <div className="abas" role="tablist" aria-label="Situação das vacinas">
      {ORDEM_ABAS.map((s) => (
        <button
          key={s}
          type="button"
          role="tab"
          id={`aba-${idPainel}-${s}`}
          aria-selected={s === aba}
          aria-controls={idPainel}
          className={s === aba ? 'aba-topo aba-topo-ativa' : 'aba-topo'}
          onClick={() => aoTrocar(s)}
        >
          {ABAS[s].aba}
        </button>
      ))}
    </div>
  );
}
