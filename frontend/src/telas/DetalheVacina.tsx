import { Link, useParams, useSearchParams } from 'react-router';
import { useDetalheVacina, useEu, useUnidades } from '../api/consultas';
import type { DoseNaTrilha } from '../api/tipos';
import { Avisos } from '../componentes/Avisos';
import { DISPONIBILIDADE, linkRota } from '../componentes/CartaoUnidade';
import { DataPrevista } from '../componentes/DataPrevista';
import { Carregando, Erro } from '../componentes/Estado';
import { IconeCheck, IconeMapa, IconeRelogio, IconeRota } from '../componentes/Icones';
import { Cabecalho } from '../componentes/Layout';
import { MapaUnidades } from '../componentes/MapaUnidades';
import { Orientacoes } from '../componentes/Orientacoes';
import { Ressalvas } from '../componentes/Ressalvas';
import { dataBr, dataHoraBr } from '../util/datas';
import { ESTADOS, explicacaoDose, rotuloDose } from '../util/situacao';
import { capitalizar, primeiroNome } from '../util/texto';

function Marco({ dose, destacado }: { dose: DoseNaTrilha; destacado: boolean }) {
  return (
    <li className={`marco marco-${ESTADOS[dose.estado].cor}${destacado ? ' marco-atual' : ''}`} aria-current={destacado ? 'step' : undefined}>
      <span className="marco-ponto" aria-hidden="true">
        {dose.estado === 'TOMADA' ? <IconeCheck /> : dose.estado === 'ATRASADA' || dose.estado === 'DISPONIVEL' ? <IconeRelogio /> : null}
      </span>
      <div className="marco-corpo">
        <p className="marco-titulo">{capitalizar(dose.nomeDose)} - {rotuloDose(dose)}</p>
        <div className="marco-texto">
          {dose.registro ? (
            <>
              <p>{dataBr(dose.registro.dataAplicacao)}</p>
              {dose.registro.unidade && <p>{dose.registro.unidade.nome}</p>}
              {dose.registro.transcricao && <p>Transcrito do cartão físico</p>}
            </>
          ) : (
            <p>
              {explicacaoDose(dose)}
              {dose.estado === 'AGUARDANDO' && ' Você recebe um lembrete quando puder tomar.'}
            </p>
          )}
          <Orientacoes orientacoes={dose.orientacoes} />
        </div>
      </div>
    </li>
  );
}

/** Acompanhamento da vacina (protótipo): protocolo em linha do tempo, registros e onde tomar. */
export function DetalheVacina() {
  const params = useParams();
  const idPessoa = Number(params.idPessoa);
  const idVacina = Number(params.idVacina);
  const [busca] = useSearchParams();
  const doseDestacada = Number(busca.get('dose'));
  const eu = useEu();
  const detalhe = useDetalheVacina(idPessoa, idVacina);
  const unidades = useUnidades(idVacina, null);

  if (detalhe.isPending) return <><Cabecalho titulo="Vacina" voltar /><Carregando /></>;
  if (detalhe.isError) return <><Cabecalho titulo="Vacina" voltar /><Erro erro={detalhe.error} tentarDeNovo={() => detalhe.refetch()} /></>;

  const v = detalhe.data;
  const pessoa = [eu.data?.pessoa, ...(eu.data?.dependentes.map((d) => d.pessoa) ?? [])].find((p) => p?.id === idPessoa);
  const unidade = unidades.data?.unidades.find((u) => u.disponibilidadeVacina === 'DISPONIVEL') ?? unidades.data?.unidades[0];

  return (
    <>
      <Cabecalho titulo={v.vacina.nome} voltar />
      <section className="secao pilha">
        {pessoa && <p className="intro">Caderneta de {primeiroNome(pessoa.nome)} · {v.nomeEsquema}</p>}
        {v.doencas.length > 0 && (
          <p className="doencas"><span>Protege contra: </span>{v.doencas.map((d) => d.nome).join(', ')}</p>
        )}
        {v.periodicidadeTexto && (
          <p className="intro">
            {v.periodicidadeTexto}
            {v.dataUltimaDose && ` · Última dose registrada em ${dataBr(v.dataUltimaDose)}`}
          </p>
        )}
        <DataPrevista data={v.dataPrevistaAtraso} />
        {v.proximaDataDisponivel && <p className="intro">Próxima dose liberada no dia {dataBr(v.proximaDataDisponivel)}.</p>}
        <h2 className="titulo-protocolo">Protocolo</h2>
        <ol className="linha-tempo">
          {v.protocolo.map((d) => <Marco key={d.idDose} dose={d} destacado={d.idDose === doseDestacada} />)}
        </ol>

        {v.registros.length > 0 && (
          <div className="cartao">
            <h2 className="titulo-secao-pequeno">Registros</h2>
            {v.registros.map((r) => (
              <dl key={r.id} className="dados">
                <dt>Data</dt><dd>{dataBr(r.dataAplicacao)}</dd>
                <dt>Dose</dt><dd>{r.dose.descricao ?? r.dose.codigo}</dd>
                <dt>Vacina aplicada</dt><dd>{r.imunobiologico.descricao ?? r.imunobiologico.codigo}</dd>
                <dt>Unidade</dt><dd>{r.unidade?.nome ?? 'Não informada'}</dd>
                <dt>Lote</dt><dd>{r.lote ?? 'Não informado'}</dd>
                <dt>Fabricante</dt><dd>{r.fabricante?.nome ?? 'Não informado'}</dd>
                <dt>Origem</dt><dd>{r.transcricao ? 'Transcrito do cartão físico' : 'Registro da unidade de saúde'}</dd>
              </dl>
            ))}
          </div>
        )}

        {v.podeVerOndeTomar && unidade && (
          <article className="cartao cartao-ubs">
            <h2 className="titulo-secao-pequeno">
              <Link to={`/unidades/${unidade.id}?vacina=${idVacina}`}>{unidade.nome}</Link>
            </h2>
            <MapaUnidades unidades={[unidade]} ponto={null} className="mapa mapa-mini" />
            <ul className="unidade-info">
              <li><IconeMapa />{unidade.endereco}</li>
            </ul>
            {unidade.disponibilidadeVacina && (
              <p className={`eyebrow eyebrow-${DISPONIBILIDADE[unidade.disponibilidadeVacina].cor}`}>
                {DISPONIBILIDADE[unidade.disponibilidadeVacina].rotulo}
              </p>
            )}
            <Ressalvas textos={[unidade.observacaoDisponibilidade]} />
            <a className="botao botao-primario" href={linkRota(unidade)} target="_blank" rel="noreferrer">
              <IconeRota /> Veja o caminho para a unidade
            </a>
            <Link to="/mapa" className="botao botao-contorno">Veja onde tomar essa vacina</Link>
          </article>
        )}

        {v.dataUltimaAtualizacao && <p className="atualizacao">Histórico atualizado em {dataHoraBr(v.dataUltimaAtualizacao)}.</p>}
        <Avisos avisos={v.avisos} />
      </section>
    </>
  );
}
