import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, exigir } from './cliente';

export function useEu() {
  return useQuery({ queryKey: ['eu'], queryFn: () => exigir(api.GET('/v1/eu')) });
}

export function useLembretes() {
  return useQuery({ queryKey: ['eu', 'lembretes'], queryFn: () => exigir(api.GET('/v1/eu/lembretes')) });
}

export function useSituacao(idPessoa: number | undefined) {
  return useQuery({
    queryKey: ['situacao', idPessoa],
    enabled: idPessoa != null,
    queryFn: () => exigir(api.GET('/v1/pessoas/{idPessoa}/situacao-vacinal', { params: { path: { idPessoa: idPessoa! } } })),
  });
}

export function useRegistros(idPessoa: number | undefined) {
  return useQuery({
    queryKey: ['registros', idPessoa],
    enabled: idPessoa != null,
    queryFn: () => exigir(api.GET('/v1/pessoas/{idPessoa}/registros', { params: { path: { idPessoa: idPessoa! } } })),
  });
}

export function useDetalheVacina(idPessoa: number, idVacina: number) {
  return useQuery({
    queryKey: ['vacina', idPessoa, idVacina],
    queryFn: () =>
      exigir(api.GET('/v1/pessoas/{idPessoa}/vacinas/{idVacina}', { params: { path: { idPessoa, idVacina } } })),
  });
}

/** Pessoas fictícias da tela "Entrar como" (só existe nos perfis de demonstração). */
export function usePessoasDemo() {
  return useQuery({ queryKey: ['demo'], staleTime: Infinity, queryFn: () => exigir(api.GET('/v1/demo/pessoas')) });
}

/** Canais da ouvidoria (RF23, D27): abertos a todos. */
export function useOuvidoria() {
  return useQuery({ queryKey: ['ouvidoria'], queryFn: () => exigir(api.GET('/v1/ouvidoria')) });
}

// PDFs gerados na hora, só com login gov.br; não ficam guardados (RNF04).
// o tipo gerado descreve o corpo binário como texto; com parseAs 'blob' chega um Blob
const exigirPdf = async (chamada: Parameters<typeof exigir>[0]) => (await exigir(chamada)) as unknown as Blob;

export const buscarCarteiraPdf = (idPessoa: number) =>
  exigirPdf(api.GET('/v1/pessoas/{idPessoa}/carteira.pdf', { params: { path: { idPessoa } }, parseAs: 'blob' }));

export const buscarComprovantePdf = (idPessoa: number, idVacina: number) =>
  exigirPdf(
    api.GET('/v1/pessoas/{idPessoa}/vacinas/{idVacina}/comprovante.pdf', {
      params: { path: { idPessoa, idVacina } },
      parseAs: 'blob',
    }),
  );

export function useCampanhas(idPessoa: number | undefined) {
  return useQuery({
    queryKey: ['campanhas', idPessoa],
    enabled: idPessoa != null,
    queryFn: () => exigir(api.GET('/v1/campanhas', { params: { query: { vigentes: true, idPessoa } } })),
  });
}

export interface Ponto {
  lat: number;
  lng: number;
}

export function useUnidades(ponto: Ponto | null) {
  return useQuery({
    queryKey: ['unidades', ponto?.lat, ponto?.lng],
    queryFn: () => exigir(api.GET('/v1/unidades', { params: { query: { lat: ponto?.lat, lng: ponto?.lng } } })),
    // com a localização, a lista anterior fica na tela até a nova chegar, e o mapa não é recriado
    placeholderData: keepPreviousData,
  });
}

export function useUnidade(idUnidade: number) {
  return useQuery({
    queryKey: ['unidade', idUnidade],
    queryFn: () => exigir(api.GET('/v1/unidades/{idUnidade}', { params: { path: { idUnidade } } })),
  });
}
