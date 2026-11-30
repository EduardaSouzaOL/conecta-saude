import type { ReactNode } from 'react';
import brasao from '../assets/brasao-recife.png';
import marca from '../assets/conecta-recife.png';

/**
 * Faixa azul do topo com a marca do Conecta Recife (Figma), só nas telas da demonstração: no app
 * real o topo é do Conecta (D27). `children` é a ação à direita.
 */
export function Topo({ children }: { children?: ReactNode }) {
  return (
    <div className="topo-app">
      <div className="topo-marca">
        <img src={marca} alt="Conecta Recife" width={106} height={32} />
        <img src={brasao} alt="Prefeitura do Recife" width={34} height={34} />
      </div>
      {children}
    </div>
  );
}
