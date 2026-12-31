# Excalidraw Rust Migration Map

## Goal
Package `excalidraw/excalidraw` as an offline-first Windows `.exe` + NSIS installer using **Tauri v2 (Rust)**, and progressively port pure TypeScript logic units to Rust via `rust-anything`.

## Decisions Index
See [DECISIONS.md](./DECISIONS.md):
- `ADR-001`: Tauri v2 Desktop Shell + Progressive Rust Port
- `ADR-002`: Offline-First Desktop Scope
- `ADR-003`: Windows Portable `.exe` + NSIS Installer
- `ADR-004`: Equivalence Bar (`--float-tolerance 1e-9` for math/geometry, exact otherwise)
- `ADR-005`: Checkpoints (Checkpoint 1 after Tauri `.exe`, then after each `gate`)

## Checkpoints
- **Checkpoint 1**: Tauri v2 Windows `.exe` + NSIS installer built & verified + `rust-anything analyze` plan ready — `done` (2026-12-06)
  - Standalone `.exe`: `src-tauri/target/release/excalidraw-desktop.exe`
  - NSIS installer: `src-tauri/target/release/bundle/nsis/Excalidraw_0.1.0_x64-setup.exe`
  - `cargo fmt --check`, `cargo clippy -- -D warnings`, and `tauri build --bundles nsis` all passed.

## Units (`rust-anything analyze`)
From [plan.md](./plan.md) and [analyze.json](./analyze.json):
- **Totals**: 12 packages, 369 source files (~150,000 lines), 176 test files, 227 units (`135` ready, `44` caution, `3` blocked, `45` keep in source language).

### Top `start_here` Units
| # | Unit | Lines | Priority | Readiness | Bridge | State |
| ---: | --- | ---: | ---: | ---: | --- | --- |
| 1 | `packages/math/src/polygon.ts` | 185 | 86 | 100 | napi-rs (`rust/polygon-rs`) | done (2026-12-06; 8/9 ported, `polygon` kept in TS; diff 1699/1699 `--float-tolerance 1e-9`; gate passed) |
| 2 | `packages/excalidraw/renderOverrides.ts` | 66 | 82 | 100 | napi-rs | open |
| 3 | `packages/math/src/pca.ts` | 184 | 79 | 100 | wasm-bindgen | open |
| 4 | `packages/math/src/ellipse.ts` | 215 | 76 | 100 | wasm-bindgen | open |
| 5 | `packages/sloppy/src/hachure.ts` | 175 | 76 | 97 | wasm-bindgen | open |
| 6 | `packages/math/src/curve.ts` | 487 | 76 | 94 | wasm-bindgen | open |
| 7 | `packages/excalidraw/textAutoResizeHandle.ts` | 77 | 75 | 100 | napi-rs | open |
| 8 | `packages/common/src/keys.ts` | 142 | 75 | 100 | napi-rs | open |
| 9 | `packages/math/src/segment.ts` | 177 | 75 | 100 | wasm-bindgen | open |
| 10 | `packages/fractional-indexing/src/index.ts` | 303 | 75 | 73 | wasm-bindgen | open |

### `@excalidraw/math` Port Order (Waves 0–6)
- **Wave 0**: `constants.ts`, `random.ts`, `pointsOnCurve.ts`, `types.ts`, `utils.ts`
- **Wave 1**: `curveToBezier.ts`, `range.ts`, `triangle.ts`, `angle.ts`, `vector.ts`
- **Wave 2**: `point.ts`
- **Wave 3**: `ellipse.ts`, `line.ts`, `pca.ts`, `polygon.ts`, `curve.ts`
- **Wave 4**: `segment.ts`
- **Wave 5**: `rectangle.ts`
- **Wave 6**: `index.ts`

### Blocked Units (Keep in JS / Redesign)
- `packages/excalidraw/i18n.ts` — dynamic code (`eval` / `new Function` / computed imports)
- `packages/excalidraw/subset/woff2/` — dynamic code
- `scripts/` — build tooling with dynamic code

### `keep` Units (45 units)
- React UI, components, hooks, actions, `excalidraw-app` UI/collab/storage shells stay in TypeScript inside Tauri WebView2.

## Out of Scope (for Desktop Offline App)
- Live Firebase/Socket.IO multiplayer backend hosting
- Excalidraw+ SaaS cloud integrations and Sentry telemetry
- Pure React/Canvas2D UI rendering (`keep` units inside WebView2)
