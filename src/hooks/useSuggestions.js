import { createContext, useContext } from "react";

export const SuggestionsContext = createContext({});

// Names already used in the journal for a form field.
export function useSuggestions(field) {
  return useContext(SuggestionsContext)[field] || [];
}
