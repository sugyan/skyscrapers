import { isValidElement } from "react";
import { defaultMessages, type Messages } from "../messages/default-messages";

function mark(value: unknown): unknown {
  if (typeof value === "function") {
    return (...args: unknown[]) => mark(value(...args));
  }
  if (Array.isArray(value)) return value.map(mark);
  if (isValidElement(value)) return <>⟦{value}⟧</>;
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, text]) => [key, mark(text)]),
    );
  }
  return `⟦${value}⟧`;
}

/**
 * The default messages, each between ⟦ and ⟧. Passed as a host's own, they
 * tell what comes from the messages from what a component says by itself.
 */
export const markedMessages = mark(defaultMessages) as Messages;

const NAMES = ["aria-label", "placeholder", "title", "alt"];

/**
 * The words that `container` shows, or tells a screen reader, outside of the
 * marked messages. A host can't change them, so there should be none.
 */
export function unmarkedWords(container: Element): string[] {
  const texts = [
    container.textContent,
    ...NAMES.flatMap((name) =>
      Array.from(container.querySelectorAll(`[${name}]`), (element) =>
        element.getAttribute(name),
      ),
    ),
  ];
  return texts.flatMap(
    (text) => text?.replace(/⟦[^⟧]*⟧/g, " ").match(/\p{L}+/gu) ?? [],
  );
}
