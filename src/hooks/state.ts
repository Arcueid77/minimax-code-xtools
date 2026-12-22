import { defineState } from "@minimax/mcode-plugin-extension";
export const state = defineState({
  armed: { default: false },
  live: { default: "" },
  view: { default: "" },
  prefs: { default: "" },
});
declare module "@minimax/mcode-plugin-extension" {
  interface ExtensionStateRegistry {
    readonly spec: typeof state.spec;
  }
}
