import { useState } from 'react';
import { useNavigate } from 'react-router';
import { usePessoasDemo } from '../api/consultas';
import { Carregando, Erro } from '../componentes/Estado';
import { useSessao } from '../sessao/Sessao';
import { primeiroNome } from '../util/texto';

const FORMAS = [
  { valor: 'tokenGovBr', rotulo: 'Conta gov.br' },
  { valor: 'tokenEmail', rotulo: 'E-mail' },
] as const;

/**
 * Entrada da demonstração (protótipo "Entrar Como"): no lugar do login do Conecta (CPF ou gov.br),
 * escolhe uma das pessoas fictícias que a API lista, e a forma de entrada (D22).
 */
export function Entrar() {
  const { entrar } = useSessao();
  const navegar = useNavigate();
  const demo = usePessoasDemo();
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [forma, setForma] = useState<(typeof FORMAS)[number]['valor']>('tokenGovBr');
  const pessoas = demo.data?.pessoas ?? [];
  const pessoa = pessoas.find((p) => p.id === escolhida) ?? pessoas[0];

  return (
    <div className="app">
      <main className="conteudo entrar">
        <div className="entrar-marca" aria-hidden="true">
          <span className="entrar-logo">ConectaSaúde</span>
          <span className="entrar-cidade">Recife</span>
        </div>
        <h1>Bem-vindo(a)</h1>
        {demo.isPending && <Carregando />}
        {demo.isError && <Erro erro={demo.error} tentarDeNovo={() => demo.refetch()} />}
        {pessoa && (
          <form
            className="entrar-form"
            onSubmit={(e) => {
              e.preventDefault();
              entrar(pessoa[forma]);
              navegar('/conecta', { replace: true });
            }}
          >
            <fieldset>
              <legend>Forma de entrada</legend>
              <div className="seletor-pessoa">
                {FORMAS.map((f) => (
                  <label key={f.valor} className={f.valor === forma ? 'chip chip-opcao chip-ativo' : 'chip chip-opcao'}>
                    <input type="radio" name="forma" className="sr-only" checked={f.valor === forma} onChange={() => setForma(f.valor)} />
                    {f.rotulo}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Entrar como (demonstração)</legend>
              <ul className="personas">
                {pessoas.map((p) => (
                  <li key={p.id}>
                    <label className={p.id === pessoa.id ? 'persona persona-ativa' : 'persona'}>
                      <input type="radio" name="persona" value={p.id} checked={p.id === pessoa.id} onChange={() => setEscolhida(p.id)} />
                      <span className="persona-avatar" aria-hidden="true">{primeiroNome(p.nome).charAt(0)}</span>
                      <span className="persona-texto">
                        <strong>{p.nome}</strong>
                        <span>{p.idade} · {p.resumo}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <button type="submit" className="botao botao-primario">Fazer Login</button>
            <p className="entrar-nota">{demo.data?.aviso}</p>
          </form>
        )}
      </main>
    </div>
  );
}
