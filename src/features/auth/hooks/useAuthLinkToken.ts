"use client";

import { useEffect, useRef, useState } from "react";
import type { AuthLinkState } from "../auth.types";

/** Reads #token once into memory and removes it from the address bar; tokens are never stored in browser storage or sent in page URLs. */
export function useAuthLinkToken(): AuthLinkState {
  const [state, setState] = useState<AuthLinkState>({ status: "loading" });
  const initialized = useRef<boolean>(false);

  useEffect((): void => {
    if (initialized.current) return;
    initialized.current = true;
    const parameters: URLSearchParams = new URLSearchParams(window.location.hash.slice(1));
    const tokens: string[] = parameters.getAll("token");
    const token: string | undefined = tokens[0];
    if (parameters.has("token")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setState(tokens.length === 1 && token && token.trim() !== "" ? { status: "ready", token } : { status: "missing" });
  }, []);

  return state;
}
