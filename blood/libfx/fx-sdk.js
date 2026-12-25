// `libfx/wasm`: the engine and terminal surface. The Blood build backs these
// exports with the local fx binary; names match upstream sdk/fx-sdk.js.
export {
  checkPromptInput,
  coreAnswered,
  createFxEngine,
  createFxTerminal,
  createMemoryPersistence,
  encodeXtermKeyEvent,
  engineInternals,
  FxFencedError,
  FxJournalVersionError,
  fxSdkApiVersion,
  journalMarksWanted,
  listModels,
  normalizeAgentOptions,
  normalizeInstructions,
  normalizeModelChoice,
  persistenceImages,
  resumeOutputShown,
  supportsJspi,
  xtermAdapter,
} from "./libfx-blood.mjs";
