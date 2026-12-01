import { useState } from 'react';
import { useDependencies } from '../composition/dependencies-context';
import { textParts } from './text-links';
import { type Paragraph, paragraphsOf } from './text-paragraphs';

function TextLink({ url }: { readonly url: string }) {
  const { platform } = useDependencies();
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        event.preventDefault();
        platform.openExternal(url);
      }}
    >
      {url}
    </a>
  );
}

function Line({ text }: { readonly text: string }) {
  return textParts(text).map((part, index) =>
    part.link ? <TextLink key={index} url={part.text} /> : part.text,
  );
}

function Paragraphs({ paragraphs }: { readonly paragraphs: readonly Paragraph[] }) {
  return paragraphs.map((lines, index) => (
    <p key={index}>
      {lines.map((line, lineIndex) => (
        <span key={lineIndex}>
          {lineIndex > 0 ? <br /> : null}
          <Line text={line} />
        </span>
      ))}
    </p>
  ));
}

export function PlainTextMail({ text }: { readonly text: string }) {
  const [showQuoted, setShowQuoted] = useState(false);
  const own = paragraphsOf(text, false);
  const quoted = paragraphsOf(text, true);
  const foldable = quoted.length > 0 && own.length > 0;
  return (
    <div className="m-text">
      <Paragraphs paragraphs={own} />
      {foldable ? (
        <button
          type="button"
          className="m-text-button"
          aria-expanded={showQuoted}
          onClick={() => {
            setShowQuoted((shown) => !shown);
          }}
        >
          {showQuoted ? 'Skryť citovaný text' : 'Zobraziť citovaný text'}
        </button>
      ) : null}
      {quoted.length > 0 && (showQuoted || !foldable) ? (
        <blockquote>
          <Paragraphs paragraphs={quoted} />
        </blockquote>
      ) : null}
    </div>
  );
}
