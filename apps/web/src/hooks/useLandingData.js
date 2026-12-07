import { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { landingFallback } from "../data/landing-fallback.js";

// Increment when catalogue media resolution changes so an old product image
// cannot flash or remain cached after an administrator replaces it.
const CACHE_KEY = "xion_landing_cache_v4";
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function readCachedLanding() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (!cached?.data?.products?.length || Date.now() - cached.savedAt > CACHE_MAX_AGE) return null;
    return cached.data;
  } catch {
    return null;
  }
}

function saveCachedLanding(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Storage can be unavailable in privacy mode; the bundled fallback still works.
  }
}

export function useLandingData() {
  const [state, setState] = useState(() => ({
    data: readCachedLanding() || landingFallback,
    loading: false,
    error: "",
  }));

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => api.get("/public/landing", { signal: controller.signal })
      .then(({ data }) => {
        if (!Array.isArray(data?.data?.products)) return;
        const normalized = {
          ...data.data,
          products: [...data.data.products].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          blogPosts: data.data.blogPosts || landingFallback.blogPosts,
          catalogTaxonomies: data.data.catalogTaxonomies || landingFallback.catalogTaxonomies,
        };
        saveCachedLanding(normalized);
        setState({ data: normalized, loading: false, error: "" });
      })
      .catch((error) => {
        if (error.name !== "CanceledError") {
          setState((current) => ({ ...current, loading: false, error: "" }));
        }
      });
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return state;
}
