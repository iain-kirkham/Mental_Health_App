import { useSyncExternalStore } from "react";

const subscribeToNothing = () => () => {};

/** False on the server and for the browser's first render, which must match it; then true. Wait for
 * this before showing anything the server can't know, such as the user's own date and time. */
export function useInBrowser(): boolean {
  return useSyncExternalStore(subscribeToNothing, () => true, () => false);
}
