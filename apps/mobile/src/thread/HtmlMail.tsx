import { buildMailDocument, MAIL_FRAME_SANDBOX, useFrameHeight } from '@relay/client/mail-html';
import { Icon } from '@relay/ui';
import { useMemo, useRef, useState } from 'react';
import type { ReadyMail } from './prepare-mail';

export interface HtmlMailProps {
  readonly mail: ReadyMail;
  readonly title: string;
}

export function HtmlMail({ mail, title }: HtmlMailProps) {
  const [allowRemote, setAllowRemote] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const { height, onLoad } = useFrameHeight(frame);
  const page = useMemo(
    () => (allowRemote ? buildMailDocument(mail.html, true) : mail.blockedPage),
    [mail, allowRemote],
  );
  return (
    <div className="m-html">
      {mail.remote && !allowRemote ? (
        <div className="m-note" role="note">
          <Icon name="image" size={18} />
          <p>Obrázky z internetu sú zablokované, aby odosielateľ nevidel, že si mail otvoril.</p>
          <button
            type="button"
            className="m-text-button"
            onClick={() => {
              setAllowRemote(true);
              frame.current?.focus({ preventScroll: true });
            }}
          >
            Zobraziť obrázky
          </button>
        </div>
      ) : null}
      <iframe
        ref={frame}
        title={title}
        sandbox={MAIL_FRAME_SANDBOX}
        referrerPolicy="no-referrer"
        srcDoc={page}
        style={{ height }}
        onLoad={onLoad}
      />
    </div>
  );
}
