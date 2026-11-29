import { useMutation, useQuery } from '@tanstack/react-query';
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

/** Só com login gov.br (D22): não pede quando a pessoa não tem o recurso. */
export function useOuvidoria(liberada: boolean) {
  return useQuery({ queryKey: ['ouvidoria'], enabled: liberada, queryFn: () => exigir(api.GET('/v1/ouvidoria')) });
}

/** Carteira em PDF (só com login gov.br): gerada na hora, não fica guardada (RNF04). */
export function useCarteiraPdf() {
  return useMutation({
    mutationFn: (idPessoa: number) =>
      exigir(api.GET('/v1/pessoas/{idPessoa}/carteira.pdf', { params: { path: { idPessoa } }, parseAs: 'blob' })),
  });
}

export function useCampanhas(idPessoa: number | undefined) {
  return useQuery({
    queryKey: ['campanhas', idPessoa],
    enabled: idPessoa != null,
    queryFn: () => exigir(api.GET('/v1/campanhas', { params: { query: { vigentes: true, idPessoa } } })),
  });
}

export function useVacinas() {
  return useQuery({ queryKey: ['vacinas'], staleTime: Infinity, queryFn: () => exigir(api.GET('/v1/vacinas')) });
}

export interface Ponto {
  lat: number;
  lng: number;
}

export function useUnidades(vacina: number | undefined, ponto: Ponto | null) {
  return useQuery({
    queryKey: ['unidades', vacina, ponto?.lat, ponto?.lng],
    queryFn: () =>
      exigir(api.GET('/v1/unidades', { params: { query: { vacina, lat: ponto?.lat, lng: ponto?.lng } } })),
  });
}

export function useUnidade(idUnidade: number) {
  return useQuery({
    queryKey: ['unidade', idUnidade],
    queryFn: () => exigir(api.GET('/v1/unidades/{idUnidade}', { params: { path: { idUnidade } } })),
  });
}
