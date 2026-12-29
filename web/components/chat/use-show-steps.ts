"use client";

import { useSyncExternalStore } from "react";

export const SHOW_STEPS_HASH = "#debug";
const CHANGED = "show-steps-changed";

function subscribe(onChange: () => void) {
  addEventListener("hashchange", onChange);
  addEventListener(CHANGED, onChange);
  return () => {
    removeEventListener("hashchange", onChange);
    removeEventListener(CHANGED, onChange);
  };
}

/** The address holds this setting, so that a link can open the chat with the steps on. */
export function useShowSteps() {
  const isOn = useSyncExternalStore(
    subscribe,
    () => location.hash === SHOW_STEPS_HASH,
    () => false,
  );
  const setIsOn = (on: boolean) => {
    history.replaceState(null, "", on ? SHOW_STEPS_HASH : location.pathname + location.search);
    dispatchEvent(new Event(CHANGED));
  };
  return [isOn, setIsOn] as const;
}
