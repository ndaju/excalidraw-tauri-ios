export interface DrawingEntry {
  name: string;
  path: string;
  modifiedMs: number;
  sizeBytes: number;
}

export interface AutosaveData {
  sceneJson: string | null;
  libraryJson: string | null;
}

export type HapticStyle = "light" | "medium" | "success";

export interface ShareOrExportResult {
  savedPath: string | null;
  shared: boolean;
  cancelled: boolean;
}

interface TauriEventPayload<T = unknown> {
  event: string;
  id: number;
  payload: T;
}

interface TauriInternals {
  invoke<T = unknown>(
    cmd: string,
    args?: Record<string, unknown>,
    options?: unknown,
  ): Promise<T>;
  transformCallback?<T = unknown>(
    callback: (response: T) => void,
    once?: boolean,
  ): number;
  unregisterCallback?(id: number): void;
}

interface GlobalTauriApi {
  event?: {
    listen<T = unknown>(
      event: string,
      handler: (event: TauriEventPayload<T>) => void,
    ): Promise<() => void>;
  };
}

interface TauriWindow extends Window {
  __TAURI_INTERNALS__?: TauriInternals;
  __TAURI__?: GlobalTauriApi;
  File?: typeof File;
  URL?: typeof URL;
}

export const OPEN_FILE_EVENT_NAME = "excalidraw://open-file";

const resolveWindow = (win?: Window | null): TauriWindow | undefined => {
  if (win) {
    return win as TauriWindow;
  }
  if (typeof window !== "undefined") {
    return window as TauriWindow;
  }
  return undefined;
};

export const hasTauriInternals = (win?: Window | null): boolean => {
  const target = resolveWindow(win);
  return typeof target?.__TAURI_INTERNALS__?.invoke === "function";
};

export const isIosPreviewQuery = (win?: Window | null): boolean => {
  const target = resolveWindow(win);
  if (!target?.location?.search) {
    return false;
  }
  try {
    return new URLSearchParams(target.location.search).get("ios") === "1";
  } catch {
    return false;
  }
};

export const isIosUserAgent = (win?: Window | null): boolean => {
  const target = resolveWindow(win);
  const nav = target?.navigator;
  if (!nav) {
    return false;
  }
  const ua = nav.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) {
    return true;
  }
  // iPadOS 13+ desktop-class WKWebView / Safari reports MacIntel with multi-touch
  return nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1;
};

export const isIpadDevice = (win?: Window | null): boolean => {
  const target = resolveWindow(win);
  const nav = target?.navigator;
  if (!nav) {
    return false;
  }
  const ua = nav.userAgent || "";
  if (/iPad/i.test(ua)) {
    return true;
  }
  return nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1;
};

export const isIosTauriSync = (win?: Window | null): boolean => {
  if (isIosPreviewQuery(win)) {
    return true;
  }
  return hasTauriInternals(win) && isIosUserAgent(win);
};

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
  win?: Window | null,
): Promise<T> {
  const target = resolveWindow(win);
  const invoke = target?.__TAURI_INTERNALS__?.invoke;
  if (typeof invoke !== "function") {
    throw new Error(`Tauri runtime unavailable for command: ${cmd}`);
  }
  return invoke<T>(cmd, args);
}

export const isMobilePlatform = async (
  win?: Window | null,
): Promise<boolean> => {
  if (!hasTauriInternals(win)) {
    return false;
  }
  try {
    return await invokeTauri<boolean>("is_mobile_platform", undefined, win);
  } catch {
    return isIosUserAgent(win);
  }
};

export const isIosTauri = async (win?: Window | null): Promise<boolean> => {
  if (isIosPreviewQuery(win)) {
    return true;
  }
  if (!hasTauriInternals(win)) {
    return false;
  }
  const mobile = await isMobilePlatform(win);
  if (mobile) {
    return true;
  }
  return isIosUserAgent(win);
};

export const getDocumentsDir = async (win?: Window | null): Promise<string> => {
  return invokeTauri<string>("get_documents_dir", undefined, win);
};

export const listLocalDrawings = async (
  win?: Window | null,
): Promise<DrawingEntry[]> => {
  if (!hasTauriInternals(win)) {
    return [];
  }
  return invokeTauri<DrawingEntry[]>("list_local_drawings", undefined, win);
};

export const readLocalDrawing = async (
  pathOrName: string,
  win?: Window | null,
): Promise<string> => {
  return invokeTauri<string>("read_local_drawing", { pathOrName }, win);
};

export const saveLocalDrawing = async (
  filename: string,
  contents: string,
  win?: Window | null,
): Promise<DrawingEntry> => {
  return invokeTauri<DrawingEntry>(
    "save_local_drawing",
    { filename, contents },
    win,
  );
};

export const renameLocalDrawing = async (
  oldName: string,
  newName: string,
  win?: Window | null,
): Promise<DrawingEntry> => {
  return invokeTauri<DrawingEntry>(
    "rename_local_drawing",
    { oldName, newName },
    win,
  );
};

export const deleteLocalDrawing = async (
  name: string,
  win?: Window | null,
): Promise<void> => {
  return invokeTauri<void>("delete_local_drawing", { name }, win);
};

export const exportBinaryFile = async (
  filename: string,
  base64Data: string,
  win?: Window | null,
): Promise<string> => {
  return invokeTauri<string>(
    "export_binary_file",
    { filename, base64Data },
    win,
  );
};

export const saveAutosave = async (
  sceneJson: string,
  libraryJson: string | null,
  win?: Window | null,
): Promise<void> => {
  if (!hasTauriInternals(win)) {
    return;
  }
  return invokeTauri<void>("save_autosave", { sceneJson, libraryJson }, win);
};

export const loadAutosave = async (
  win?: Window | null,
): Promise<AutosaveData> => {
  if (!hasTauriInternals(win)) {
    return { sceneJson: null, libraryJson: null };
  }
  return invokeTauri<AutosaveData>("load_autosave", undefined, win);
};

export const getPendingOpenFile = async (
  win?: Window | null,
): Promise<string | null> => {
  if (!hasTauriInternals(win)) {
    return null;
  }
  return invokeTauri<string | null>("get_pending_open_file", undefined, win);
};

export const listenOpenFileEvent = async (
  callback: (filePath: string) => void,
  win?: Window | null,
): Promise<() => void> => {
  const target = resolveWindow(win);
  if (!target) {
    return () => {};
  }

  // Prefer global Tauri event helper if exposed
  if (typeof target.__TAURI__?.event?.listen === "function") {
    try {
      const unlisten = await target.__TAURI__.event.listen<string>(
        OPEN_FILE_EVENT_NAME,
        (event) => {
          if (typeof event?.payload === "string" && event.payload.length > 0) {
            callback(event.payload);
          }
        },
      );
      return unlisten;
    } catch {
      // Fall through to __TAURI_INTERNALS__
    }
  }

  const internals = target.__TAURI_INTERNALS__;
  if (
    !internals ||
    typeof internals.invoke !== "function" ||
    typeof internals.transformCallback !== "function"
  ) {
    return () => {};
  }

  try {
    const handlerId = internals.transformCallback<TauriEventPayload<string>>(
      (event) => {
        if (typeof event?.payload === "string" && event.payload.length > 0) {
          callback(event.payload);
        }
      },
    );

    const eventId = await internals.invoke<number>("plugin:event|listen", {
      event: OPEN_FILE_EVENT_NAME,
      target: { kind: "Any" },
      handler: handlerId,
    });

    return () => {
      internals
        .invoke("plugin:event|unlisten", {
          event: OPEN_FILE_EVENT_NAME,
          eventId,
        })
        .catch(() => {});
      internals.unregisterCallback?.(handlerId);
    };
  } catch {
    return () => {};
  }
};

export const blobToBase64 = async (blob: Blob): Promise<string> => {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks: string[] = [];

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.subarray(offset, offset + chunkSize);
    chunks.push(String.fromCharCode.apply(null, Array.from(slice)));
  }

  return btoa(chunks.join(""));
};

/**
 * Exports a file both to `Documents/Exports/` via Tauri (so it is immediately
 * available in the iOS Files app) and presents the native iOS Share Sheet via
 * `navigator.share({ files })` when supported.
 */
export const shareOrExportFile = async (
  filename: string,
  blob: Blob,
  mimeType: string,
  win?: Window | null,
): Promise<ShareOrExportResult> => {
  const target = resolveWindow(win);
  let savedPath: string | null = null;
  let shared = false;
  let cancelled = false;

  if (hasTauriInternals(target)) {
    try {
      const base64Data = await blobToBase64(blob);
      savedPath = await exportBinaryFile(filename, base64Data, target);
    } catch (error) {
      console.error("Failed to save exported file to Documents/Exports:", error);
    }
  }

  const nav = target?.navigator;
  if (nav && typeof nav.share === "function") {
    try {
      const fileCtor = target?.File ?? File;
      const file = new fileCtor([blob], filename, { type: mimeType });
      const shareData: ShareData = {
        files: [file],
        title: filename,
      };
      const canShareFiles =
        typeof nav.canShare !== "function" || nav.canShare(shareData);

      if (canShareFiles) {
        await nav.share(shareData);
        shared = true;
      }
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.name === "AbortError" ||
          error.message.toLowerCase().includes("abort"))
      ) {
        cancelled = true;
      } else {
        console.warn("navigator.share failed:", error);
      }
    }
  }

  // Fallback download when running in browser preview mode (?ios=1) without Tauri or Share Sheet
  if (!savedPath && !shared && !cancelled && target?.document) {
    try {
      const urlApi = target.URL ?? URL;
      const objectUrl = urlApi.createObjectURL(blob);
      const anchor = target.document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.style.display = "none";
      target.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      target.setTimeout(() => urlApi.revokeObjectURL(objectUrl), 1000);
      shared = true;
    } catch (error) {
      console.warn("Fallback download failed:", error);
    }
  }

  return { savedPath, shared, cancelled };
};

let hapticMode: "unknown" | "command" | "plugin" | "none" = "unknown";

export const triggerHaptic = async (
  style: HapticStyle = "light",
  win?: Window | null,
): Promise<void> => {
  if (!hasTauriInternals(win) || hapticMode === "none") {
    return;
  }

  if (hapticMode === "unknown" || hapticMode === "command") {
    try {
      await invokeTauri<void>("trigger_haptic", { style }, win);
      hapticMode = "command";
      return;
    } catch {
      if (hapticMode === "command") {
        hapticMode = "none";
        return;
      }
    }
  }

  if (hapticMode === "unknown" || hapticMode === "plugin") {
    try {
      if (style === "success") {
        await invokeTauri<void>(
          "plugin:haptics|notification_feedback",
          { type: "success" },
          win,
        );
      } else {
        await invokeTauri<void>(
          "plugin:haptics|impact_feedback",
          { style },
          win,
        );
      }
      hapticMode = "plugin";
      return;
    } catch {
      hapticMode = "none";
    }
  }
};
