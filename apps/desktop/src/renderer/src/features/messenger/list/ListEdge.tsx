import type { OlderMessages } from './use-older-messages';

export function ListEdge({ older }: { readonly older: OlderMessages }) {
  if (older.loading) {
    return (
      <div className="cm-edge" role="status">
        Načítavam staršie správy…
      </div>
    );
  }
  if (!older.failed) {
    return null;
  }
  return (
    <div className="cm-edge" role="alert">
      Staršie správy sa nepodarilo načítať.
      <button type="button" onClick={older.load}>
        Skúsiť znova
      </button>
    </div>
  );
}
