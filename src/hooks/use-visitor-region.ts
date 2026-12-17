import { useEffect, useState } from "react";
import {
  pricingRegionFor,
  browserLocales,
  pricingPreferenceKey,
  readPricingPreference,
  selectedPricingRegion,
  type Region,
} from "@/lib/pricing";
import { getVisitorCountry } from "@/lib/visitor-country.functions";

export function useVisitorRegion() {
  const [hydrated, setHydrated] = useState(false);
  const [manual, setManual] = useState<Region>();
  const [automatic, setAutomatic] = useState<Region>();
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      let saved: Region | undefined;
      try {
        saved = readPricingPreference(window.localStorage.getItem(pricingPreferenceKey));
      } catch {
        // Pricing remains usable when browser storage is unavailable.
      }
      if (!active) return;
      setHydrated(true);
      if (saved) {
        setManual((current) => current ?? saved);
        return;
      }
      const country = await getVisitorCountry()
        .then((result) => result.country)
        .catch(() => null);
      if (active) setAutomatic(pricingRegionFor(country, browserLocales()));
    });
    return () => {
      active = false;
    };
  }, []);
  const setRegion = (region: Region) => {
    setManual(region);
    try {
      window.localStorage.setItem(pricingPreferenceKey, region.code);
    } catch {
      // The selection still applies for the current visit.
    }
  };
  return {
    hydrated,
    region: selectedPricingRegion(manual, automatic),
    setRegion,
    detected: Boolean(manual || automatic),
  };
}
