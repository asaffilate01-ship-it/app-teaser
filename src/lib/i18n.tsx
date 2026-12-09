import { createContext, useContext, useSyncExternalStore } from "react";
import {
  isSupportedLanguage,
  languageStorageKey,
  preferredLanguage,
  readLanguage,
} from "./language-preference";
import { languages, langOrder, type Content, type Lang } from "./content";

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

function changeLanguage(value: Lang) {
  if (!isSupportedLanguage(value)) return;
  memoryLanguage = value;
  try {
    window.localStorage.setItem(languageStorageKey, value);
  } catch {
    // Remember the choice for the visit even if the browser blocks persistence.
  }
  subscribers.forEach((notify) => notify());
}

const I18nContext = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: Content }>({
  lang: "en",
  setLang: () => {},
  t: languages.en,
});

export function usePublicLanguage(): Lang {
  return useSyncExternalStore<Lang>(subscribeLanguage, languageSnapshot, () => "en");
}

function subscribeHydration() {
  return () => undefined;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const lang = usePublicLanguage();

  return () => {
      html.lang = previous;
    };
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang: changeLanguage, t: languages[lang] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

export function LanguageSelect({ className = "" }: { className?: string }) {
  const { lang, setLang } = useI18n();
  const hydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  return (
    <select
      value={lang}
      disabled={!hydrated}
      onChange={(event) => {
        if (isSupportedLanguage(event.target.value)) setLang(event.target.value);
      }}
      aria-label="Language"
      className={`min-h-11 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 ${className}`}
    >
      {langOrder.map((l) => (
        <option key={l} value={l}>
          {languages[l].langName}
        </option>
      ))}
    </select>
  );
}
