# Architecture Decision Records

## ADR-001: Architecture — Tauri v2 Desktop Shell + Progressive Rust Port
Status: accepted (2026-12-06)
Context: Excalidraw (`github.com/excalidraw/excalidraw`) is a React + TypeScript + Vite web monorepo (`excalidraw-app` + `packages/*`), not an Electron app. The user requested a standalone Windows `.exe` built with Tauri v2 (Rust) and `rust-anything` migration.
Decision: Keep the React/Canvas2D UI (`keep` units) running inside Tauri v2's WebView2, implement the native desktop shell (file open/save/association, windowing, packaging) in Rust (`src-tauri/`), and progressively port pure TypeScript logic units (`packages/math`, `packages/utils`, etc.) to Rust via `rust-anything` (`bridge` -> `record` -> `diff` -> `gate`).
Consequences: Delivers a working Windows `.exe` and NSIS installer immediately at Checkpoint 1 while preserving 100% Excalidraw UI parity, then migrates core pure logic into Rust unit by unit.

## ADR-002: Scope — Offline-First Desktop App
Status: accepted (2026-12-06)
Context: Excalidraw's web build includes optional Firebase/Socket.IO live collaboration, Sentry tracking, and Excalidraw+ links.
Decision: Build as an offline-first desktop app: local drawing, native Windows Open/Save/Save As dialogs (`.excalidraw` files), PNG/SVG export, local persistence, and `.excalidraw` file association. Cloud/Firebase collaboration and tracking/Sentry are disabled or optional.
Consequences: App runs fully offline with no external backend dependency.

## ADR-003: Packaging & Target — Windows Portable `.exe` + NSIS Installer
Status: accepted (2026-12-06)
Context: Target OS is Windows (`x86_64-pc-windows-msvc`).
Decision: Produce both the standalone release `.exe` (`src-tauri/target/release/excalidraw-desktop.exe`) and the Tauri v2 NSIS `.exe` setup installer (`src-tauri/target/release/bundle/nsis/*.exe`).
Consequences: Users can either run the standalone binary directly or install with `.excalidraw` file association via NSIS.

## ADR-004: Equivalence Bar for `rust-anything` Unit Ports
Status: accepted (2026-12-06)
Context: Excalidraw's `packages/math` and geometry code use IEEE-754 floating-point operations where Rust and V8 can differ at the final ULP due to instruction selection or libm differences.
Decision: Use `--float-tolerance 1e-9` for math/geometry units, and require exact match for strings, integers, booleans, and errors.
Consequences: All math unit `record`, `diff`, and `gate` invocations must note `--float-tolerance 1e-9` explicitly in reports.

## ADR-005: Checkpoints
Status: accepted (2026-12-06)
Context: Whole-app migration spans desktop packaging plus multiple TypeScript unit waves.
Decision: Pause at Checkpoint 1 after the Tauri v2 `.exe` and NSIS installer are built and verified, then pause after each `rust-anything` unit/wave passes `gate`.
Consequences: User reviews the desktop build and approves each unit's `--end-state` before porting begins.
