import { useState } from 'react';
import { useUnidades, type Ponto } from '../api/consultas';
import { CartaoUnidade } from '../componentes/CartaoUnidade';
import { Carregando, Erro, Vazio } from '../componentes/Estado';
import { IconeAlvo, IconeAvisoCheio, IconeMapa } from '../componentes/Icones';
import { Cabecalho } from '../componentes/Layout';
import { MapaUnidades } from '../componentes/MapaUnidades';

/** Mapa (protótipo "Mapa"): local da pessoa, todos os postos, o posto escolhido e a lista (D28). */
export function Mapa() {
  const [ponto, setPonto] = useState<Ponto | null>(null);
  const [localizando, setLocalizando] = useState(false);
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [selecionada, setSelecionada] = useState<number | null>(null);
  const unidades = useUnidades(ponto);

  function pertoDeMim() {
    if (!navigator.geolocation) {
      setErroLocal('Este aparelho não informa a localização.');
      return;
    }
    setLocalizando(true);
    setErroLocal(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPonto({ lat: p.coords.latitude, lng: p.coords.longitude });
        setLocalizando(false);
      },
      () => {
        setErroLocal('Não conseguimos sua localização. Veja a lista abaixo ou permita o acesso à localização.');
        setLocalizando(false);
      },
      { timeout: 10000 },
    );
  }

  const lista = unidades.data?.unidades ?? [];
  const destaque = lista.find((u) => u.id === selecionada);

  return (
    <>
      <Cabecalho titulo="Onde vacinar" />
      <section className="secao pilha">
        <button type="button" className="local" onClick={pertoDeMim} disabled={localizando}>
          <IconeMapa />
          {localizando ? 'Procurando você…' : ponto ? 'Perto de você' : 'Usar minha localização'}
        </button>
        {erroLocal && <p className="erro-campo" role="alert">{erroLocal}</p>}
        <div className="linha-titulo">
          <h2 className="titulo-secao">Postos próximos</h2>
          <span className="detalhe">{lista.length} postos</span>
        </div>
        {unidades.isPending && <Carregando />}
        {unidades.isError && <Erro erro={unidades.error} tentarDeNovo={() => unidades.refetch()} />}
        {unidades.data && (
          <>
            <MapaUnidades unidades={lista} ponto={ponto} selecionada={selecionada} aoSelecionar={setSelecionada}>
              <button type="button" className="mapa-botao mapa-local" aria-label="Mostrar as mais perto de mim" onClick={pertoDeMim}>
                <IconeAlvo />
              </button>
            </MapaUnidades>
            {destaque && (
              <div className="cartao">
                <CartaoUnidade unidade={destaque} eyebrow="Posto selecionado" />
              </div>
            )}
            <p className="aviso aviso-info"><IconeAvisoCheio /><span>{unidades.data.avisoPortaAberta}</span></p>
            {lista.length === 0 ? (
              <Vazio>Nenhuma unidade encontrada.</Vazio>
            ) : (
              <ul className="lista-unidades">
                {lista.filter((u) => u !== destaque).map((u) => (
                  <li key={u.id}>
                    <CartaoUnidade unidade={u} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </>
  );
}
