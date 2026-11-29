import { Link, useSearchParams } from 'react-router';
import { useSituacao } from '../api/consultas';
import type { VacinaSituacao } from '../api/tipos';
import { AbasSituacao } from '../componentes/AbasSituacao';
import { Avisos } from '../componentes/Avisos';
import { CartaoVacina } from '../componentes/CartaoVacina';
import { Carregando, Erro, Vazio } from '../componentes/Estado';
import { IconeAvisoCheio } from '../componentes/Icones';
import { Cabecalho } from '../componentes/Layout';
import { SeletorPessoa } from '../componentes/SeletorPessoa';
import { usePessoaAtiva } from '../sessao/usePessoaAtiva';
import { dataHoraBr } from '../util/datas';
import { ABAS, abaDoSlug, primeiraAbaComVacina, vacinasDaAba } from '../util/situacao';

function Cartoes({ idPessoa, vacinas }: { idPessoa: number; vacinas: VacinaSituacao[] }) {
  return (
    <ul className="lista-cartoes">
      {vacinas.map((v) => (
        <li key={v.vacina.id}>
          <CartaoVacina idPessoa={idPessoa} vacina={v} />
        </li>
      ))}
    </ul>
  );
}

/** Minha Vacinação (protótipo): aviso da caderneta, abas e cartões das vacinas. */
export function MinhaVacinacao() {
  const [params, setParams] = useSearchParams();
  const { pessoa } = usePessoaAtiva();
  const situacao = useSituacao(pessoa?.id);

  const titulo = 'Minha Vacinação';
  if (!pessoa || situacao.isPending) return <><Cabecalho titulo={titulo} /><Carregando /></>;
  if (situacao.isError) return <><Cabecalho titulo={titulo} /><Erro erro={situacao.error} tentarDeNovo={() => situacao.refetch()} /></>;

  const { vacinas, avisos, dataUltimaAtualizacao } = situacao.data;
  const aba = params.get('aba') ? abaDoSlug(params.get('aba')) : primeiraAbaComVacina(vacinas);
  const { noPrazo, encerradas } = vacinasDaAba(vacinas, aba);

  return (
    <>
      <Cabecalho titulo={titulo}>
        <SeletorPessoa />
      </Cabecalho>
      <AbasSituacao aba={aba} aoTrocar={(s) => setParams({ aba: ABAS[s].slug }, { replace: true })} idPainel="painel-vacinas" />

      <div id="painel-vacinas" role="tabpanel" aria-labelledby={`aba-painel-vacinas-${aba}`} className="secao pilha">
        {aba === 'ATRASADA' && (
          <div className="aviso aviso-info">
            <IconeAvisoCheio />
            <p>
              Leve seu cartão de vacinas à UBS para atualizar o registro.{' '}
              <Link to="/atualizar-caderneta" className="link-inline">saiba mais</Link>
            </p>
          </div>
        )}
        <p className="intro">{ABAS[aba].intro}</p>
        {noPrazo.length === 0 ? <Vazio>{ABAS[aba].vazio}</Vazio> : <Cartoes idPessoa={pessoa.id} vacinas={noPrazo} />}

        {encerradas.length > 0 && (
          <section className="prazo" aria-labelledby="titulo-fora">
            <h2 id="titulo-fora">Converse na unidade de saúde</h2>
            <p>A idade indicada para estas vacinas já passou. Na unidade, o profissional vê se ainda é preciso tomar.</p>
            <Cartoes idPessoa={pessoa.id} vacinas={encerradas} />
          </section>
        )}

        <p className="atualizacao">
          {dataUltimaAtualizacao ? `Histórico atualizado em ${dataHoraBr(dataUltimaAtualizacao)}.` : 'Ainda não há vacinas registradas.'}{' '}
          <Link to="/historico" className="link">Ver histórico</Link>
        </p>
        <Avisos avisos={avisos} compacto />
      </div>
    </>
  );
}
