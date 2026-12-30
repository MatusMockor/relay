import type { FakeProvider } from './model';

type FakeModel = FakeProvider['models'][number];

const SEARCH_LIMIT = 8;

const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const offered = ({ models, unlistedModels = [] }: FakeProvider): FakeModel[] => [
  ...models,
  ...unlistedModels,
];

const textOf = ({ id, label }: FakeModel): string => fold(`${id} ${label ?? id}`);

const modelTerms = (provider: FakeProvider, search: string): string[] => {
  const { displayName, driverKind, providerInstanceId } = provider;
  const name = fold(`${providerInstanceId} ${driverKind} ${displayName ?? ''}`);
  const words = new Set([...name.split(/\s+/), ...name.split(/[^\p{L}\p{N}]+/u)]);
  return fold(search)
    .split(/\s+/)
    .filter((term) => term !== '' && !words.has(term))
    .filter(
      (term) =>
        !name.includes(term) || offered(provider).some((model) => textOf(model).includes(term)),
    );
};

const listing = (provider: FakeProvider, models: FakeModel[], omitted: number) => {
  const { unlistedModels: _unlisted, ...answer } = provider;
  return { ...answer, models, ...(omitted === 0 ? {} : { omittedModels: omitted }) };
};

export const offersModel = (provider: FakeProvider, model: string): boolean =>
  offered(provider).some(({ id }) => id === model);

export const listModels = (provider: FakeProvider, search = '') => {
  const terms = modelTerms(provider, search);
  if (terms.length === 0) {
    const omitted = provider.omittedModels ?? provider.unlistedModels?.length ?? 0;
    return listing(provider, provider.models, omitted);
  }
  const matches = offered(provider).filter((model) =>
    terms.every((term) => textOf(model).includes(term)),
  );
  const listed = matches.slice(0, SEARCH_LIMIT);
  return listing({ ...provider, omittedModels: undefined }, listed, matches.length - listed.length);
};
