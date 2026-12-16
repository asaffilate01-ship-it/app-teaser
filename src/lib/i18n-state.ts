import { createContext, useContext, useSyncExternalStore } from "react";
import {
  isSupportedLanguage,
  languageStorageKey,
  preferredLanguage,
  readLanguage,
} from "./language-preference";
import { languages, type Content, type Lang } from "./content";

let memoryLanguage: Lang | null = null;
const subscribers = new Set<() => void>();

function languageSnapshot(): Lang {
  if (memoryLanguage) return memoryLanguage;
  try {
    return readLanguage(window.localStorage, navigator.language);
  } catch {
    return preferredLanguage(null, navigator.language);
  }
}

function subscribeLanguage(notify: () => void) {
  subscribers.add(notify);
  const storageChanged = (event: StorageEvent) => {
    if (event.key === null || event.key === languageStorageKey) {
      memoryLanguage = null;
      notify();
    }
  };
  window.addEventListener("storage", storageChanged);
  window.addEventListener("languagechange", notify);
  return () => {
    subscribers.delete(notify);
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener("languagechange", notify);
  };
}

export function changeLanguage(value: Lang) {
  if (!isSupportedLanguage(value)) return;
  memoryLanguage = value;
  try {
    window.localStorage.setItem(languageStorageKey, value);
  } catch {
    // Remember the choice for the visit even if the browser blocks persistence.
  }
  subscribers.forEach((notify) => notify());
}

export const I18nContext = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: Content }>({
  lang: "en",
  setLang: () => {},
  t: languages.en,
});

export function usePublicLanguage(): Lang {
  return useSyncExternalStore<Lang>(subscribeLanguage, languageSnapshot, () => "en");
}

export function useI18n() {
  return useContext(I18nContext);
}
