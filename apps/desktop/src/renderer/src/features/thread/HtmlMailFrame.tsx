import {
  buildMailDocument,
  hasRemoteImages,
  MAIL_FRAME_SANDBOX,
  mailLook,
  useFrameHeight,
  useMailPalette,
} from '@relay/client/mail-html';
import { Icon } from '@relay/ui';
import { useMemo, useRef, useState } from 'react';
import { MAIL_PALETTE_TOKENS } from './mail-palette-tokens';
import { useFrameHistoryInputs } from './use-frame-history-inputs';

export function HtmlMailFrame({ html, title }: { readonly html: string; readonly title: string }) {
  const [allowRemote, setAllowRemote] = useState(false);
  const ref = useRef<HTMLIFrameElement>(null);
  const { height, onLoad } = useFrameHeight(ref);
  const listenForHistory = useFrameHistoryInputs(ref);
  const remote = hasRemoteImages(html);
  const palette = useMailPalette(MAIL_PALETTE_TOKENS);
  const look = useMemo(() => mailLook(html, palette), [html, palette]);
  const page = useMemo(
    () => buildMailDocument(html, { allowRemote, look }),
    [html, allowRemote, look],
  );
  return (
    <div className="html-mail">
      {remote && !allowRemote ? (
        <div className="img-note" role="note">
          <Icon name="image" />
          <span>
            Obrázky z internetu sú zablokované, aby odosielateľ nevidel, že si mail otvoril.
          </span>
          <button
            type="button"
            onClick={() => {
              setAllowRemote(true);
            }}
          >
            Zobraziť obrázky
          </button>
        </div>
      ) : null}
      <iframe
        ref={ref}
        title={title}
        sandbox={MAIL_FRAME_SANDBOX}
        referrerPolicy="no-referrer"
        srcDoc={page}
        data-kind={look.kind}
        data-scheme={look.palette.scheme}
        style={{ height }}
        onLoad={() => {
          onLoad();
          listenForHistory();
        }}
      />
    </div>
  );
}
