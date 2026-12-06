/**
 * Types text out one character at a time using CSS only.
 * The full text is in the HTML from the start (good for SEO, no layout shift,
 * no JS needed); each character just fades in after its own delay.
 */
export function Typewriter({
  text,
  startDelay = 250,
  step = 45,
}: {
  text: string;
  startDelay?: number;
  step?: number;
}) {
  let i = 0;
  const words = text.split(" ");
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, w) => (
          <span key={w}>
            <span className="inline-block whitespace-nowrap">
              {Array.from(word).map((ch, c) => (
                <span
                  key={c}
                  className="tw-char"
                  style={{ animationDelay: `${startDelay + i++ * step}ms` }}
                >
                  {ch}
                </span>
              ))}
            </span>
            {w < words.length - 1 ? (i++, " ") : null}
          </span>
        ))}
      </span>
    </>
  );
}
