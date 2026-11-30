// The key words of a heading, picked out in colour: the colour wipes across
// them from left to right when the heading comes into view (www.css .ww-ink;
// it runs when an ancestor gains .is-in, which Reveal adds). Headings are
// editable in the owner's copy editor, so if the phrase isn't in the text any
// more, the last two words are used instead.

export function Inked({ text, phrase, colour, now = false }: { text: string; phrase?: string; colour?: string; now?: boolean }) {
  let at = phrase ? text.indexOf(phrase) : -1;
  let len = phrase?.length ?? 0;
  if (at < 0) {
    const m = text.match(/(\S+\s+\S+?)([.!?…]*)\s*$/);
    if (!m || m.index === undefined) return <>{text}</>;
    at = m.index;
    len = m[1].length;
  }
  return (
    <>
      {text.slice(0, at)}
      <span className={`ww-ink ${now ? "ww-ink-now" : ""}`} style={colour ? ({ "--ink": colour } as React.CSSProperties) : undefined}>
        {text.slice(at, at + len)}
      </span>
      {text.slice(at + len)}
    </>
  );
}
