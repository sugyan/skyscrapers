import { createContext, useContext } from "react";
import { en, type Dictionary } from "./en";
import { ja } from "./ja";

/** The languages the player speaks. */
export const LOCALES = ["en", "ja"] as const;
export type Locale = (typeof LOCALES)[number];

export const DICTIONARIES: Record<Locale, Dictionary> = { en, ja };

/** The language of the components in `<Player>`, which sets its `locale`. */
export const LocaleContext = createContext<Locale>("en");

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Every text the player shows, in that language. */
export function useText(): Dictionary {
  return DICTIONARIES[useLocale()];
}
