import { Link } from 'react-router';
import { useSituacao } from '../api/consultas';
import { Cabecalho } from '../componentes/Layout';
import { usePessoaAtiva } from '../sessao/usePessoaAtiva';

/** Como atualizar a caderneta (RF08): o caminho é a unidade de saúde. */
export function AtualizarCaderneta() {
  const { pessoa } = usePessoaAtiva();
  // o prazo para a dose aparecer vem escrito pela API: um número só, em um lugar só
  const prazo = useSituacao(pessoa?.id).data?.avisos.find((a) => a.codigo === 'ATRASO_REGISTRO');
  return (
    <>
      <Cabecalho titulo="Atualizar a caderneta" voltar />
      <section className="secao texto-corrido">
        <h2 className="titulo-secao">Tem dose no cartão físico que não aparece aqui?</h2>
        <ol className="passos">
          <li>Separe o seu cartão de vacina (ou o da criança) e um documento com foto.</li>
          <li>Vá a qualquer unidade de saúde com sala de vacina.</li>
          <li>Peça para transcrever as doses do cartão para o sistema.</li>
          {prazo && <li>{prazo.mensagem}</li>}
        </ol>
        <Link to="/mapa" className="botao botao-primario">Encontrar uma unidade perto de mim</Link>
        <p>A unidade não quis atualizar? <Link to="/ouvidoria" className="link">Fale com a ouvidoria</Link></p>
      </section>
    </>
  );
}
