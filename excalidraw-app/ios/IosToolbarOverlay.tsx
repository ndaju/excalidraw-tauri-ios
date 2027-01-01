import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CaptureUpdateAction,
  MIME_TYPES,
  exportScene,
  getNonDeletedElements,
  loadFromBlob,
  loadLibraryFromBlob,
  loadSceneOrLibraryFromBlob,
  serializeAsJSON,
  serializeLibraryAsJSON,
} from "@excalidraw/excalidraw";
import {
  getExportConfigFromAppState,
  serializeSvg,
} from "@excalidraw/excalidraw/scene/export";
import { SVG_DOCUMENT_PREAMBLE, debounce } from "@excalidraw/common";

import type {
  AppState,
  ExcalidrawImperativeAPI,
  ToolType,
} from "@excalidraw/excalidraw/types";

import { STORAGE_KEYS } from "../app_constants";
import { LibraryIndexedDBAdapter } from "../data/LocalData";

import {
  deleteLocalDrawing,
  getPendingOpenFile,
  hasTauriInternals,
  isIosPreviewQuery,
  isIosTauri,
  isIosTauriSync,
  isIpadDevice,
  listLocalDrawings,
  listenOpenFileEvent,
  loadAutosave,
  readLocalDrawing,
  renameLocalDrawing,
  saveAutosave,
  saveLocalDrawing,
  shareOrExportFile,
  triggerHaptic,
} from "./iosBridge";

import type { DrawingEntry } from "./iosBridge";

import "./IosToolbarOverlay.scss";

const PENCIL_ONLY_STORAGE_KEY = "excalidraw-ios-pencil-only";
const AUTOSAVE_DEBOUNCE_MS = 1500;

type SavedToolDescriptor =
  | { type: ToolType; locked?: boolean }
  | { type: "custom"; customType: string; locked?: boolean };

const toToolDescriptor = (
  tool: AppState["activeTool"],
): SavedToolDescriptor => {
  if (tool.type === "custom") {
    return {
      type: "custom",
      customType: tool.customType,
      locked: tool.locked,
    };
  }
  return {
    type: tool.type,
    locked: tool.locked,
  };
};

const formatFileSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatModifiedDate = (ms: number): string => {
  if (!Number.isFinite(ms) || ms <= 0) {
    return "";
  }
  try {
    const date = new Date(ms);
    const now = new Date();
    const isSameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();

    if (isSameDay) {
      return `Today, ${date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      date.getFullYear() === yesterday.getFullYear() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getDate() === yesterday.getDate();

    if (isYesterday) {
      return `Yesterday, ${date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }

    return date.toLocaleDateString([], {
      month: "short",
      day: "numeric",
      year:
        date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    });
  } catch {
    return "";
  }
};

const extractFileBasename = (pathOrName: string): string => {
  const normalized = pathOrName.replace(/\\/g, "/");
  const lastSegment = normalized.split("/").pop() || pathOrName;
  return lastSegment;
};

const stripExcalidrawExt = (filename: string): string => {
  return filename.replace(/\.excalidraw$/i, "");
};

const defaultDrawingName = (): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `Drawing-${yyyy}-${mm}-${dd}-${hh}${min}`;
};

const hasLocalStorageElements = (win: Window | null | undefined): boolean => {
  if (!win) {
    return false;
  }
  try {
    const raw = win.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS);
    if (!raw) {
      return false;
    }
    const parsed = JSON.parse(raw);
    return (
      Array.isArray(parsed) &&
      parsed.some(
        (el: unknown) =>
          typeof el === "object" &&
          el !== null &&
          !(el as { isDeleted?: boolean }).isDeleted,
      )
    );
  } catch {
    return false;
  }
};

const readPencilOnlyPreference = (win: Window | null | undefined): boolean => {
  if (!win) {
    return false;
  }
  try {
    return win.localStorage.getItem(PENCIL_ONLY_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

const writePencilOnlyPreference = (
  win: Window | null | undefined,
  enabled: boolean,
): void => {
  if (!win) {
    return;
  }
  try {
    win.localStorage.setItem(
      PENCIL_ONLY_STORAGE_KEY,
      enabled ? "true" : "false",
    );
  } catch {
    // ignore storage failures
  }
};

interface IosToolbarOverlayProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}

export const IosToolbarOverlay: React.FC<IosToolbarOverlayProps> = ({
  excalidrawAPI,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const getOwnerDocument = useCallback(
    () => rootRef.current?.ownerDocument ?? document,
    [],
  );
  const getOwnerWindow = useCallback(
    () => getOwnerDocument().defaultView ?? window,
    [getOwnerDocument],
  );

  const [isActive, setIsActive] = useState<boolean>(() => isIosTauriSync());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pencilOnly, setPencilOnly] = useState<boolean>(() =>
    readPencilOnlyPreference(typeof window !== "undefined" ? window : null),
  );

  const [drawings, setDrawings] = useState<DrawingEntry[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Inline save-as / confirm-new / rename / delete state (avoids WKWebView prompt/confirm issues)
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [saveAsInput, setSaveAsInput] = useState("");
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [renamingName, setRenamingName] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [deletingName, setDeletingName] = useState<string | null>(null);

  // Refs for Apple Pencil mode & Autosave/OpenFile coordination
  const savedToolRef = useRef<SavedToolDescriptor | null>(null);
  const activeTouchPointersRef = useRef<Set<number>>(new Set());
  const isTempHandActiveRef = useRef(false);
  const hasFinishedRecoveryRef = useRef(false);
  const lastSavedSceneRef = useRef<string | null>(null);
  const lastSavedLibraryRef = useRef<string | null>(null);
  const openingPathRef = useRef<string | null>(null);

  const showToast = useCallback(
    (message: string, duration = 2600) => {
      excalidrawAPI?.setToast({ message, closable: true, duration });
    },
    [excalidrawAPI],
  );

  // Authoritative async platform detection
  useEffect(() => {
    let cancelled = false;
    const ownerWin = getOwnerWindow();
    isIosTauri(ownerWin).then((detected) => {
      if (!cancelled) {
        setIsActive(detected);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [getOwnerWindow]);

  // Toggle strict root class `ios-liquid-glass` on <html> only when iOS/iPadOS
  // Tauri or `?ios=1` preview is active (keeps desktop & web 100% untouched).
  useEffect(() => {
    const rootEl = getOwnerDocument().documentElement;
    if (isActive) {
      rootEl.classList.add("ios-liquid-glass");
    } else {
      rootEl.classList.remove("ios-liquid-glass");
    }
    return () => {
      rootEl.classList.remove("ios-liquid-glass");
    };
  }, [isActive, getOwnerDocument]);

  // Prevent Safari / WKWebView native gesture zoom on canvas surfaces
  useEffect(() => {
    if (!isActive) {
      return;
    }
    const ownerDoc = getOwnerDocument();
    const onGesture = (event: Event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
    };
    ownerDoc.addEventListener("gesturestart", onGesture, { passive: false });
    ownerDoc.addEventListener("gesturechange", onGesture, { passive: false });
    ownerDoc.addEventListener("gestureend", onGesture, { passive: false });
    return () => {
      ownerDoc.removeEventListener("gesturestart", onGesture);
      ownerDoc.removeEventListener("gesturechange", onGesture);
      ownerDoc.removeEventListener("gestureend", onGesture);
    };
  }, [isActive, getOwnerDocument]);

  const refreshDrawings = useCallback(async () => {
    const ownerWin = getOwnerWindow();
    if (!hasTauriInternals(ownerWin)) {
      setDrawings([]);
      return;
    }
    setLoadingList(true);
    setDrawerError(null);
    try {
      const list = await listLocalDrawings(ownerWin);
      setDrawings(Array.isArray(list) ? list : []);
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Could not load drawings";
      setDrawerError(msg);
    } finally {
      setLoadingList(false);
    }
  }, [getOwnerWindow]);

  // Refresh list whenever drawer opens
  useEffect(() => {
    if (isActive && drawerOpen) {
      refreshDrawings();
    }
  }, [isActive, drawerOpen, refreshDrawings]);

  // Shared helper to load a scene or library JSON string into Excalidraw
  const loadJsonContentsIntoEditor = useCallback(
    async (contents: string, sourceLabel: string) => {
      if (!excalidrawAPI) {
        return;
      }
      const ownerWin = getOwnerWindow();
      const blob = new Blob([contents], { type: MIME_TYPES.excalidraw });
      const loaded = await loadSceneOrLibraryFromBlob(
        blob,
        excalidrawAPI.getAppState(),
        excalidrawAPI.getSceneElements(),
      );

      if (loaded.type === MIME_TYPES.excalidraw) {
        const filesList = Object.values(loaded.data.files || {});
        if (filesList.length > 0) {
          excalidrawAPI.addFiles(filesList);
        }
        excalidrawAPI.updateScene({
          elements: loaded.data.elements,
          appState: loaded.data.appState,
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        excalidrawAPI.history.clear();
        const baseName = extractFileBasename(sourceLabel);
        setActiveFileName(baseName);
        showToast(`Opened ${baseName}`);
        triggerHaptic("success", ownerWin);
      } else if (loaded.type === MIME_TYPES.excalidrawlib) {
        const libraryItems = await loadLibraryFromBlob(
          new Blob([contents], { type: MIME_TYPES.excalidrawlib }),
        );
        await excalidrawAPI.updateLibrary({
          libraryItems,
          merge: true,
        });
        const baseName = extractFileBasename(sourceLabel);
        showToast(`Imported library ${baseName}`);
        triggerHaptic("success", ownerWin);
      }
    },
    [excalidrawAPI, getOwnerWindow, showToast],
  );

  // Open an incoming file path via Tauri backend
  const openIncomingPath = useCallback(
    async (filePath: string) => {
      if (!excalidrawAPI || !filePath || openingPathRef.current === filePath) {
        return;
      }
      openingPathRef.current = filePath;
      const ownerWin = getOwnerWindow();
      try {
        const contents = await readLocalDrawing(filePath, ownerWin);
        await loadJsonContentsIntoEditor(contents, filePath);
        setDrawerOpen(false);
      } catch (error: unknown) {
        console.error("Failed to open incoming file:", error);
        showToast(
          error instanceof Error
            ? `Failed to open file: ${error.message}`
            : "Failed to open file",
          4000,
        );
      } finally {
        openingPathRef.current = null;
      }
    },
    [excalidrawAPI, getOwnerWindow, loadJsonContentsIntoEditor, showToast],
  );

  // Poll pending open file + listen for "excalidraw://open-file"
  useEffect(() => {
    if (!isActive || !excalidrawAPI) {
      return;
    }
    const ownerDoc = getOwnerDocument();
    const ownerWin = getOwnerWindow();
    if (!hasTauriInternals(ownerWin)) {
      return;
    }

    let disposed = false;
    let unlisten: (() => void) | null = null;

    const checkPending = async () => {
      if (disposed) {
        return;
      }
      try {
        const pendingPath = await getPendingOpenFile(ownerWin);
        if (pendingPath && !disposed) {
          await openIncomingPath(pendingPath);
        }
      } catch {
        // ignore poll errors
      }
    };

    checkPending();

    listenOpenFileEvent((filePath) => {
      if (!disposed) {
        openIncomingPath(filePath);
      }
    }, ownerWin).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    const onFocus = () => {
      checkPending();
    };
    const onVisibility = () => {
      if (!ownerDoc.hidden) {
        checkPending();
      }
    };

    ownerWin.addEventListener("focus", onFocus);
    ownerDoc.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      unlisten?.();
      ownerWin.removeEventListener("focus", onFocus);
      ownerDoc.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isActive, excalidrawAPI, getOwnerDocument, getOwnerWindow, openIncomingPath]);

  // Bulletproof Auto-Save Recovery on mount + debounced mirror to Documents/
  useEffect(() => {
    if (!isActive || !excalidrawAPI) {
      return;
    }
    const ownerDoc = getOwnerDocument();
    const ownerWin = getOwnerWindow();
    if (!hasTauriInternals(ownerWin)) {
      hasFinishedRecoveryRef.current = true;
      return;
    }

    let disposed = false;

    const runRecovery = async () => {
      try {
        // Let Excalidraw's initialData settle slightly so we don't race against it
        await new Promise((resolve) => ownerWin.setTimeout(resolve, 180));
        if (disposed) {
          return;
        }

        const localHasElements = hasLocalStorageElements(ownerWin);
        const editorElements = getNonDeletedElements(
          excalidrawAPI.getSceneElements(),
        );

        const autosave = await loadAutosave(ownerWin);
        if (disposed) {
          return;
        }

        if (
          !localHasElements &&
          editorElements.length === 0 &&
          autosave.sceneJson
        ) {
          try {
            const restored = await loadFromBlob(
              new Blob([autosave.sceneJson], { type: MIME_TYPES.excalidraw }),
              excalidrawAPI.getAppState(),
              null,
            );
            if (!disposed && restored.elements.length > 0) {
              const filesList = Object.values(restored.files || {});
              if (filesList.length > 0) {
                excalidrawAPI.addFiles(filesList);
              }
              excalidrawAPI.updateScene({
                elements: restored.elements,
                appState: restored.appState,
                captureUpdate: CaptureUpdateAction.NEVER,
              });
              lastSavedSceneRef.current = autosave.sceneJson;
              showToast("Restored drawing from local backup");
            }
          } catch (error) {
            console.warn("Autosave scene recovery failed:", error);
          }
        }

        if (autosave.libraryJson) {
          try {
            const existingLib = await LibraryIndexedDBAdapter.load();
            if (
              !disposed &&
              (!existingLib || existingLib.libraryItems.length === 0)
            ) {
              const libraryItems = await loadLibraryFromBlob(
                new Blob([autosave.libraryJson], {
                  type: MIME_TYPES.excalidrawlib,
                }),
              );
              if (libraryItems.length > 0) {
                await excalidrawAPI.updateLibrary({
                  libraryItems,
                  merge: true,
                });
                lastSavedLibraryRef.current = autosave.libraryJson;
              }
            }
          } catch (error) {
            console.warn("Autosave library recovery failed:", error);
          }
        }
      } catch (error) {
        console.warn("loadAutosave failed:", error);
      } finally {
        hasFinishedRecoveryRef.current = true;
      }
    };

    runRecovery();

    const persistAutosaveNow = async () => {
      if (disposed || !hasFinishedRecoveryRef.current || excalidrawAPI.isDestroyed) {
        return;
      }
      try {
        const elements = excalidrawAPI.getSceneElements();
        const appState = excalidrawAPI.getAppState();
        const files = excalidrawAPI.getFiles();
        const sceneJson = serializeAsJSON(elements, appState, files, "local");

        let libraryJson: string | null = null;
        try {
          const libData = await LibraryIndexedDBAdapter.load();
          if (libData && libData.libraryItems.length > 0) {
            libraryJson = serializeLibraryAsJSON(libData.libraryItems);
          }
        } catch {
          // keep libraryJson null
        }

        if (
          sceneJson === lastSavedSceneRef.current &&
          libraryJson === lastSavedLibraryRef.current
        ) {
          return;
        }

        await saveAutosave(sceneJson, libraryJson, ownerWin);
        lastSavedSceneRef.current = sceneJson;
        lastSavedLibraryRef.current = libraryJson;
      } catch (error) {
        console.warn("Disk autosave failed:", error);
      }
    };

    const debouncedPersist = debounce(
      () => {
        void persistAutosaveNow();
      },
      AUTOSAVE_DEBOUNCE_MS,
    );

    const unsubscribeOnChange = excalidrawAPI.onChange(() => {
      if (hasFinishedRecoveryRef.current) {
        debouncedPersist();
      }
    });

    const onVisibilityOrHide = () => {
      if (ownerDoc.hidden) {
        debouncedPersist.flush();
      }
    };
    const onPageHide = () => {
      debouncedPersist.flush();
    };

    ownerDoc.addEventListener("visibilitychange", onVisibilityOrHide);
    ownerWin.addEventListener("pagehide", onPageHide);

    return () => {
      disposed = true;
      debouncedPersist.cancel();
      unsubscribeOnChange();
      ownerDoc.removeEventListener("visibilitychange", onVisibilityOrHide);
      ownerWin.removeEventListener("pagehide", onPageHide);
    };
  }, [isActive, excalidrawAPI, getOwnerDocument, getOwnerWindow, showToast]);

  // Apple Pencil Only mode: single-finger touch pans with hand tool while
  // Apple Pencil restores & draws with the previous drawing tool; multi-touch
  // pinch-zoom stays completely unobstructed.
  useEffect(() => {
    if (!isActive || !excalidrawAPI) {
      return;
    }

    const ownerDoc = getOwnerDocument();
    const ownerWin = getOwnerWindow();

    if (!pencilOnly) {
      activeTouchPointersRef.current.clear();
      if (
        isTempHandActiveRef.current &&
        savedToolRef.current &&
        excalidrawAPI.getAppState().activeTool.type === "hand"
      ) {
        excalidrawAPI.setActiveTool(savedToolRef.current);
      }
      isTempHandActiveRef.current = false;
      savedToolRef.current = null;
      return;
    }

    const isCanvasTarget = (target: EventTarget | null): boolean => {
      if (!target || !(target instanceof ownerWin.Element)) {
        return false;
      }
      if (target.closest(".ios-overlay-root")) {
        return false;
      }
      return (
        target.tagName === "CANVAS" && Boolean(target.closest(".excalidraw"))
      );
    };

    const onPointerDownCapture = (event: PointerEvent) => {
      if (!isCanvasTarget(event.target)) {
        return;
      }

      if (event.pointerType === "pen") {
        // Apple Pencil touched down — restore the drawing tool if we temporarily switched to hand
        if (isTempHandActiveRef.current && savedToolRef.current) {
          const toolToRestore = savedToolRef.current;
          savedToolRef.current = null;
          isTempHandActiveRef.current = false;
          excalidrawAPI.setActiveTool(toolToRestore);
        }
        return;
      }

      if (event.pointerType === "touch") {
        activeTouchPointersRef.current.add(event.pointerId);

        // Only switch to hand tool on single-finger touch; leave 2+ finger pinch-zoom untouched
        if (activeTouchPointersRef.current.size === 1) {
          const currentTool = excalidrawAPI.getAppState().activeTool;
          if (
            currentTool.type !== "hand" &&
            currentTool.type !== "selection"
          ) {
            savedToolRef.current = toToolDescriptor(currentTool);
            isTempHandActiveRef.current = true;
            excalidrawAPI.setActiveTool({ type: "hand" });
          }
        }
      }
    };

    const onPointerMoveCapture = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        activeTouchPointersRef.current.add(event.pointerId);
      }
    };

    const onPointerEndCapture = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        activeTouchPointersRef.current.delete(event.pointerId);
      }
    };

    // If the user explicitly picks another tool from the toolbar while in temporary hand mode,
    // clear savedToolRef so we respect their newly chosen tool.
    const unsubscribeState = excalidrawAPI.onStateChange?.(
      "activeTool",
      (nextTool) => {
        if (isTempHandActiveRef.current && nextTool.type !== "hand") {
          isTempHandActiveRef.current = false;
          savedToolRef.current = null;
        }
      },
    );

    ownerDoc.addEventListener("pointerdown", onPointerDownCapture, true);
    ownerDoc.addEventListener("pointermove", onPointerMoveCapture, true);
    ownerWin.addEventListener("pointerup", onPointerEndCapture, true);
    ownerWin.addEventListener("pointercancel", onPointerEndCapture, true);

    return () => {
      unsubscribeState?.();
      ownerDoc.removeEventListener("pointerdown", onPointerDownCapture, true);
      ownerDoc.removeEventListener("pointermove", onPointerMoveCapture, true);
      ownerWin.removeEventListener("pointerup", onPointerEndCapture, true);
      ownerWin.removeEventListener("pointercancel", onPointerEndCapture, true);
      activeTouchPointersRef.current.clear();
    };
  }, [isActive, pencilOnly, excalidrawAPI, getOwnerDocument, getOwnerWindow]);

  const handleTogglePencilOnly = () => {
    const ownerWin = getOwnerWindow();
    const next = !pencilOnly;
    setPencilOnly(next);
    writePencilOnlyPreference(ownerWin, next);
    triggerHaptic("light", ownerWin);
    showToast(
      next
        ? "Apple Pencil Only: finger pans, Pencil draws"
        : "Apple Pencil Only disabled",
    );
  };

  const handleToggleDrawer = () => {
    const ownerWin = getOwnerWindow();
    triggerHaptic("light", ownerWin);
    setDrawerOpen((prev) => !prev);
    setShowSaveAs(false);
    setConfirmNewOpen(false);
    setRenamingName(null);
    setDeletingName(null);
    setDrawerError(null);
  };

  const handleNewDrawingRequest = () => {
    if (!excalidrawAPI) {
      return;
    }
    const elements = getNonDeletedElements(excalidrawAPI.getSceneElements());
    if (elements.length > 0 && !confirmNewOpen) {
      setConfirmNewOpen(true);
      setShowSaveAs(false);
      return;
    }
    executeNewDrawing();
  };

  const executeNewDrawing = () => {
    if (!excalidrawAPI) {
      return;
    }
    const ownerWin = getOwnerWindow();
    excalidrawAPI.resetScene();
    excalidrawAPI.history.clear();
    setActiveFileName(null);
    setConfirmNewOpen(false);
    setDrawerOpen(false);
    triggerHaptic("medium", ownerWin);
    showToast("Started a new drawing");
  };

  const performSaveToDocuments = async (filename: string) => {
    if (!excalidrawAPI) {
      return;
    }
    const trimmed = filename.trim();
    if (!trimmed) {
      setDrawerError("Please enter a filename");
      return;
    }
    const ownerWin = getOwnerWindow();
    if (!hasTauriInternals(ownerWin)) {
      setDrawerError(
        "Saving to On My iPad / iPhone requires running inside the iOS app",
      );
      return;
    }

    setBusyAction("save");
    setDrawerError(null);
    try {
      const json = serializeAsJSON(
        excalidrawAPI.getSceneElements(),
        excalidrawAPI.getAppState(),
        excalidrawAPI.getFiles(),
        "local",
      );
      const saved = await saveLocalDrawing(trimmed, json, ownerWin);
      setActiveFileName(saved.name);
      setShowSaveAs(false);
      setSaveAsInput("");
      await refreshDrawings();
      triggerHaptic("success", ownerWin);
      showToast(`Saved ${saved.name}`);
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error ? error.message : "Failed to save drawing",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickSave = () => {
    if (activeFileName) {
      void performSaveToDocuments(activeFileName);
    } else {
      setSaveAsInput(defaultDrawingName());
      setShowSaveAs(true);
      setConfirmNewOpen(false);
    }
  };

  const handleOpenSaveAs = () => {
    setSaveAsInput(
      activeFileName ? stripExcalidrawExt(activeFileName) : defaultDrawingName(),
    );
    setShowSaveAs((prev) => !prev);
    setConfirmNewOpen(false);
    setDrawerError(null);
  };

  const handleOpenDrawing = async (entry: DrawingEntry) => {
    if (!excalidrawAPI) {
      return;
    }
    const ownerWin = getOwnerWindow();
    setBusyAction(`open:${entry.name}`);
    setDrawerError(null);
    try {
      const contents = await readLocalDrawing(entry.name, ownerWin);
      const blob = new Blob([contents], { type: MIME_TYPES.excalidraw });
      const data = await loadFromBlob(
        blob,
        excalidrawAPI.getAppState(),
        excalidrawAPI.getSceneElements(),
      );
      const filesList = Object.values(data.files || {});
      if (filesList.length > 0) {
        excalidrawAPI.addFiles(filesList);
      }
      excalidrawAPI.updateScene({
        elements: data.elements,
        appState: data.appState,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      excalidrawAPI.history.clear();
      setActiveFileName(entry.name);
      setDrawerOpen(false);
      triggerHaptic("success", ownerWin);
      showToast(`Opened ${entry.name}`);
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error ? error.message : "Could not open drawing",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartRename = (entry: DrawingEntry) => {
    setRenamingName(entry.name);
    setRenameInput(stripExcalidrawExt(entry.name));
    setDeletingName(null);
    setDrawerError(null);
  };

  const handleCommitRename = async (oldName: string) => {
    const trimmed = renameInput.trim();
    if (!trimmed) {
      setDrawerError("New name cannot be empty");
      return;
    }
    const ownerWin = getOwnerWindow();
    setBusyAction(`rename:${oldName}`);
    setDrawerError(null);
    try {
      const updated = await renameLocalDrawing(oldName, trimmed, ownerWin);
      if (activeFileName === oldName) {
        setActiveFileName(updated.name);
      }
      setRenamingName(null);
      setRenameInput("");
      await refreshDrawings();
      triggerHaptic("success", ownerWin);
      showToast(`Renamed to ${updated.name}`);
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error ? error.message : "Rename failed",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCommitDelete = async (name: string) => {
    const ownerWin = getOwnerWindow();
    setBusyAction(`delete:${name}`);
    setDrawerError(null);
    try {
      await deleteLocalDrawing(name, ownerWin);
      if (activeFileName === name) {
        setActiveFileName(null);
      }
      setDeletingName(null);
      await refreshDrawings();
      triggerHaptic("medium", ownerWin);
      showToast(`Deleted ${name}`);
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error ? error.message : "Delete failed",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExport = async (format: "png" | "svg" | "excalidraw") => {
    if (!excalidrawAPI) {
      return;
    }
    const ownerWin = getOwnerWindow();
    const elements = getNonDeletedElements(excalidrawAPI.getSceneElements());
    if (elements.length === 0) {
      showToast("Canvas is empty — nothing to export");
      return;
    }

    const appState = excalidrawAPI.getAppState();
    const files = excalidrawAPI.getFiles();
    const baseName = stripExcalidrawExt(
      activeFileName || appState.name || defaultDrawingName(),
    );

    setBusyAction(`export:${format}`);
    setDrawerError(null);
    try {
      let blob: Blob;
      let filename: string;
      let mimeType: string;

      if (format === "png") {
        blob = await exportScene({
          type: "png",
          data: { elements, appState, files },
          config: {
            ...getExportConfigFromAppState(appState),
            embedScene: appState.exportEmbedScene,
          },
        });
        filename = `${baseName}.png`;
        mimeType = MIME_TYPES.png;
      } else if (format === "svg") {
        const svg = await exportScene({
          type: "svg",
          data: { elements, appState, files },
          config: {
            ...getExportConfigFromAppState(appState),
            embedScene: appState.exportEmbedScene,
          },
        });
        const svgMarkup = SVG_DOCUMENT_PREAMBLE + serializeSvg(svg);
        blob = new Blob([svgMarkup], { type: MIME_TYPES.svg });
        filename = `${baseName}.svg`;
        mimeType = MIME_TYPES.svg;
      } else {
        const json = serializeAsJSON(elements, appState, files, "local");
        blob = new Blob([json], { type: MIME_TYPES.excalidraw });
        filename = `${baseName}.excalidraw`;
        mimeType = MIME_TYPES.excalidraw;
      }

      const result = await shareOrExportFile(filename, blob, mimeType, ownerWin);
      triggerHaptic("success", ownerWin);

      if (result.savedPath && result.shared) {
        showToast(`Exported & shared ${filename}`);
      } else if (result.savedPath) {
        showToast(`Saved to Exports/${filename}`);
      } else if (result.shared) {
        showToast(`Shared ${filename}`);
      } else if (!result.cancelled) {
        showToast(`Prepared ${filename}`);
      }
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error ? error.message : `Failed to export ${format}`,
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !excalidrawAPI) {
      return;
    }
    setBusyAction("import");
    setDrawerError(null);
    try {
      const contents = await file.text();
      await loadJsonContentsIntoEditor(contents, file.name);
      setDrawerOpen(false);
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error ? error.message : "Could not import file",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const filteredDrawings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return drawings;
    }
    return drawings.filter((entry) => entry.name.toLowerCase().includes(q));
  }, [drawings, searchQuery]);

  const ownerWinForRender = typeof window !== "undefined" ? window : null;
  const deviceFolderLabel = isIpadDevice(ownerWinForRender)
    ? "On My iPad → Excalidraw"
    : "On My iPhone / iPad → Excalidraw";
  const isPreviewOnly =
    isIosPreviewQuery(ownerWinForRender) &&
    !hasTauriInternals(ownerWinForRender);

  if (!isActive) {
    return null;
  }

  return (
    <div ref={rootRef} className="ios-overlay-root">
      {/* Hidden native file input for WKWebView Files picker import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".excalidraw,.excalidrawlib,application/json"
        style={{ display: "none" }}
        onChange={handleImportFileChange}
      />

      {/* Compact floating pill */}
      <div
        className="ios-floating-pill"
        role="toolbar"
        aria-label="iOS quick actions"
      >
        <button
          type="button"
          className={`ios-pill-btn${drawerOpen ? " ios-pill-btn--active" : ""}`}
          onClick={handleToggleDrawer}
          aria-expanded={drawerOpen}
          aria-label="Open local files drawer"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
          <span>Files</span>
        </button>

        <span className="ios-pill-divider" aria-hidden="true" />

        <button
          type="button"
          className={`ios-pill-btn${pencilOnly ? " ios-pill-btn--active" : ""}`}
          onClick={handleTogglePencilOnly}
          aria-pressed={pencilOnly}
          aria-label="Toggle Apple Pencil Only mode"
          title="Apple Pencil Only: finger pans, Apple Pencil draws"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
          <span>Pencil Only</span>
          {pencilOnly && <span className="ios-pill-dot" aria-hidden="true" />}
        </button>
      </div>

      {/* Slide-over Quick-Open Files Drawer */}
      {drawerOpen && (
        <>
          <div
            className="ios-drawer-backdrop"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="ios-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Local Drawings"
          >
            <div className="ios-drawer-header">
              <div className="ios-drawer-title-group">
                <h2 className="ios-drawer-title">Drawings</h2>
                <p className="ios-drawer-subtitle">{deviceFolderLabel}</p>
                {activeFileName && (
                  <div className="ios-drawer-active-badge" title={activeFileName}>
                    Editing: {activeFileName}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="ios-icon-btn"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close files drawer"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            {isPreviewOnly && (
              <div className="ios-preview-banner">
                Browser preview mode (?ios=1) — native Files storage activates
                inside the iOS app.
              </div>
            )}

            {/* Primary File Actions */}
            <div className="ios-drawer-section">
              <p className="ios-drawer-section-label">Workspace</p>
              <div className="ios-action-grid">
                <button
                  type="button"
                  className="ios-action-btn ios-action-btn--primary"
                  onClick={handleNewDrawingRequest}
                  disabled={busyAction !== null}
                >
                  <span>+ New</span>
                </button>
                <button
                  type="button"
                  className="ios-action-btn"
                  onClick={handleQuickSave}
                  disabled={busyAction !== null}
                >
                  <span>{activeFileName ? "Save" : "Save..."}</span>
                </button>
                <button
                  type="button"
                  className="ios-action-btn"
                  onClick={handleOpenSaveAs}
                  disabled={busyAction !== null}
                >
                  <span>Save As</span>
                </button>
                <button
                  type="button"
                  className="ios-action-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busyAction !== null}
                >
                  <span>Import</span>
                </button>
              </div>

              {confirmNewOpen && (
                <div className="ios-inline-form">
                  <p className="ios-inline-form-title">
                    Clear canvas and start a new drawing?
                  </p>
                  <div className="ios-inline-form-row">
                    <button
                      type="button"
                      className="ios-action-btn ios-action-btn--danger"
                      style={{ flex: 1 }}
                      onClick={executeNewDrawing}
                    >
                      Clear & New
                    </button>
                    <button
                      type="button"
                      className="ios-action-btn"
                      style={{ flex: 1 }}
                      onClick={() => setConfirmNewOpen(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {showSaveAs && (
                <form
                  className="ios-inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void performSaveToDocuments(saveAsInput);
                  }}
                >
                  <p className="ios-inline-form-title">
                    Save to Excalidraw folder (.excalidraw)
                  </p>
                  <div className="ios-inline-form-row">
                    <input
                      type="text"
                      className="ios-text-input"
                      value={saveAsInput}
                      onChange={(e) => setSaveAsInput(e.target.value)}
                      placeholder="Drawing name"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="ios-action-btn ios-action-btn--primary"
                      disabled={busyAction !== null}
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}

              {drawerError && (
                <div className="ios-status-msg" role="alert">
                  {drawerError}
                </div>
              )}
            </div>

            {/* Export & Share */}
            <div className="ios-drawer-section">
              <p className="ios-drawer-section-label">Export &amp; Share</p>
              <div className="ios-export-grid">
                <button
                  type="button"
                  className="ios-action-btn"
                  onClick={() => void handleExport("png")}
                  disabled={busyAction !== null}
                >
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  className="ios-action-btn"
                  onClick={() => void handleExport("svg")}
                  disabled={busyAction !== null}
                >
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  className="ios-action-btn"
                  onClick={() => void handleExport("excalidraw")}
                  disabled={busyAction !== null}
                >
                  <span>.excalidraw</span>
                </button>
              </div>
            </div>

            {/* Search & Refresh */}
            <div className="ios-search-row">
              <input
                type="search"
                className="ios-text-input"
                placeholder="Search drawings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search local drawings"
              />
              <button
                type="button"
                className="ios-icon-btn"
                onClick={() => void refreshDrawings()}
                disabled={loadingList}
                aria-label="Refresh drawings list"
                title="Refresh"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                  <path d="M21 3v5h-5" />
                </svg>
              </button>
            </div>

            {/* Local Drawings List */}
            <div className="ios-drawer-list">
              {loadingList && drawings.length === 0 ? (
                <div className="ios-empty-state">Loading drawings...</div>
              ) : filteredDrawings.length === 0 ? (
                <div className="ios-empty-state">
                  {drawings.length === 0
                    ? "No saved drawings yet. Tap Save As to store your first .excalidraw file in the Files app."
                    : "No drawings match your search."}
                </div>
              ) : (
                filteredDrawings.map((entry) => {
                  const isCurrent = activeFileName === entry.name;
                  const isRenaming = renamingName === entry.name;
                  const isDeleting = deletingName === entry.name;

                  return (
                    <div
                      key={entry.path || entry.name}
                      className={`ios-file-card${
                        isCurrent ? " ios-file-card--active" : ""
                      }`}
                    >
                      {isRenaming ? (
                        <form
                          className="ios-inline-form-row"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleCommitRename(entry.name);
                          }}
                        >
                          <input
                            type="text"
                            className="ios-text-input"
                            value={renameInput}
                            onChange={(e) => setRenameInput(e.target.value)}
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="ios-action-btn ios-action-btn--primary"
                            disabled={busyAction !== null}
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            className="ios-action-btn"
                            onClick={() => setRenamingName(null)}
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <div className="ios-file-row">
                          <button
                            type="button"
                            className="ios-file-main"
                            onClick={() => void handleOpenDrawing(entry)}
                            disabled={busyAction !== null}
                          >
                            <span className="ios-file-name">
                              {stripExcalidrawExt(entry.name)}
                            </span>
                            <span className="ios-file-meta">
                              {formatModifiedDate(entry.modifiedMs)}
                              {entry.modifiedMs ? " · " : ""}
                              {formatFileSize(entry.sizeBytes)}
                            </span>
                          </button>

                          <div className="ios-file-actions">
                            <button
                              type="button"
                              className="ios-icon-btn"
                              onClick={() => handleStartRename(entry)}
                              aria-label={`Rename ${entry.name}`}
                              title="Rename"
                            >
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              className="ios-icon-btn ios-icon-btn--danger"
                              onClick={() => {
                                setDeletingName(isDeleting ? null : entry.name);
                                setRenamingName(null);
                              }}
                              aria-label={`Delete ${entry.name}`}
                              title="Delete"
                            >
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M3 6h18" />
                                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      )}

                      {isDeleting && (
                        <div className="ios-inline-form-row">
                          <button
                            type="button"
                            className="ios-action-btn ios-action-btn--danger"
                            style={{ flex: 1 }}
                            onClick={() => void handleCommitDelete(entry.name)}
                            disabled={busyAction !== null}
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            className="ios-action-btn"
                            style={{ flex: 1 }}
                            onClick={() => setDeletingName(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
};
