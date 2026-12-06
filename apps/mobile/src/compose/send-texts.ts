export const UNSENT_TITLE = 'Neodoslaný mail';
export const MAYBE_SENT_TITLE = 'Mail možno neodišiel';
export const MAYBE_SENT_WARNING =
  'Tento mail mohol už odísť. Ak ho odošleš znova, príjemca ho môže dostať dvakrát.';

export const unsentTitleOf = ({ maybeSent }: { readonly maybeSent: boolean }): string =>
  maybeSent ? MAYBE_SENT_TITLE : UNSENT_TITLE;
