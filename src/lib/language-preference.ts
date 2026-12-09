import { langOrder, type Lang } from "./content.ts";

export const languageStorageKey = "criclume-lang";

export function isSupportedLanguage(value: unknown): value is Lang {
  return typeof value === "string" && langOrder.some((language) => language === value);
}

export function preferredLanguage(stored: unknown, browserLocale: string | undefined): Lang {
  if (isSupportedLanguage(stored)) return stored;
  const browser = browserLocale?.split(/[-_]/)[0]?.toLowerCase();
  return isSupportedLanguage(browser) ? browser : "en";
}

export function readLanguage(
  storage: Pick<Storage, "getItem"> | null,
  browserLocale: string | undefined,
): Lang {
  try {
    return preferredLanguage(storage?.getItem(languageStorageKey), browserLocale);
  } catch {
    return preferredLanguage(null, browserLocale);
  }
}
