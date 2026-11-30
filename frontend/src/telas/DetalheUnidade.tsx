import { useParams } from 'react-router';
import { useUnidade } from '../api/consultas';
import { Carregando, Erro } from '../componentes/Estado';
import { IconeAvisoCheio, IconeInfo, IconeMapa, IconeRelogio, IconeRota, IconeTelefone } from '../componentes/Icones';
import { Cabecalho } from '../componentes/Layout';
import { linkRota } from '../componentes/CartaoUnidade';

export function DetalheUnidade() {
  const id = Number(useParams().idUnidade);
  const unidade = useUnidade(id);

  if (unidade.isPending) return <><Cabecalho titulo="Unidade de saúde" voltar /><Carregando /></>;
  if (unidade.isError) return <><Cabecalho titulo="Unidade de saúde" voltar /><Erro erro={unidade.error} tentarDeNovo={() => unidade.refetch()} /></>;

  const u = unidade.data;

  return (
    <>
      <Cabecalho titulo="Unidade de saúde" voltar />
      <section className="secao pilha">
        <div className="cartao">
          <h2 className="titulo-unidade">{u.nome}</h2>
          <ul className="info-unidade">
            <li><IconeMapa /><span>{u.endereco}{u.distritoSanitario ? ` · ${u.distritoSanitario}` : ''}</span></li>
            <li><IconeRelogio /><span>{u.horarioFuncionamento ?? 'Horário: confirme por telefone antes de ir.'}</span></li>
            {u.telefone && (
              <li><IconeTelefone /><a className="link" href={`tel:${u.telefone.replace(/\D/g, '')}`}>{u.telefone}</a></li>
            )}
            <li><IconeInfo /><span>{u.possuiSalaVacina ? 'Tem sala de vacina' : 'Não tem sala de vacina'}</span></li>
          </ul>
          <a className="botao botao-primario" href={linkRota(u)} target="_blank" rel="noreferrer">
            <IconeRota /> Ver o caminho até a unidade
          </a>
        </div>
        <p className="aviso aviso-info"><IconeAvisoCheio /><span>{u.avisoPortaAberta}</span></p>
      </section>
    </>
  );
}
