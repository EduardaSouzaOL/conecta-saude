import { useEffect, useRef, type ReactNode } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Ponto } from '../api/consultas';
import type { UnidadeNoMapa } from '../api/tipos';

const RECIFE: L.LatLngTuple = [-8.0476, -34.877];
/** A partir deste zoom os postos viram pinos; de longe são pontos, para não se cobrirem. */
const ZOOM_PERTO = 14;
/** Com a localização da pessoa, o mapa enquadra ela e estas tantas unidades mais próximas. */
const VIZINHAS = 5;

function icone(selecionado: boolean, perto: boolean) {
  if (!selecionado && !perto) {
    return L.divIcon({ className: 'pino pino-ponto', html: '<span></span>', iconSize: [24, 24], iconAnchor: [12, 12] });
  }
  const t = selecionado ? 44 : 30;
  return L.divIcon({
    className: selecionado ? 'pino pino-gota pino-selecionado' : 'pino pino-gota',
    html: `<span style="width:${t}px;height:${t}px"><svg viewBox="0 0 24 24" width="${t / 2}" height="${t / 2}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg></span>`,
    iconSize: [t, t],
    iconAnchor: [t / 2, t],
  });
}

/**
 * Mapa (Leaflet + OpenStreetMap). A lista da tela traz as mesmas unidades, para quem não usa o mapa.
 * Tocar no pino seleciona a unidade.
 */
export function MapaUnidades({
  unidades,
  ponto,
  selecionada,
  aoSelecionar,
  className = 'mapa',
  children,
}: {
  unidades: UnidadeNoMapa[];
  ponto: Ponto | null;
  selecionada?: number | null;
  aoSelecionar: (id: number) => void;
  className?: string;
  children?: ReactNode;
}) {
  const elemento = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const camada = useRef<L.LayerGroup | null>(null);
  const marcadores = useRef(new Map<number, L.Marker>());

  useEffect(() => {
    if (!elemento.current || mapa.current) return;
    const m = L.map(elemento.current, { zoomControl: false, attributionControl: true }).setView(RECIFE, 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    camada.current = L.layerGroup().addTo(m);
    mapa.current = m;
    return () => {
      m.remove();
      mapa.current = null;
    };
  }, []);

  // os postos e o enquadramento: só mudam com a lista ou com a localização, não com a escolha
  useEffect(() => {
    const m = mapa.current;
    const c = camada.current;
    if (!m || !c) return;
    c.clearLayers();
    marcadores.current.clear();
    const pontos: L.LatLngTuple[] = [];
    for (const u of unidades) {
      if (u.latitude == null || u.longitude == null) continue;
      const escolher = () => aoSelecionar(u.id);
      const marcador = L.marker([u.latitude, u.longitude], { icon: icone(false, false), title: u.nome, alt: u.nome });
      marcador.on('click', escolher);
      marcador.on('keypress', (e) => {
        if ((e as L.LeafletKeyboardEvent).originalEvent.key === 'Enter') escolher();
      });
      marcador.addTo(c);
      marcadores.current.set(u.id, marcador);
      pontos.push([u.latitude, u.longitude]);
    }
    let enquadrar = pontos;
    if (ponto) {
      L.circleMarker([ponto.lat, ponto.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#1d6fe0', fillOpacity: 1 })
        .bindTooltip('Você está aqui')
        .addTo(c);
      // a API já devolve as unidades da mais próxima para a mais distante
      enquadrar = [[ponto.lat, ponto.lng], ...pontos.slice(0, VIZINHAS)];
    }
    if (enquadrar.length > 0) m.fitBounds(L.latLngBounds(enquadrar), { padding: [28, 28], maxZoom: 15 });
  }, [unidades, ponto, aoSelecionar]);

  // o desenho de cada posto, conforme a escolha e o zoom
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    const desenhar = () => {
      const perto = m.getZoom() >= ZOOM_PERTO;
      for (const [id, marcador] of marcadores.current) {
        marcador.setIcon(icone(id === selecionada, perto));
        marcador.setZIndexOffset(id === selecionada ? 1000 : 0);
      }
    };
    desenhar();
    m.on('zoomend', desenhar);
    return () => {
      m.off('zoomend', desenhar);
    };
  }, [unidades, ponto, selecionada, aoSelecionar]);

  return (
    <div className="mapa-moldura">
      <div ref={elemento} className={className} role="region" aria-label="Mapa das unidades de saúde" />
      {children}
    </div>
  );
}
