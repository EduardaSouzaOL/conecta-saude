import { useEu, useOuvidoria } from '../api/consultas';
import { Avisos } from '../componentes/Avisos';
import { Carregando, Erro } from '../componentes/Estado';
import { Cabecalho } from '../componentes/Layout';
import { SoGovBr } from '../componentes/SoGovBr';

const digitos = (numero: string) => numero.replace(/\D/g, '');

/** Ouvidoria (RF23, D22): só com login gov.br. Textos e números vêm da API. */
export function Ouvidoria() {
  const eu = useEu();
  const liberada = eu.data?.recursos.ouvidoria === true;
  const ouvidoria = useOuvidoria(liberada);

  const corpo = () => {
    if (eu.isPending) return <Carregando />;
    if (eu.isError) return <Erro erro={eu.error} tentarDeNovo={() => eu.refetch()} />;
    if (!liberada) return <SoGovBr recurso="ver os canais da ouvidoria" />;
    if (ouvidoria.isPending) return <Carregando />;
    if (ouvidoria.isError) return <Erro erro={ouvidoria.error} tentarDeNovo={() => ouvidoria.refetch()} />;
    return (
      <>
        <p className="intro">{ouvidoria.data.orientacao}</p>
        <ul className="lista-cartoes">
          {ouvidoria.data.canais.map((c) => (
            <li key={c.nome} className="cartao">
              <h2 className="titulo-secao-pequeno">{c.nome}</h2>
              <p>{c.descricao}</p>
              <div className="acoes">
                {c.telefone && <a className="botao botao-secundario" href={`tel:${digitos(c.telefone)}`}>Ligar {c.telefone}</a>}
                {c.whatsapp && (
                  <a className="botao botao-secundario" href={`https://wa.me/55${digitos(c.whatsapp)}`} target="_blank" rel="noreferrer">
                    WhatsApp {c.whatsapp}
                  </a>
                )}
                {c.site && <a className="botao botao-secundario" href={c.site} target="_blank" rel="noreferrer">Abrir o site</a>}
              </div>
            </li>
          ))}
        </ul>
        <Avisos avisos={ouvidoria.data.avisos} />
      </>
    );
  };

  return (
    <>
      <Cabecalho titulo="Ouvidoria" voltar />
      <section className="secao pilha">{corpo()}</section>
    </>
  );
}
