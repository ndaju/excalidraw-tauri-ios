# Rust migration plan: ExcaliDraw (TypeScript/JavaScript)

12 packages, 369 source files (150000 lines), 176 test files, 231 UI files, grouped into 227 units.

| Ready | Caution | Blocked | Keep in source language |
| ---: | ---: | ---: | ---: |
| 135 | 44 | 3 | 45 |

> 3 files had parse errors; their units are marked caution.

## Start here

Best first ports: safe to port (readiness) and worth porting (loops and string work, tests, size).

| # | Unit | Lines | Priority | Readiness | Tests | Bridge | Main risks |
| ---: | --- | ---: | ---: | ---: | ---: | --- | --- |
| 1 | `packages/math/src/polygon.ts` | 185 | 86 | 100 | 1 | wasm-bindgen | String offsets and slicing (1) |
| 2 | `packages/excalidraw/renderOverrides.ts` | 66 | 82 | 100 | 1 | napi-rs | Insertion-ordered maps and object keys (2); Exceptions (1) |
| 3 | `packages/math/src/pca.ts` | 184 | 79 | 100 | 1 | wasm-bindgen | - |
| 4 | `packages/math/src/ellipse.ts` | 215 | 76 | 100 | 1 | wasm-bindgen | - |
| 5 | `packages/sloppy/src/hachure.ts` | 175 | 76 | 97 | 0 | wasm-bindgen | Number semantics (2) |
| 6 | `packages/math/src/curve.ts` | 487 | 76 | 94 | 1 | wasm-bindgen | Callback-shaped APIs (1) |
| 7 | `packages/excalidraw/textAutoResizeHandle.ts` | 77 | 75 | 100 | 1 | napi-rs | - |
| 8 | `packages/common/src/keys.ts` | 142 | 75 | 100 | 1 | napi-rs | Insertion-ordered maps and object keys (1) |
| 9 | `packages/math/src/segment.ts` | 177 | 75 | 100 | 3 | wasm-bindgen | - |
| 10 | `packages/fractional-indexing/src/index.ts` | 303 | 75 | 73 | 0 | wasm-bindgen | String offsets and slicing (27); Exceptions (10); Number semantics (1) |

### `packages/math/src/polygon.ts`

185 lines in 1 file, wave 3, priority 86, readiness 100, bridge **wasm-bindgen**.

- 1 test file imports it directly.
- Portable code: wasm-bindgen keeps it running in browsers and Node. It needs the wasm32-unknown-unknown target and wasm-bindgen; `bridge --kind napi` runs with what Node already has.
- String offsets and slicing x1: `packages/math/src/polygon.ts:97`

### `packages/excalidraw/renderOverrides.ts`

66 lines in 1 file, wave 4, priority 82, readiness 100, bridge **napi-rs**.

- Import cycle with packages/excalidraw/components/FontPicker/, packages/excalidraw/components/CommandPalette/, packages/excalidraw/wysiwyg/, packages/excalidraw/lasso/, packages/excalidraw/laserTrails.ts, packages/excalidraw/gesture.ts, packages/excalidraw/eraser/, packages/excalidraw/drawShapeTrail.ts, packages/excalidraw/components/main-menu/, packages/excalidraw/components/canvases/, packages/excalidraw/components/ViewportStatusFrame/, packages/excalidraw/components/TTDDialog/hooks/, packages/excalidraw/components/dropdownMenu/, packages/excalidraw/components/TTDDialog/utils/, packages/excalidraw/components/TTDDialog/Chat/, packages/excalidraw/components/TTDDialog/, packages/excalidraw/components/Stats/, packages/excalidraw/components/Sidebar/, packages/excalidraw/components/hoc/, packages/excalidraw/components/OverwriteConfirm/, packages/excalidraw/components/Minimap/, packages/excalidraw/components/regions/, packages/excalidraw/context/, packages/excalidraw/hooks/, packages/excalidraw/components/TopPicksDnD/, packages/excalidraw/components/ColorPicker/, packages/excalidraw/snapping.ts, packages/excalidraw/components/hyperlink/, packages/excalidraw/viewport.ts, packages/excalidraw/scene/, packages/excalidraw/clients.ts, packages/excalidraw/renderer/, packages/excalidraw/animatedTrail.ts, packages/excalidraw/components/, packages/excalidraw/data/, packages/excalidraw/clipboard.ts, packages/excalidraw/types.ts, packages/excalidraw/appState.ts, packages/excalidraw/actions/: port them together.
- 1 test file imports it directly.
- Insertion-ordered maps and object keys x2: `packages/excalidraw/renderOverrides.ts:13`, `packages/excalidraw/renderOverrides.ts:63`
- Exceptions x1: `packages/excalidraw/renderOverrides.ts:23`

### `packages/math/src/pca.ts`

184 lines in 1 file, wave 3, priority 79, readiness 100, bridge **wasm-bindgen**.

- 1 test file imports it directly.
- Portable code: wasm-bindgen keeps it running in browsers and Node. It needs the wasm32-unknown-unknown target and wasm-bindgen; `bridge --kind napi` runs with what Node already has.

### `packages/math/src/ellipse.ts`

215 lines in 1 file, wave 3, priority 76, readiness 100, bridge **wasm-bindgen**.

- 1 test file imports it directly.
- Portable code: wasm-bindgen keeps it running in browsers and Node. It needs the wasm32-unknown-unknown target and wasm-bindgen; `bridge --kind napi` runs with what Node already has.

### `packages/sloppy/src/hachure.ts`

175 lines in 1 file, wave 0, priority 76, readiness 97, bridge **wasm-bindgen**.

- Leaf: imports no other unit.
- Portable code: wasm-bindgen keeps it running in browsers and Node. It needs the wasm32-unknown-unknown target and wasm-bindgen; `bridge --kind napi` runs with what Node already has.
- Number semantics x2: `packages/sloppy/src/hachure.ts:178`, `packages/sloppy/src/hachure.ts:179`

## Order by package

Packages come after the workspace packages they use. Inside a package, port by wave: a unit's imports are in earlier waves.

### 1. @excalidraw/fractional-indexing (`packages/fractional-indexing`, portable, 1 test file)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/fractional-indexing/src/index.ts` | ready | 303 | 73 | wasm-bindgen | String offsets and slicing (27); Exceptions (10) |

### 2. @excalidraw/laser-pointer (`packages/laser-pointer`, portable, 0 test files)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/laser-pointer/src/math.ts` | ready | 82 | 93 | wasm-bindgen | - |
| 1 | `packages/laser-pointer/src/simplify.ts` | ready | 35 | 88 | wasm-bindgen | String offsets and slicing (4) |
| 2 | `packages/laser-pointer/src/state.ts` | caution | 292 | 88 | wasm-bindgen | Callback-shaped APIs (1); Exceptions (1) |
| 3 | `packages/laser-pointer/src/index.ts` | ready | 2 | 100 | wasm-bindgen | - |

### 3. @excalidraw/math (`packages/math`, portable, 49 test files)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/math/src/constants.ts` | ready | 54 | 100 | wasm-bindgen | - |
| 0 | `packages/math/src/random.ts` | ready | 19 | 100 | wasm-bindgen | Clock and random numbers (2); Number semantics (1) |
| 0 | `packages/math/src/pointsOnCurve.ts` | ready | 145 | 97 | wasm-bindgen | - |
| 0 | `packages/math/src/types.ts` | ready | 138 | 92 | wasm-bindgen | - |
| 0 | `packages/math/src/utils.ts` | ready | 26 | 92 | wasm-bindgen | Dynamic typing (1) |
| 1 | `packages/math/src/curveToBezier.ts` | ready | 48 | 100 | wasm-bindgen | Exceptions (1) |
| 1 | `packages/math/src/range.ts` | ready | 72 | 100 | wasm-bindgen | - |
| 1 | `packages/math/src/triangle.ts` | ready | 24 | 100 | wasm-bindgen | - |
| 1 | `packages/math/src/angle.ts` | ready | 64 | 99 | wasm-bindgen | - |
| 1 | `packages/math/src/vector.ts` | ready | 144 | 97 | wasm-bindgen | - |
| 2 | `packages/math/src/point.ts` | ready | 247 | 92 | wasm-bindgen | - |
| 3 | `packages/math/src/ellipse.ts` | ready | 215 | 100 | wasm-bindgen | - |
| 3 | `packages/math/src/line.ts` | ready | 35 | 100 | wasm-bindgen | - |
| 3 | `packages/math/src/pca.ts` | ready | 184 | 100 | wasm-bindgen | - |
| 3 | `packages/math/src/polygon.ts` | ready | 185 | 100 | wasm-bindgen | String offsets and slicing (1) |
| 3 | `packages/math/src/curve.ts` | ready | 487 | 94 | wasm-bindgen | Callback-shaped APIs (1) |
| 4 | `packages/math/src/segment.ts` | ready | 177 | 100 | wasm-bindgen | - |
| 5 | `packages/math/src/rectangle.ts` | ready | 33 | 100 | wasm-bindgen | - |
| 6 | `packages/math/src/index.ts` | ready | 17 | 100 | wasm-bindgen | - |

### 4. @excalidraw/common (`packages/common`, node, 104 test files, uses @excalidraw/math)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/common/src/bounds.ts` | ready | 23 | 100 | napi-rs | - |
| 0 | `packages/common/src/binary-heap.ts` | caution | 90 | 96 | napi-rs | String offsets and slicing (2); Callback-shaped APIs (1) |
| 0 | `packages/common/src/promise-pool.ts` | caution | 43 | 90 | napi-rs | Callback-shaped APIs (6); Insertion-ordered maps and object keys (1) |
| 0 | `packages/common/src/versionedSnapshotStore.ts` | caution | 58 | 89 | napi-rs | Callback-shaped APIs (6); Insertion-ordered maps and object keys (2) |
| 0 | `packages/common/src/utility-types.ts` | ready | 60 | 83 | napi-rs | Dynamic typing (12); Callback-shaped APIs (5) |
| 0 | `packages/common/debug.ts` | caution | 192 | 82 | napi-rs | Insertion-ordered maps and object keys (8); Dynamic typing (2) |
| 0 | `packages/common/src/editorInterface.ts` | ready | 195 | 81 | napi-rs | String offsets and slicing (4); Dynamic typing (4) |
| 0 | `packages/common/src/colors.ts` | ready | 391 | 73 | napi-rs | String offsets and slicing (2); Dynamic typing (2) |
| 1 | `packages/common/src/keys.ts` | ready | 142 | 100 | napi-rs | Insertion-ordered maps and object keys (1) |
| 1 | `packages/common/src/types.ts` | ready | 19 | 91 | napi-rs | Callback-shaped APIs (1) |
| 1 | `packages/common/src/constants.ts` | ready | 662 | 58 | napi-rs | String offsets and slicing (6); Insertion-ordered maps and object keys (3) |
| 2 | `packages/common/src/points.ts` | ready | 70 | 100 | napi-rs | Number semantics (2) |
| 2 | `packages/common/src/emitter.ts` | caution | 40 | 95 | napi-rs | Dynamic typing (2); Callback-shaped APIs (1) |
| 2 | `packages/common/src/font-metadata.ts` | ready | 233 | 93 | napi-rs | Insertion-ordered maps and object keys (1); Reflection and prototypes (1) |
| 2 | `packages/common/src/utils.ts` | caution | 1095 | 15 | napi-rs | String offsets and slicing (8); Regexes built at runtime (2) |
| 3 | `packages/common/src/queue.ts` | caution | 39 | 100 | napi-rs | Dynamic typing (2); Callback-shaped APIs (1) |
| 3 | `packages/common/src/url.ts` | ready | 30 | 100 | napi-rs | Exceptions (1) |
| 3 | `packages/common/src/random.ts` | ready | 27 | 99 | napi-rs | Number semantics (10); Clock and random numbers (1) |
| 3 | `packages/common/src/appEventBus.ts` | caution | 112 | 88 | napi-rs | Dynamic typing (5); Insertion-ordered maps and object keys (3) |
| 4 | `packages/common/src/index.ts` | ready | 18 | 100 | napi-rs | - |

### 5. excalidraw-monorepo (`.`, node, 0 test files, uses @excalidraw/common)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `public/` | ready | 18 | 95 | napi-rs | String offsets and slicing (1) |
| 0 | `scripts/woff2/` | ready | 316 | 70 | napi-rs | Async and promises (5); Insertion-ordered maps and object keys (1) |
| 0 | `scripts/stats/` | caution | 1306 | 25 | napi-rs | String offsets and slicing (12); Async and promises (46) |
| 1 | `setupTests.ts` | ready | 165 | 55 | napi-rs | Async and promises (7); Reflection and prototypes (4) |
| 1 | `scripts/` | blocked | 1624 | 0 | napi-rs | String offsets and slicing (15); Dynamic code (eval, new Function, computed import) (5) |

### 6. @excalidraw/sloppy (`packages/sloppy`, portable, 6 test files, uses @excalidraw/math)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/sloppy/src/hachure.ts` | ready | 175 | 97 | wasm-bindgen | Number semantics (2) |
| 0 | `packages/sloppy/src/geometry.ts` | ready | 15 | 92 | wasm-bindgen | - |
| 0 | `packages/sloppy/src/pathData/` | ready | 522 | 76 | wasm-bindgen | String offsets and slicing (3); Number semantics (5) |
| 1 | `packages/sloppy/src/pointsOnPath.ts` | ready | 70 | 100 | wasm-bindgen | - |
| 1 | `packages/sloppy/src/core.ts` | ready | 87 | 91 | wasm-bindgen | - |
| 2 | `packages/sloppy/src/fillers/` | ready | 352 | 83 | wasm-bindgen | Callback-shaped APIs (5); Class inheritance (2) |
| 3 | `packages/sloppy/src/renderer.ts` | ready | 701 | 85 | wasm-bindgen | - |
| 4 | `packages/sloppy/src/generator.ts` | caution | 359 | 88 | wasm-bindgen | Number semantics (1) |
| 5 | `packages/sloppy/src/svg.ts` | caution | 161 | 97 | wasm-bindgen | - |
| 5 | `packages/sloppy/src/canvas.ts` | caution | 190 | 96 | wasm-bindgen | Number semantics (1) |
| 6 | `packages/sloppy/src/rough.ts` | ready | 20 | 100 | wasm-bindgen | - |
| 7 | `packages/sloppy/src/index.ts` | ready | 17 | 100 | wasm-bindgen | - |

### 7. @excalidraw/element (`packages/element`, portable, 78 test files, uses @excalidraw/common, @excalidraw/fractional-indexing, @excalidraw/laser-pointer, @excalidraw/math, @excalidraw/sloppy)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/element/src/containerCache.ts` | ready | 29 | 100 | wasm-bindgen | - |
| 0 | `packages/element/src/renderCache.ts` | ready | 24 | 99 | wasm-bindgen | - |
| 0 | `packages/element/src/viewport.ts` | ready | 78 | 99 | wasm-bindgen | - |
| 0 | `packages/element/src/arrowStacking.ts` | ready | 45 | 98 | wasm-bindgen | - |
| 0 | `packages/element/src/frameChildren.ts` | ready | 14 | 98 | wasm-bindgen | - |
| 0 | `packages/element/src/comparisons.ts` | ready | 58 | 97 | wasm-bindgen | - |
| 0 | `packages/element/src/sizeHelpers.ts` | ready | 178 | 95 | wasm-bindgen | Number semantics (2) |
| 0 | `packages/element/src/boundText.ts` | ready | 52 | 94 | wasm-bindgen | - |
| 0 | `packages/element/src/geometricShapes.ts` | ready | 451 | 94 | wasm-bindgen | - |
| 0 | `packages/element/src/distance.ts` | ready | 154 | 93 | wasm-bindgen | - |
| 0 | `packages/element/src/selection.ts` | ready | 246 | 92 | wasm-bindgen | Insertion-ordered maps and object keys (3) |
| 0 | `packages/element/src/heading.ts` | ready | 264 | 88 | wasm-bindgen | - |
| 0 | `packages/element/src/transformHandles.ts` | ready | 322 | 87 | wasm-bindgen | - |
| 0 | `packages/element/src/renderEnvironment.ts` | caution | 115 | 86 | wasm-bindgen | Callback-shaped APIs (4); Exceptions (3) |
| 0 | `packages/element/src/sceneElements.ts` | ready | 52 | 82 | wasm-bindgen | String offsets and slicing (1); Number semantics (4) |
| 0 | `packages/element/src/fractionalIndex.ts` | ready | 400 | 81 | wasm-bindgen | Insertion-ordered maps and object keys (1); Class inheritance (1) |
| 0 | `packages/element/src/mutateElement.ts` | caution | 177 | 80 | wasm-bindgen | Dynamic typing (8); Insertion-ordered maps and object keys (3) |
| 0 | `packages/element/src/textMeasurements.ts` | ready | 257 | 80 | wasm-bindgen | String offsets and slicing (1); Reflection and prototypes (1) |
| 0 | `packages/element/src/textElement.ts` | ready | 532 | 78 | wasm-bindgen | Insertion-ordered maps and object keys (1); Number semantics (5) |
| 0 | `packages/element/src/typeChecks.ts` | ready | 386 | 76 | wasm-bindgen | Dynamic typing (2) |
| 0 | `packages/element/src/types.ts` | ready | 732 | 70 | wasm-bindgen | Callback-shaped APIs (4); Dynamic typing (1) |
| 0 | `packages/element/src/collision.ts` | ready | 939 | 69 | wasm-bindgen | Reflection and prototypes (1) |
| 0 | `packages/element/src/Scene.ts` | caution | 385 | 64 | wasm-bindgen | String offsets and slicing (2); Insertion-ordered maps and object keys (5) |
| 0 | `packages/element/src/groups.ts` | ready | 288 | 64 | wasm-bindgen | String offsets and slicing (6); Insertion-ordered maps and object keys (6) |
| 0 | `packages/element/src/textWrapping.ts` | ready | 701 | 63 | wasm-bindgen | String offsets and slicing (5); Regexes built at runtime (1) |
| 0 | `packages/element/src/stickyNote.ts` | ready | 921 | 58 | wasm-bindgen | String offsets and slicing (1); Insertion-ordered maps and object keys (5) |
| 0 | `packages/element/src/utils.ts` | ready | 806 | 58 | wasm-bindgen | String offsets and slicing (2); Insertion-ordered maps and object keys (2) |
| 0 | `packages/element/src/frame.ts` | ready | 1005 | 52 | wasm-bindgen | String offsets and slicing (3); Insertion-ordered maps and object keys (21) |
| 0 | `packages/element/src/bounds.ts` | caution | 1686 | 46 | wasm-bindgen | Insertion-ordered maps and object keys (2); Callback-shaped APIs (2) |
| 0 | `packages/element/src/shape.ts` | caution | 1295 | 43 | wasm-bindgen | String offsets and slicing (2); Dynamic typing (1) |
| 0 | `packages/element/src/elbowArrow.ts` | caution | 2286 | 25 | wasm-bindgen | String offsets and slicing (5); Insertion-ordered maps and object keys (3) |
| 0 | `packages/element/src/linearElementEditor.ts` | caution | 2691 | 7 | wasm-bindgen | String offsets and slicing (3); Insertion-ordered maps and object keys (9) |
| 0 | `packages/element/src/binding.ts` | caution | 3335 | 0 | wasm-bindgen | String offsets and slicing (3); Insertion-ordered maps and object keys (15) |
| 1 | `packages/element/src/align.ts` | caution | 77 | 100 | wasm-bindgen | - |
| 1 | `packages/element/src/arrowheads.ts` | ready | 29 | 100 | wasm-bindgen | - |
| 1 | `packages/element/src/distribute.ts` | caution | 98 | 100 | wasm-bindgen | - |
| 1 | `packages/element/src/showSelectedShapeActions.ts` | ready | 26 | 100 | wasm-bindgen | - |
| 1 | `packages/element/src/elementLink.ts` | ready | 86 | 97 | wasm-bindgen | Insertion-ordered maps and object keys (1); Exceptions (3) |
| 1 | `packages/element/src/positionElementsOnGrid.ts` | caution | 95 | 96 | wasm-bindgen | String offsets and slicing (1) |
| 1 | `packages/element/src/sortElements.ts` | ready | 102 | 95 | wasm-bindgen | Insertion-ordered maps and object keys (2) |
| 1 | `packages/element/src/visualdebug.ts` | ready | 234 | 95 | wasm-bindgen | Dynamic typing (1); Clock and random numbers (2) |
| 1 | `packages/element/src/dragElements.ts` | ready | 387 | 91 | wasm-bindgen | Insertion-ordered maps and object keys (1) |
| 1 | `packages/element/src/resizeTest.ts` | ready | 266 | 86 | wasm-bindgen | String offsets and slicing (1); Insertion-ordered maps and object keys (4) |
| 1 | `packages/element/src/newElement.ts` | ready | 662 | 83 | wasm-bindgen | - |
| 1 | `packages/element/src/image.ts` | ready | 139 | 82 | wasm-bindgen | Async and promises (6); Dynamic typing (2) |
| 1 | `packages/element/src/arrows/` | ready | 618 | 78 | wasm-bindgen | Dynamic typing (2); Insertion-ordered maps and object keys (2) |
| 1 | `packages/element/src/resizeElements.ts` | ready | 1483 | 63 | wasm-bindgen | Dynamic typing (2); Insertion-ordered maps and object keys (2) |
| 1 | `packages/element/src/zindex.ts` | ready | 548 | 60 | wasm-bindgen | String offsets and slicing (25); Insertion-ordered maps and object keys (5) |
| 1 | `packages/element/src/bucketFill.ts` | caution | 1815 | 35 | wasm-bindgen | String offsets and slicing (4); Insertion-ordered maps and object keys (24) |
| 2 | `packages/element/src/arrowEndpointText.ts` | ready | 261 | 96 | wasm-bindgen | - |
| 2 | `packages/element/src/cropElement.ts` | ready | 319 | 93 | wasm-bindgen | - |
| 2 | `packages/element/src/convertToShape.ts` | ready | 759 | 85 | wasm-bindgen | Callback-shaped APIs (3) |
| 2 | `packages/element/src/flowchart.ts` | ready | 627 | 81 | wasm-bindgen | Insertion-ordered maps and object keys (7) |
| 2 | `packages/element/src/embeddable.ts` | ready | 505 | 75 | wasm-bindgen | Regex features the `regex` crate lacks (4); String offsets and slicing (1) |
| 2 | `packages/element/src/listMarker.ts` | caution | 326 | 71 | wasm-bindgen | String offsets and slicing (11); Regex features the `regex` crate lacks (1) |
| 2 | `packages/element/src/transform.ts` | caution | 1147 | 70 | wasm-bindgen | Insertion-ordered maps and object keys (8); Dynamic typing (1) |
| 2 | `packages/element/src/duplicate.ts` | caution | 603 | 66 | wasm-bindgen | String offsets and slicing (1); Insertion-ordered maps and object keys (12) |
| 3 | `packages/element/src/renderElement.ts` | ready | 1303 | 58 | wasm-bindgen | String offsets and slicing (1); Dynamic typing (1) |
| 4 | `packages/element/src/index.ts` | ready | 60 | 100 | wasm-bindgen | - |

### 8. @excalidraw/history (`packages/history`, portable, 10 test files, uses @excalidraw/common, @excalidraw/element)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/history/src/captureUpdate.ts` | ready | 35 | 97 | wasm-bindgen | - |
| 0 | `packages/history/src/types.ts` | ready | 51 | 93 | wasm-bindgen | Callback-shaped APIs (1) |
| 0 | `packages/history/src/deltaBase.ts` | caution | 389 | 62 | wasm-bindgen | Insertion-ordered maps and object keys (14); Reflection and prototypes (10) |
| 1 | `packages/history/src/storeSnapshot.ts` | ready | 358 | 79 | wasm-bindgen | Insertion-ordered maps and object keys (7); Reflection and prototypes (2) |
| 1 | `packages/history/src/store.ts` | caution | 509 | 70 | wasm-bindgen | Dynamic typing (5); Insertion-ordered maps and object keys (4) |
| 1 | `packages/history/src/delta.ts` | caution | 1589 | 37 | wasm-bindgen | Insertion-ordered maps and object keys (41); Callback-shaped APIs (7) |
| 2 | `packages/history/src/history.ts` | caution | 224 | 88 | wasm-bindgen | Callback-shaped APIs (2); Insertion-ordered maps and object keys (1) |
| 3 | `packages/history/src/index.ts` | ready | 7 | 100 | wasm-bindgen | - |

### 9. @excalidraw/excalidraw (`packages/excalidraw`, node, 146 test files, uses @excalidraw/common, @excalidraw/element, @excalidraw/fractional-indexing, @excalidraw/history, @excalidraw/laser-pointer, @excalidraw/math, @excalidraw/sloppy)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/excalidraw/env.cjs` | ready | 16 | 100 | napi-rs | Insertion-ordered maps and object keys (1) |
| 0 | `packages/excalidraw/textAutoResizeHandle.ts` | ready | 77 | 100 | napi-rs | - |
| 0 | `packages/excalidraw/mermaid.ts` | ready | 46 | 98 | napi-rs | Regex features the `regex` crate lacks (1); Regexes built at runtime (1) |
| 0 | `packages/excalidraw/data/ai/` | ready | 261 | 97 | napi-rs | - |
| 0 | `packages/excalidraw/deburr.ts` | ready | 88 | 95 | napi-rs | Regexes built at runtime (1) |
| 0 | `packages/excalidraw/analytics.ts` | ready | 43 | 90 | napi-rs | Insertion-ordered maps and object keys (1); Exceptions (1) |
| 0 | `packages/excalidraw/reactUtils.ts` | keep | 59 | 89 | keep | Callback-shaped APIs (4); Dynamic typing (2) |
| 0 | `packages/excalidraw/editor-jotai.ts` | ready | 15 | 87 | napi-rs | - |
| 0 | `packages/excalidraw/errors.ts` | caution | 81 | 82 | napi-rs | Class inheritance (7); Dynamic typing (2) |
| 0 | `packages/excalidraw/polyfill.ts` | ready | 113 | 78 | napi-rs | String offsets and slicing (4); Reflection and prototypes (6) |
| 0 | `packages/excalidraw/subset/harfbuzz/` | ready | 280 | 73 | napi-rs | String offsets and slicing (4); Async and promises (3) |
| 0 | `packages/excalidraw/charts/` | caution | 1552 | 48 | napi-rs | String offsets and slicing (11); Insertion-ordered maps and object keys (1) |
| 0 | `packages/excalidraw/subset/woff2/` | blocked | 4158 | 0 | napi-rs | String offsets and slicing (26); Dynamic code (eval, new Function, computed import) (4) |
| 1 | `packages/excalidraw/workers.ts` | caution | 131 | 87 | napi-rs | Async and promises (5); Callback-shaped APIs (3) |
| 1 | `packages/excalidraw/i18n.ts` | blocked | 153 | 72 | napi-rs | String offsets and slicing (1); Dynamic code (eval, new Function, computed import) (1) |
| 2 | `packages/excalidraw/shortcut.ts` | ready | 17 | 88 | napi-rs | Regex features the `regex` crate lacks (3) |
| 2 | `packages/excalidraw/subset/` | ready | 219 | 81 | napi-rs | String offsets and slicing (1); Async and promises (17) |
| 3 | `packages/excalidraw/fonts/Cascadia/` | ready | 7 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/ComicShanns/` | ready | 84 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Emoji/` | ready | 7 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Helvetica/` | ready | 7 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Liberation/` | ready | 7 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Lilita/` | ready | 14 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Nunito/` | ready | 35 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Virgil/` | ready | 7 | 100 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Excalifont/` | ready | 140 | 99 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/Xiaolai/` | ready | 1319 | 70 | napi-rs | - |
| 3 | `packages/excalidraw/fonts/` | caution | 1710 | 5 | napi-rs | String offsets and slicing (1); Regexes built at runtime (1) |
| 4 | `packages/excalidraw/drawShapeTrail.ts` | ready | 66 | 100 | napi-rs | - |
| 4 | `packages/excalidraw/gesture.ts` | ready | 12 | 100 | napi-rs | Callback-shaped APIs (1) |
| 4 | `packages/excalidraw/renderOverrides.ts` | ready | 66 | 100 | napi-rs | Insertion-ordered maps and object keys (2); Exceptions (1) |
| 4 | `packages/excalidraw/components/ViewportStatusFrame/` | keep | 74 | 97 | keep | - |
| 4 | `packages/excalidraw/laserTrails.ts` | caution | 112 | 97 | napi-rs | Insertion-ordered maps and object keys (1); Clock and random numbers (1) |
| 4 | `packages/excalidraw/components/hoc/` | keep | 66 | 96 | keep | - |
| 4 | `packages/excalidraw/clients.ts` | ready | 227 | 91 | napi-rs | String offsets and slicing (2); Number semantics (1) |
| 4 | `packages/excalidraw/viewport.ts` | ready | 458 | 91 | napi-rs | - |
| 4 | `packages/excalidraw/eraser/` | caution | 255 | 90 | napi-rs | Insertion-ordered maps and object keys (2); Class inheritance (1) |
| 4 | `packages/excalidraw/components/OverwriteConfirm/` | keep | 186 | 88 | keep | Callback-shaped APIs (4); Async and promises (2) |
| 4 | `packages/excalidraw/appState.ts` | ready | 455 | 81 | napi-rs | Insertion-ordered maps and object keys (3); Dynamic typing (1) |
| 4 | `packages/excalidraw/lasso/` | ready | 528 | 81 | napi-rs | String offsets and slicing (1); Insertion-ordered maps and object keys (9) |
| 4 | `packages/excalidraw/animatedTrail.ts` | caution | 184 | 80 | napi-rs | String offsets and slicing (1); Callback-shaped APIs (7) |
| 4 | `packages/excalidraw/context/` | keep | 47 | 80 | keep | - |
| 4 | `packages/excalidraw/components/canvases/` | keep | 472 | 79 | keep | Insertion-ordered maps and object keys (7); Callback-shaped APIs (2) |
| 4 | `packages/excalidraw/components/Sidebar/` | keep | 434 | 77 | keep | Callback-shaped APIs (4) |
| 4 | `packages/excalidraw/components/main-menu/` | keep | 739 | 75 | keep | Callback-shaped APIs (2) |
| 4 | `packages/excalidraw/components/hyperlink/` | keep | 723 | 69 | keep | Async and promises (5); Callback-shaped APIs (4) |
| 4 | `packages/excalidraw/components/TTDDialog/Chat/` | keep | 678 | 68 | keep | Callback-shaped APIs (31); Clock and random numbers (2) |
| 4 | `packages/excalidraw/components/TTDDialog/hooks/` | keep | 525 | 67 | keep | String offsets and slicing (1); Async and promises (19) |
| 4 | `packages/excalidraw/components/TopPicksDnD/` | keep | 780 | 66 | keep | Callback-shaped APIs (10) |
| 4 | `packages/excalidraw/components/dropdownMenu/` | keep | 669 | 65 | keep | Callback-shaped APIs (8) |
| 4 | `packages/excalidraw/components/regions/` | keep | 724 | 64 | keep | Insertion-ordered maps and object keys (8); Callback-shaped APIs (5) |
| 4 | `packages/excalidraw/snapping.ts` | ready | 1230 | 62 | napi-rs | Insertion-ordered maps and object keys (4); Number semantics (1) |
| 4 | `packages/excalidraw/clipboard.ts` | ready | 604 | 57 | napi-rs | Async and promises (25); Dynamic typing (20) |
| 4 | `packages/excalidraw/components/CommandPalette/` | keep | 1046 | 55 | keep | Insertion-ordered maps and object keys (5); Callback-shaped APIs (5) |
| 4 | `packages/excalidraw/hooks/` | keep | 791 | 48 | keep | Callback-shaped APIs (17); Dynamic typing (7) |
| 4 | `packages/excalidraw/components/Minimap/` | keep | 1291 | 44 | keep | String offsets and slicing (1); Callback-shaped APIs (7) |
| 4 | `packages/excalidraw/wysiwyg/` | keep | 1411 | 39 | keep | String offsets and slicing (16); Regexes built at runtime (1) |
| 4 | `packages/excalidraw/types.ts` | keep | 1636 | 38 | keep | Callback-shaped APIs (60); Dynamic typing (1) |
| 4 | `packages/excalidraw/components/ColorPicker/` | keep | 1760 | 22 | keep | String offsets and slicing (7); Callback-shaped APIs (24) |
| 4 | `packages/excalidraw/components/Stats/` | keep | 2774 | 11 | keep | Insertion-ordered maps and object keys (8); Callback-shaped APIs (7) |
| 4 | `packages/excalidraw/scene/` | caution | 2035 | 9 | napi-rs | String offsets and slicing (3); Async and promises (20) |
| 4 | `packages/excalidraw/components/TTDDialog/utils/` | caution | 1163 | 6 | napi-rs | String offsets and slicing (15); Regex features the `regex` crate lacks (10) |
| 4 | `packages/excalidraw/components/FontPicker/` | keep | 2501 | 2 | keep | String offsets and slicing (2); Insertion-ordered maps and object keys (31) |
| 4 | `packages/excalidraw/actions/` | keep | 8971 | 0 | keep | String offsets and slicing (14); Insertion-ordered maps and object keys (37) |
| 4 | `packages/excalidraw/components/` | keep | 35192 | 0 | keep | String offsets and slicing (45); Regex features the `regex` crate lacks (1) |
| 4 | `packages/excalidraw/components/TTDDialog/` | keep | 2102 | 0 | keep | String offsets and slicing (3); Regex features the `regex` crate lacks (2) |
| 4 | `packages/excalidraw/data/` | keep | 3947 | 0 | keep | String offsets and slicing (19); Regexes built at runtime (2) |
| 4 | `packages/excalidraw/renderer/` | caution | 4078 | 0 | napi-rs | String offsets and slicing (1); Dynamic typing (7) |
| 5 | `packages/excalidraw/components/DiagramToCodePlugin/` | keep | 14 | 100 | keep | - |
| 5 | `packages/excalidraw/components/footer/` | keep | 21 | 98 | keep | - |
| 5 | `packages/excalidraw/components/live-collaboration/` | keep | 49 | 95 | keep | Callback-shaped APIs (1) |
| 5 | `packages/excalidraw/components/welcome-screen/` | keep | 248 | 91 | keep | Callback-shaped APIs (2); Dynamic typing (1) |
| 5 | `packages/excalidraw/fonts/google/` | ready | 478 | 55 | napi-rs | String offsets and slicing (6); Regex features the `regex` crate lacks (1) |
| 6 | `packages/excalidraw/index.tsx` | keep | 561 | 75 | keep | Insertion-ordered maps and object keys (6); Dynamic typing (4) |

### 10. docs (`dev-docs`, portable, 0 test files, uses @excalidraw/excalidraw)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `dev-docs/src/components/` | caution | 15 | 100 | wasm-bindgen | - |
| 0 | `dev-docs/src/theme/ReactLiveScope/` | caution | 35 | 99 | wasm-bindgen | - |
| 0 | `dev-docs/sidebars.js` | ready | 128 | 97 | wasm-bindgen | - |
| 0 | `dev-docs/src/theme/` | ready | 10 | 92 | wasm-bindgen | - |
| 0 | `dev-docs/src/components/Homepage/` | keep | 125 | 89 | keep | - |
| 0 | `dev-docs/src/pages/` | keep | 33 | 79 | keep | - |
| 0 | `dev-docs/src/initialData.js` | ready | 1229 | 69 | wasm-bindgen | - |

### 11. excalidraw-app (`excalidraw-app`, portable, 5 test files, uses @excalidraw/common, @excalidraw/element, @excalidraw/excalidraw, @excalidraw/history, @excalidraw/math)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `excalidraw-app/app_constants.ts` | ready | 51 | 100 | wasm-bindgen | - |
| 0 | `excalidraw-app/app_routes.ts` | ready | 11 | 100 | wasm-bindgen | - |
| 0 | `excalidraw-app/bug-issue-template.js` | ready | 8 | 100 | wasm-bindgen | - |
| 0 | `excalidraw-app/app-jotai.ts` | keep | 32 | 96 | keep | Callback-shaped APIs (1) |
| 0 | `excalidraw-app/debugCollaborators.ts` | keep | 61 | 92 | keep | Async and promises (2); Insertion-ordered maps and object keys (1) |
| 0 | `excalidraw-app/sentry.ts` | ready | 87 | 79 | wasm-bindgen | String offsets and slicing (2); Regex features the `regex` crate lacks (1) |
| 1 | `excalidraw-app/app-language/` | keep | 53 | 100 | keep | - |
| 1 | `excalidraw-app/useHandleAppTheme.ts` | keep | 40 | 100 | keep | - |
| 1 | `excalidraw-app/collab/` | keep | 1229 | 23 | keep | Async and promises (28); Insertion-ordered maps and object keys (11) |
| 1 | `excalidraw-app/data/` | keep | 1356 | 7 | keep | String offsets and slicing (2); Async and promises (83) |
| 2 | `excalidraw-app/CustomStats.tsx` | keep | 79 | 87 | keep | String offsets and slicing (2); Async and promises (2) |
| 2 | `excalidraw-app/ExcalidrawPlusIframeExport.tsx` | keep | 188 | 76 | keep | String offsets and slicing (2); Async and promises (8) |
| 2 | `excalidraw-app/share/` | keep | 311 | 71 | keep | String offsets and slicing (1); Async and promises (6) |
| 2 | `excalidraw-app/components/` | keep | 1296 | 32 | keep | Async and promises (17); Dynamic typing (14) |
| 3 | `excalidraw-app/App.tsx` | keep | 1255 | 51 | keep | Async and promises (21); Generators (4) |
| 4 | `excalidraw-app/index.tsx` | keep | 16 | 100 | keep | - |

### 12. @excalidraw/utils (`packages/utils`, portable, 2 test files, uses @excalidraw/common, @excalidraw/element, @excalidraw/excalidraw, @excalidraw/laser-pointer, @excalidraw/math, @excalidraw/sloppy)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `packages/utils/src/index.ts` | ready | 15 | 100 | wasm-bindgen | - |
| 0 | `packages/utils/src/shape.ts` | ready | 2 | 100 | wasm-bindgen | - |

## npm dependencies

| Package | Units | Rust | Fit | Note |
| --- | ---: | --- | --- | --- |
| `wawoff2` | 2 | ? | unknown |  |
| `@braintree/sanitize-url` | 1 | ? | unknown |  |
| `@sentry/browser` | 1 | ? | unknown |  |
| `@site/src` | 1 | ? | unknown |  |
| `@testing-library/jest-dom` | 1 | ? | unknown |  |
| `@testing-library/react` | 1 | ? | unknown |  |
| `@theme-original/MDXComponents` | 1 | ? | unknown |  |
| `callsites` | 1 | ? | unknown |  |
| `es6-promise-pool` | 1 | ? | unknown |  |
| `esbuild` | 1 | ? | unknown |  |
| `esbuild-sass-plugin` | 1 | ? | unknown |  |
| `fake-indexeddb` | 1 | ? | unknown |  |
| `fonteditor-core` | 1 | ? | unknown |  |
| `jest-diff` | 1 | ? | unknown |  |
| `jotai` | 1 | ? | unknown |  |
| `jotai-scope` | 1 | ? | unknown |  |
| `lodash.throttle` | 1 | ? | unknown |  |
| `perfect-freehand` | 1 | ? | unknown |  |
| `tinycolor2` | 1 | ? | unknown |  |
| `vitest` | 1 | ? | unknown |  |
| `vitest-canvas-mock` | 1 | ? | unknown |  |
| `which` | 1 | ? | unknown |  |
| `playwright` | 1 | chromiumoxide | partial | drives Chrome over CDP; the page API differs |
| `dotenv` | 1 | dotenvy | good |  |
| `nanoid` | 1 | uuid, nanoid | good |  |

## Blocked

- `packages/excalidraw/i18n.ts`: Uses dynamic code (eval, new Function or computed imports).
- `packages/excalidraw/subset/woff2/`: Uses dynamic code (eval, new Function or computed imports).
- `scripts/`: Uses dynamic code (eval, new Function or computed imports).

## Risk guide

- **String offsets and slicing** (High): JS indexes strings in UTF-16 code units, Rust in UTF-8 bytes. Offsets that cross the boundary must be converted, or non-ASCII text gets wrong ranges silently.
- **Regex features the `regex` crate lacks** (High): Lookaround, backreferences and the `y` flag are not in the `regex` crate. Use `fancy-regex` for those patterns, or rewrite them, and test them on non-ASCII text: `\w`, `\b` and case-insensitive matching differ between engines even where a pattern compiles. JS `/i` without `u` never matches a non-ASCII letter to an ASCII one, Rust `(?i)` does (`ſ` matches `s`, the Kelvin sign `K` matches `k`): write `(?i-u)` or compare with `eq_ignore_ascii_case`.
- **Regexes built at runtime** (High): Patterns come from data or config in JS syntax. Rust regex syntax differs, so user-visible behavior can change. Pin it with tests on real patterns.
- **Dynamic code (eval, new Function, computed import)** (High): eval, new Function and computed imports have no Rust equivalent. Keep this part in JS or replace it with an explicit registry.
- **Dynamic typing** (Medium): Values whose shape is checked at runtime need an explicit Rust enum or `serde_json::Value`.
- **Insertion-ordered maps and object keys** (Medium): JS Map, Set and object keys keep insertion order. `HashMap` does not: use `indexmap` wherever order reaches output. With serde_json's `preserve_order`, `Map::remove` swaps the last key into the hole: use `shift_remove` for JS `delete`. Sort with `js::sort` when a comparator can return NaN: the order then depends on V8's algorithm.
- **Exceptions** (Low): Thrown errors become `Result`. Errors crossing the bridge must map back to the same JS error shape.
- **Async and promises** (Medium): Promises become futures. Bridge with napi-rs `async fn` or `wasm-bindgen-futures`, or keep the async shell in JS and port the sync core.
- **Generators** (Medium): Lazy generators become iterators, or return a collected Vec across the bridge.
- **Class inheritance** (Medium): Class hierarchies become traits plus composition; `instanceof` checks become enums.
- **Reflection and prototypes** (Medium): Proxy, Reflect, Symbol and prototype tricks need a redesign, not a translation.
- **Callback-shaped APIs** (Medium): Function-typed parameters and methods cross the bridge on every call. Keep boundaries coarse: pass data in, get data out.
- **Number semantics** (Low): JS numbers are f64; bitwise ops truncate to i32; parseInt is lenient. Pick Rust integer types deliberately. Printing differs: `${n}` gives `1e+21`, `1e-7` and `0` for -0 where Rust's `{}` does not, so use `js::number_to_string`. `Math.round` rounds halves up (-2.5 gives -2), Rust's `round` away from zero: use `js::math_round`. `toFixed` rounds exact halves up ((2.5).toFixed(0) is "3"), Rust's `{:.0}` to even.
- **JSON round-trips** (Low): JSON.stringify key order and number formatting must match `serde_json` output if the result is user-visible.
- **Clock and random numbers** (Low): Results that depend on the time or on random numbers differ on every run, so a plain recording cannot pin them down. Record with `record --pin-clock` (TS/JS with the napi bridge, Python): `Date.now()`, `new Date()` and `Math.random` (`time.time`, `datetime.now` and `random`) then return fixed values during record, diff and gate, and the port reads the same ones from `src/port/pinned.rs` (`now_ms()`, `random()`, a documented mulberry32). Or pass the time and the seed in as parameters.

## Whole app

Shape: **server**.

| Entry point | Kind | Found from |
| --- | --- | --- |
| `scripts/build-version.js` | cli | `#!/usr/bin/env node` at scripts/build-version.js:1 |
| `scripts/stats/perf.mjs` | server | `createServer(` at scripts/stats/perf.mjs:559 |
| `scripts/stats/post.mjs` | cli | `#!/usr/bin/env node` at scripts/stats/post.mjs:1 |

### Every dependency

| Dependency | Declared | Used by | Rust | Fit | Note |
| --- | --- | --- | --- | --- | --- |
| `clsx` | yes | 22 | ? | unknown |  |
| `radix-ui` | yes | 7 | ? | unknown |  |
| `lodash.throttle` | yes | 6 | ? | unknown |  |
| `@excalidraw/mermaid-to-excalidraw` | yes | 2 | ? | unknown |  |
| `@excalidraw/random-username` | yes | 2 | ? | unknown |  |
| `@sentry/browser` | yes | 2 | ? | unknown |  |
| `@site/src` | no | 2 | ? | unknown |  |
| `jotai` | yes | 2 | ? | unknown |  |
| `jotai-scope` | yes | 2 | ? | unknown |  |
| `wawoff2` | no | 2 | ? | unknown |  |
| `@braintree/sanitize-url` | yes | 1 | ? | unknown |  |
| `@codemirror/commands` | yes | 1 | ? | unknown |  |
| `@codemirror/language` | yes | 1 | ? | unknown |  |
| `@codemirror/state` | yes | 1 | ? | unknown |  |
| `@codemirror/view` | yes | 1 | ? | unknown |  |
| `@docusaurus/Link` | no | 1 | ? | unknown |  |
| `@docusaurus/useDocusaurusContext` | no | 1 | ? | unknown |  |
| `@lezer/highlight` | yes | 1 | ? | unknown |  |
| `@site/static` | no | 1 | ? | unknown |  |
| `@testing-library/jest-dom` | no | 1 | ? | unknown |  |
| `@testing-library/react` | no | 1 | ? | unknown |  |
| `@theme-original/MDXComponents` | no | 1 | ? | unknown |  |
| `@theme/Layout` | no | 1 | ? | unknown |  |
| `browser-fs-access` | yes | 1 | ? | unknown |  |
| `callsites` | yes | 1 | ? | unknown |  |
| `canvas-roundrect-polyfill` | yes | 1 | ? | unknown |  |
| `es6-promise-pool` | yes | 1 | ? | unknown |  |
| `esbuild` | no | 1 | ? | unknown |  |
| `esbuild-sass-plugin` | no | 1 | ? | unknown |  |
| `fake-indexeddb` | no | 1 | ? | unknown |  |
| `firebase` | yes | 1 | ? | unknown |  |
| `fonteditor-core` | no | 1 | ? | unknown |  |
| `fuzzy` | yes | 1 | ? | unknown |  |
| `i18next-browser-languagedetector` | yes | 1 | ? | unknown |  |
| `idb-keyval` | yes | 1 | ? | unknown |  |
| `image-blob-reduce` | yes | 1 | ? | unknown |  |
| `jest-diff` | no | 1 | ? | unknown |  |
| `lodash.debounce` | yes | 1 | ? | unknown |  |
| `pako` | yes | 1 | ? | unknown |  |
| `perfect-freehand` | yes | 1 | ? | unknown |  |
| `pica` | yes | 1 | ? | unknown |  |
| `png-chunk-text` | yes | 1 | ? | unknown |  |
| `png-chunks-encode` | yes | 1 | ? | unknown |  |
| `png-chunks-extract` | yes | 1 | ? | unknown |  |
| `react-dom` | yes | 1 | ? | unknown |  |
| `tinycolor2` | yes | 1 | ? | unknown |  |
| `tunnel-rat` | yes | 1 | ? | unknown |  |
| `uqr` | yes | 1 | ? | unknown |  |
| `vitest` | no | 1 | ? | unknown |  |
| `vitest-canvas-mock` | no | 1 | ? | unknown |  |
| `which` | no | 1 | ? | unknown |  |
| `@docusaurus/core` | yes | 0 | ? | unknown |  |
| `@docusaurus/preset-classic` | yes | 0 | ? | unknown |  |
| `@docusaurus/theme-common` | yes | 0 | ? | unknown |  |
| `@docusaurus/theme-live-codeblock` | yes | 0 | ? | unknown |  |
| `@mdx-js/react` | yes | 0 | ? | unknown |  |
| `cross-env` | yes | 0 | ? | unknown |  |
| `docusaurus-plugin-sass` | yes | 0 | ? | unknown |  |
| `prism-react-renderer` | yes | 0 | ? | unknown |  |
| `pwacompat` | yes | 0 | ? | unknown |  |
| `react` | yes | 0 | ? | unknown |  |
| `sass` | yes | 0 | ? | unknown |  |
| `sass-loader` | yes | 0 | ? | unknown |  |
| `vite-plugin-html` | yes | 0 | ? | unknown |  |
| `playwright` | no | 1 | chromiumoxide | partial | drives Chrome over CDP; the page API differs |
| `socket.io-client` | yes | 1 | socketioxide | partial |  |
| `nanoid` | yes | 4 | uuid, nanoid | good |  |
| `dotenv` | no | 1 | dotenvy | good |  |

### Pieces, in port order

- wave 0: `dev-docs/sidebars.js` (128 lines)
- wave 0: `dev-docs/src/components/` (15 lines)
- wave 0: `dev-docs/src/initialData.js` (1229 lines)
- wave 0: `dev-docs/src/theme/` (10 lines)
- wave 0: `dev-docs/src/theme/ReactLiveScope/` (35 lines)
- wave 0: `excalidraw-app/app_constants.ts` (51 lines)
- wave 0: `excalidraw-app/app_routes.ts` (11 lines)
- wave 0: `excalidraw-app/bug-issue-template.js` (8 lines)
- wave 0: `excalidraw-app/sentry.ts` (87 lines)
- wave 0: `packages/common/debug.ts` (192 lines)
- wave 0: `packages/common/src/binary-heap.ts` (90 lines)
- wave 0: `packages/common/src/bounds.ts` (23 lines)
- wave 0: `packages/common/src/colors.ts` (391 lines)
- wave 0: `packages/common/src/editorInterface.ts` (195 lines)
- wave 0: `packages/common/src/promise-pool.ts` (43 lines)
- wave 0: `packages/common/src/utility-types.ts` (60 lines)
- wave 0: `packages/common/src/versionedSnapshotStore.ts` (58 lines)
- wave 0: `packages/element/src/Scene.ts`, `packages/element/src/arrowStacking.ts`, `packages/element/src/binding.ts`, `packages/element/src/boundText.ts`, `packages/element/src/bounds.ts`, `packages/element/src/collision.ts`, `packages/element/src/comparisons.ts`, `packages/element/src/containerCache.ts`, `packages/element/src/distance.ts`, `packages/element/src/elbowArrow.ts`, `packages/element/src/fractionalIndex.ts`, `packages/element/src/frame.ts`, `packages/element/src/frameChildren.ts`, `packages/element/src/geometricShapes.ts`, `packages/element/src/groups.ts`, `packages/element/src/heading.ts`, `packages/element/src/linearElementEditor.ts`, `packages/element/src/mutateElement.ts`, `packages/element/src/renderCache.ts`, `packages/element/src/renderEnvironment.ts`, `packages/element/src/sceneElements.ts`, `packages/element/src/selection.ts`, `packages/element/src/shape.ts`, `packages/element/src/sizeHelpers.ts`, `packages/element/src/stickyNote.ts`, `packages/element/src/textElement.ts`, `packages/element/src/textMeasurements.ts`, `packages/element/src/textWrapping.ts`, `packages/element/src/transformHandles.ts`, `packages/element/src/typeChecks.ts`, `packages/element/src/types.ts`, `packages/element/src/utils.ts`, `packages/element/src/viewport.ts`, tangled: one piece (20904 lines)
- wave 0: `packages/excalidraw/analytics.ts` (43 lines)
- wave 0: `packages/excalidraw/charts/` (1552 lines)
- wave 0: `packages/excalidraw/data/ai/` (261 lines)
- wave 0: `packages/excalidraw/deburr.ts` (88 lines)
- wave 0: `packages/excalidraw/editor-jotai.ts` (15 lines)
- wave 0: `packages/excalidraw/env.cjs` (16 lines)
- wave 0: `packages/excalidraw/errors.ts` (81 lines)
- wave 0: `packages/excalidraw/mermaid.ts` (46 lines)
- wave 0: `packages/excalidraw/polyfill.ts` (113 lines)
- wave 0: `packages/excalidraw/subset/harfbuzz/` (280 lines)
- wave 0: `packages/excalidraw/subset/woff2/` (4158 lines)
- wave 0: `packages/excalidraw/textAutoResizeHandle.ts` (77 lines)
- wave 0: `packages/fractional-indexing/src/index.ts` (303 lines)
- wave 0: `packages/history/src/captureUpdate.ts` (35 lines)
- wave 0: `packages/history/src/deltaBase.ts` (389 lines)
- wave 0: `packages/history/src/types.ts` (51 lines)
- wave 0: `packages/laser-pointer/src/math.ts` (82 lines)
- wave 0: `packages/math/src/constants.ts` (54 lines)
- wave 0: `packages/math/src/pointsOnCurve.ts` (145 lines)
- wave 0: `packages/math/src/random.ts` (19 lines)
- wave 0: `packages/math/src/types.ts` (138 lines)
- wave 0: `packages/math/src/utils.ts` (26 lines)
- wave 0: `packages/sloppy/src/geometry.ts` (15 lines)
- wave 0: `packages/sloppy/src/hachure.ts` (175 lines)
- wave 0: `packages/sloppy/src/pathData/` (522 lines)
- wave 0: `packages/utils/src/index.ts` (15 lines)
- wave 0: `packages/utils/src/shape.ts` (2 lines)
- wave 0: `public/` (18 lines)
- wave 0: `scripts/stats/` (1306 lines)
- wave 0: `scripts/woff2/` (316 lines)
- wave 1: `packages/common/src/constants.ts`, `packages/common/src/types.ts`, tangled: one piece (681 lines)
- wave 1: `packages/common/src/keys.ts` (142 lines)
- wave 1: `packages/element/src/align.ts` (77 lines)
- wave 1: `packages/element/src/arrowheads.ts` (29 lines)
- wave 1: `packages/element/src/arrows/` (618 lines)
- wave 1: `packages/element/src/bucketFill.ts` (1815 lines)
- wave 1: `packages/element/src/distribute.ts` (98 lines)
- wave 1: `packages/element/src/dragElements.ts` (387 lines)
- wave 1: `packages/element/src/elementLink.ts` (86 lines)
- wave 1: `packages/element/src/image.ts` (139 lines)
- wave 1: `packages/element/src/newElement.ts` (662 lines)
- wave 1: `packages/element/src/positionElementsOnGrid.ts` (95 lines)
- wave 1: `packages/element/src/resizeElements.ts` (1483 lines)
- wave 1: `packages/element/src/resizeTest.ts` (266 lines)
- wave 1: `packages/element/src/showSelectedShapeActions.ts` (26 lines)
- wave 1: `packages/element/src/sortElements.ts` (102 lines)
- wave 1: `packages/element/src/visualdebug.ts` (234 lines)
- wave 1: `packages/element/src/zindex.ts` (548 lines)
- wave 1: `packages/excalidraw/i18n.ts` (153 lines)
- wave 1: `packages/excalidraw/workers.ts` (131 lines)
- wave 1: `packages/history/src/delta.ts`, `packages/history/src/store.ts`, `packages/history/src/storeSnapshot.ts`, tangled: one piece (2456 lines)
- wave 1: `packages/laser-pointer/src/simplify.ts` (35 lines)
- wave 1: `packages/math/src/angle.ts` (64 lines)
- wave 1: `packages/math/src/curveToBezier.ts` (48 lines)
- wave 1: `packages/math/src/range.ts` (72 lines)
- wave 1: `packages/math/src/triangle.ts` (24 lines)
- wave 1: `packages/math/src/vector.ts` (144 lines)
- wave 1: `packages/sloppy/src/core.ts` (87 lines)
- wave 1: `packages/sloppy/src/pointsOnPath.ts` (70 lines)
- wave 1: `scripts/` (1624 lines)
- wave 1: `setupTests.ts` (165 lines)
- wave 2: `packages/common/src/emitter.ts` (40 lines)
- wave 2: `packages/common/src/font-metadata.ts` (233 lines)
- wave 2: `packages/common/src/points.ts` (70 lines)
- wave 2: `packages/common/src/utils.ts` (1095 lines)
- wave 2: `packages/element/src/arrowEndpointText.ts` (261 lines)
- wave 2: `packages/element/src/convertToShape.ts` (759 lines)
- wave 2: `packages/element/src/cropElement.ts` (319 lines)
- wave 2: `packages/element/src/duplicate.ts` (603 lines)
- wave 2: `packages/element/src/embeddable.ts` (505 lines)
- wave 2: `packages/element/src/flowchart.ts` (627 lines)
- wave 2: `packages/element/src/listMarker.ts` (326 lines)
- wave 2: `packages/element/src/transform.ts` (1147 lines)
- wave 2: `packages/excalidraw/shortcut.ts` (17 lines)
- wave 2: `packages/excalidraw/subset/` (219 lines)
- wave 2: `packages/history/src/history.ts` (224 lines)
- wave 2: `packages/laser-pointer/src/state.ts` (292 lines)
- wave 2: `packages/math/src/point.ts` (247 lines)
- wave 2: `packages/sloppy/src/fillers/` (352 lines)
- wave 3: `packages/common/src/appEventBus.ts` (112 lines)
- wave 3: `packages/common/src/queue.ts` (39 lines)
- wave 3: `packages/common/src/random.ts` (27 lines)
- wave 3: `packages/common/src/url.ts` (30 lines)
- wave 3: `packages/element/src/renderElement.ts` (1303 lines)
- wave 3: `packages/excalidraw/fonts/`, `packages/excalidraw/fonts/Cascadia/`, `packages/excalidraw/fonts/ComicShanns/`, `packages/excalidraw/fonts/Emoji/`, `packages/excalidraw/fonts/Excalifont/`, `packages/excalidraw/fonts/Helvetica/`, `packages/excalidraw/fonts/Liberation/`, `packages/excalidraw/fonts/Lilita/`, `packages/excalidraw/fonts/Nunito/`, `packages/excalidraw/fonts/Virgil/`, `packages/excalidraw/fonts/Xiaolai/`, tangled: one piece (3337 lines)
- wave 3: `packages/history/src/index.ts` (7 lines)
- wave 3: `packages/laser-pointer/src/index.ts` (2 lines)
- wave 3: `packages/math/src/curve.ts` (487 lines)
- wave 3: `packages/math/src/ellipse.ts` (215 lines)
- wave 3: `packages/math/src/line.ts` (35 lines)
- wave 3: `packages/math/src/pca.ts` (184 lines)
- wave 3: `packages/math/src/polygon.ts` (185 lines)
- wave 3: `packages/sloppy/src/renderer.ts` (701 lines)
- wave 4: `packages/common/src/index.ts` (18 lines)
- wave 4: `packages/element/src/index.ts` (60 lines)
- wave 4: `packages/excalidraw/animatedTrail.ts` (184 lines)
- wave 4: `packages/excalidraw/appState.ts` (455 lines)
- wave 4: `packages/excalidraw/clients.ts`, `packages/excalidraw/renderer/`, `packages/excalidraw/scene/`, `packages/excalidraw/viewport.ts`, tangled: one piece (6798 lines)
- wave 4: `packages/excalidraw/clipboard.ts` (604 lines)
- wave 4: `packages/excalidraw/components/TTDDialog/utils/` (1163 lines)
- wave 4: `packages/excalidraw/drawShapeTrail.ts` (66 lines)
- wave 4: `packages/excalidraw/eraser/` (255 lines)
- wave 4: `packages/excalidraw/gesture.ts` (12 lines)
- wave 4: `packages/excalidraw/laserTrails.ts` (112 lines)
- wave 4: `packages/excalidraw/lasso/` (528 lines)
- wave 4: `packages/excalidraw/renderOverrides.ts` (66 lines)
- wave 4: `packages/excalidraw/snapping.ts` (1230 lines)
- wave 4: `packages/math/src/segment.ts` (177 lines)
- wave 4: `packages/sloppy/src/generator.ts` (359 lines)
- wave 5: `packages/excalidraw/fonts/google/` (478 lines)
- wave 5: `packages/math/src/rectangle.ts` (33 lines)
- wave 5: `packages/sloppy/src/canvas.ts` (190 lines)
- wave 5: `packages/sloppy/src/svg.ts` (161 lines)
- wave 6: `packages/math/src/index.ts` (17 lines)
- wave 6: `packages/sloppy/src/rough.ts` (20 lines)
- wave 7: `packages/sloppy/src/index.ts` (17 lines)

### Decisions for the user

**D1** (shape): The app is a server, entered through scripts/build-version.js, scripts/stats/perf.mjs, scripts/stats/post.mjs. Port every entry point, in that shape?

> Yes: an axum front door (`app front-door`) takes the server over first

**D2** (keep dev-docs/src/components/Homepage/): dev-docs/src/components/Homepage/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D3** (keep dev-docs/src/pages/): dev-docs/src/pages/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D4** (keep excalidraw-app/App.tsx): excalidraw-app/App.tsx stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D5** (keep excalidraw-app/CustomStats.tsx): excalidraw-app/CustomStats.tsx stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D6** (keep excalidraw-app/ExcalidrawPlusIframeExport.tsx): excalidraw-app/ExcalidrawPlusIframeExport.tsx stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D7** (keep excalidraw-app/app-jotai.ts): excalidraw-app/app-jotai.ts stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D8** (keep excalidraw-app/app-language/): excalidraw-app/app-language/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D9** (keep excalidraw-app/collab/): excalidraw-app/collab/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D10** (keep excalidraw-app/components/): excalidraw-app/components/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D11** (keep excalidraw-app/data/): excalidraw-app/data/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D12** (keep excalidraw-app/debugCollaborators.ts): excalidraw-app/debugCollaborators.ts stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D13** (keep excalidraw-app/index.tsx): excalidraw-app/index.tsx stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D14** (keep excalidraw-app/share/): excalidraw-app/share/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D15** (keep excalidraw-app/useHandleAppTheme.ts): excalidraw-app/useHandleAppTheme.ts stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D16** (keep packages/excalidraw/actions/): packages/excalidraw/actions/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D17** (keep packages/excalidraw/components/): packages/excalidraw/components/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D18** (keep packages/excalidraw/components/ColorPicker/): packages/excalidraw/components/ColorPicker/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D19** (keep packages/excalidraw/components/CommandPalette/): packages/excalidraw/components/CommandPalette/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D20** (keep packages/excalidraw/components/DiagramToCodePlugin/): packages/excalidraw/components/DiagramToCodePlugin/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D21** (keep packages/excalidraw/components/FontPicker/): packages/excalidraw/components/FontPicker/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D22** (keep packages/excalidraw/components/Minimap/): packages/excalidraw/components/Minimap/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D23** (keep packages/excalidraw/components/OverwriteConfirm/): packages/excalidraw/components/OverwriteConfirm/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D24** (keep packages/excalidraw/components/Sidebar/): packages/excalidraw/components/Sidebar/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D25** (keep packages/excalidraw/components/Stats/): packages/excalidraw/components/Stats/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D26** (keep packages/excalidraw/components/TTDDialog/): packages/excalidraw/components/TTDDialog/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D27** (keep packages/excalidraw/components/TTDDialog/Chat/): packages/excalidraw/components/TTDDialog/Chat/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D28** (keep packages/excalidraw/components/TTDDialog/hooks/): packages/excalidraw/components/TTDDialog/hooks/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D29** (keep packages/excalidraw/components/TopPicksDnD/): packages/excalidraw/components/TopPicksDnD/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D30** (keep packages/excalidraw/components/ViewportStatusFrame/): packages/excalidraw/components/ViewportStatusFrame/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D31** (keep packages/excalidraw/components/canvases/): packages/excalidraw/components/canvases/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D32** (keep packages/excalidraw/components/dropdownMenu/): packages/excalidraw/components/dropdownMenu/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D33** (keep packages/excalidraw/components/footer/): packages/excalidraw/components/footer/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D34** (keep packages/excalidraw/components/hoc/): packages/excalidraw/components/hoc/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D35** (keep packages/excalidraw/components/hyperlink/): packages/excalidraw/components/hyperlink/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D36** (keep packages/excalidraw/components/live-collaboration/): packages/excalidraw/components/live-collaboration/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D37** (keep packages/excalidraw/components/main-menu/): packages/excalidraw/components/main-menu/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D38** (keep packages/excalidraw/components/regions/): packages/excalidraw/components/regions/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D39** (keep packages/excalidraw/components/welcome-screen/): packages/excalidraw/components/welcome-screen/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D40** (keep packages/excalidraw/context/): packages/excalidraw/context/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D41** (keep packages/excalidraw/data/): packages/excalidraw/data/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D42** (keep packages/excalidraw/hooks/): packages/excalidraw/hooks/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D43** (keep packages/excalidraw/index.tsx): packages/excalidraw/index.tsx stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D44** (keep packages/excalidraw/reactUtils.ts): packages/excalidraw/reactUtils.ts stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D45** (keep packages/excalidraw/types.ts): packages/excalidraw/types.ts stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D46** (keep packages/excalidraw/wysiwyg/): packages/excalidraw/wysiwyg/ stays in the source language (UI code: keep in the original language). What replaces it in the Rust app, or does it stay outside?

> Keep it outside the Rust app, behind the front door, and decide its replacement once the rest is Rust

**D47** (blocked packages/excalidraw/i18n.ts): packages/excalidraw/i18n.ts is blocked: Uses dynamic code (eval, new Function or computed imports). Rework that part in Rust, or keep the unit outside?

> Research the blocker first; then port it with the piece that uses it

**D48** (blocked packages/excalidraw/subset/woff2/): packages/excalidraw/subset/woff2/ is blocked: Uses dynamic code (eval, new Function or computed imports). Rework that part in Rust, or keep the unit outside?

> Research the blocker first; then port it with the piece that uses it

**D49** (blocked scripts/): scripts/ is blocked: Uses dynamic code (eval, new Function or computed imports). Rework that part in Rust, or keep the unit outside?

> Research the blocker first; then port it with the piece that uses it

**D50** (dependency clsx): Which crate replaces clsx (used by 22 units)?

> Research it against primary sources into rust/research/clsx.md before porting what uses it

**D51** (dependency radix-ui): Which crate replaces radix-ui (used by 7 units)?

> Research it against primary sources into rust/research/radix-ui.md before porting what uses it

**D52** (dependency lodash.throttle): Which crate replaces lodash.throttle (used by 6 units)?

> Research it against primary sources into rust/research/lodash.throttle.md before porting what uses it

**D53** (dependency @excalidraw/mermaid-to-excalidraw): Which crate replaces @excalidraw/mermaid-to-excalidraw (used by 2 units)?

> Research it against primary sources into rust/research/@excalidraw-mermaid-to-excalidraw.md before porting what uses it

**D54** (dependency @excalidraw/random-username): Which crate replaces @excalidraw/random-username (used by 2 units)?

> Research it against primary sources into rust/research/@excalidraw-random-username.md before porting what uses it

**D55** (dependency @sentry/browser): Which crate replaces @sentry/browser (used by 2 units)?

> Research it against primary sources into rust/research/@sentry-browser.md before porting what uses it

**D56** (dependency @site/src): Which crate replaces @site/src (used by 2 units)?

> Research it against primary sources into rust/research/@site-src.md before porting what uses it

**D57** (dependency jotai): Which crate replaces jotai (used by 2 units)?

> Research it against primary sources into rust/research/jotai.md before porting what uses it

**D58** (dependency jotai-scope): Which crate replaces jotai-scope (used by 2 units)?

> Research it against primary sources into rust/research/jotai-scope.md before porting what uses it

**D59** (dependency wawoff2): Which crate replaces wawoff2 (used by 2 units)?

> Research it against primary sources into rust/research/wawoff2.md before porting what uses it

**D60** (dependency @braintree/sanitize-url): Which crate replaces @braintree/sanitize-url (used by 1 unit)?

> Research it against primary sources into rust/research/@braintree-sanitize-url.md before porting what uses it

**D61** (dependency @codemirror/commands): Which crate replaces @codemirror/commands (used by 1 unit)?

> Research it against primary sources into rust/research/@codemirror-commands.md before porting what uses it

**D62** (dependency @codemirror/language): Which crate replaces @codemirror/language (used by 1 unit)?

> Research it against primary sources into rust/research/@codemirror-language.md before porting what uses it

**D63** (dependency @codemirror/state): Which crate replaces @codemirror/state (used by 1 unit)?

> Research it against primary sources into rust/research/@codemirror-state.md before porting what uses it

**D64** (dependency @codemirror/view): Which crate replaces @codemirror/view (used by 1 unit)?

> Research it against primary sources into rust/research/@codemirror-view.md before porting what uses it

**D65** (dependency @docusaurus/Link): Which crate replaces @docusaurus/Link (used by 1 unit)?

> Research it against primary sources into rust/research/@docusaurus-Link.md before porting what uses it

**D66** (dependency @docusaurus/useDocusaurusContext): Which crate replaces @docusaurus/useDocusaurusContext (used by 1 unit)?

> Research it against primary sources into rust/research/@docusaurus-useDocusaurusContext.md before porting what uses it

**D67** (dependency @lezer/highlight): Which crate replaces @lezer/highlight (used by 1 unit)?

> Research it against primary sources into rust/research/@lezer-highlight.md before porting what uses it

**D68** (dependency @site/static): Which crate replaces @site/static (used by 1 unit)?

> Research it against primary sources into rust/research/@site-static.md before porting what uses it

**D69** (dependency @testing-library/jest-dom): Which crate replaces @testing-library/jest-dom (used by 1 unit)?

> Research it against primary sources into rust/research/@testing-library-jest-dom.md before porting what uses it

**D70** (dependency @testing-library/react): Which crate replaces @testing-library/react (used by 1 unit)?

> Research it against primary sources into rust/research/@testing-library-react.md before porting what uses it

**D71** (dependency @theme-original/MDXComponents): Which crate replaces @theme-original/MDXComponents (used by 1 unit)?

> Research it against primary sources into rust/research/@theme-original-MDXComponents.md before porting what uses it

**D72** (dependency @theme/Layout): Which crate replaces @theme/Layout (used by 1 unit)?

> Research it against primary sources into rust/research/@theme-Layout.md before porting what uses it

**D73** (dependency browser-fs-access): Which crate replaces browser-fs-access (used by 1 unit)?

> Research it against primary sources into rust/research/browser-fs-access.md before porting what uses it

**D74** (dependency callsites): Which crate replaces callsites (used by 1 unit)?

> Research it against primary sources into rust/research/callsites.md before porting what uses it

**D75** (dependency canvas-roundrect-polyfill): Which crate replaces canvas-roundrect-polyfill (used by 1 unit)?

> Research it against primary sources into rust/research/canvas-roundrect-polyfill.md before porting what uses it

**D76** (dependency es6-promise-pool): Which crate replaces es6-promise-pool (used by 1 unit)?

> Research it against primary sources into rust/research/es6-promise-pool.md before porting what uses it

**D77** (dependency esbuild): Which crate replaces esbuild (used by 1 unit)?

> Research it against primary sources into rust/research/esbuild.md before porting what uses it

**D78** (dependency esbuild-sass-plugin): Which crate replaces esbuild-sass-plugin (used by 1 unit)?

> Research it against primary sources into rust/research/esbuild-sass-plugin.md before porting what uses it

**D79** (dependency fake-indexeddb): Which crate replaces fake-indexeddb (used by 1 unit)?

> Research it against primary sources into rust/research/fake-indexeddb.md before porting what uses it

**D80** (dependency firebase): Which crate replaces firebase (used by 1 unit)?

> Research it against primary sources into rust/research/firebase.md before porting what uses it

**D81** (dependency fonteditor-core): Which crate replaces fonteditor-core (used by 1 unit)?

> Research it against primary sources into rust/research/fonteditor-core.md before porting what uses it

**D82** (dependency fuzzy): Which crate replaces fuzzy (used by 1 unit)?

> Research it against primary sources into rust/research/fuzzy.md before porting what uses it

**D83** (dependency i18next-browser-languagedetector): Which crate replaces i18next-browser-languagedetector (used by 1 unit)?

> Research it against primary sources into rust/research/i18next-browser-languagedetector.md before porting what uses it

**D84** (dependency idb-keyval): Which crate replaces idb-keyval (used by 1 unit)?

> Research it against primary sources into rust/research/idb-keyval.md before porting what uses it

**D85** (dependency image-blob-reduce): Which crate replaces image-blob-reduce (used by 1 unit)?

> Research it against primary sources into rust/research/image-blob-reduce.md before porting what uses it

**D86** (dependency jest-diff): Which crate replaces jest-diff (used by 1 unit)?

> Research it against primary sources into rust/research/jest-diff.md before porting what uses it

**D87** (dependency lodash.debounce): Which crate replaces lodash.debounce (used by 1 unit)?

> Research it against primary sources into rust/research/lodash.debounce.md before porting what uses it

**D88** (dependency pako): Which crate replaces pako (used by 1 unit)?

> Research it against primary sources into rust/research/pako.md before porting what uses it

**D89** (dependency perfect-freehand): Which crate replaces perfect-freehand (used by 1 unit)?

> Research it against primary sources into rust/research/perfect-freehand.md before porting what uses it

**D90** (dependency pica): Which crate replaces pica (used by 1 unit)?

> Research it against primary sources into rust/research/pica.md before porting what uses it

**D91** (dependency png-chunk-text): Which crate replaces png-chunk-text (used by 1 unit)?

> Research it against primary sources into rust/research/png-chunk-text.md before porting what uses it

**D92** (dependency png-chunks-encode): Which crate replaces png-chunks-encode (used by 1 unit)?

> Research it against primary sources into rust/research/png-chunks-encode.md before porting what uses it

**D93** (dependency png-chunks-extract): Which crate replaces png-chunks-extract (used by 1 unit)?

> Research it against primary sources into rust/research/png-chunks-extract.md before porting what uses it

**D94** (dependency react-dom): Which crate replaces react-dom (used by 1 unit)?

> Research it against primary sources into rust/research/react-dom.md before porting what uses it

**D95** (dependency tinycolor2): Which crate replaces tinycolor2 (used by 1 unit)?

> Research it against primary sources into rust/research/tinycolor2.md before porting what uses it

**D96** (dependency tunnel-rat): Which crate replaces tunnel-rat (used by 1 unit)?

> Research it against primary sources into rust/research/tunnel-rat.md before porting what uses it

**D97** (dependency uqr): Which crate replaces uqr (used by 1 unit)?

> Research it against primary sources into rust/research/uqr.md before porting what uses it

**D98** (dependency vitest): Which crate replaces vitest (used by 1 unit)?

> Research it against primary sources into rust/research/vitest.md before porting what uses it

**D99** (dependency vitest-canvas-mock): Which crate replaces vitest-canvas-mock (used by 1 unit)?

> Research it against primary sources into rust/research/vitest-canvas-mock.md before porting what uses it

**D100** (dependency which): Which crate replaces which (used by 1 unit)?

> Research it against primary sources into rust/research/which.md before porting what uses it

**D101** (dependency @docusaurus/core): Which crate replaces @docusaurus/core (declared, no unit imports it)?

> Research it against primary sources into rust/research/@docusaurus-core.md before porting what uses it

**D102** (dependency @docusaurus/preset-classic): Which crate replaces @docusaurus/preset-classic (declared, no unit imports it)?

> Research it against primary sources into rust/research/@docusaurus-preset-classic.md before porting what uses it

**D103** (dependency @docusaurus/theme-common): Which crate replaces @docusaurus/theme-common (declared, no unit imports it)?

> Research it against primary sources into rust/research/@docusaurus-theme-common.md before porting what uses it

**D104** (dependency @docusaurus/theme-live-codeblock): Which crate replaces @docusaurus/theme-live-codeblock (declared, no unit imports it)?

> Research it against primary sources into rust/research/@docusaurus-theme-live-codeblock.md before porting what uses it

**D105** (dependency @mdx-js/react): Which crate replaces @mdx-js/react (declared, no unit imports it)?

> Research it against primary sources into rust/research/@mdx-js-react.md before porting what uses it

**D106** (dependency cross-env): Which crate replaces cross-env (declared, no unit imports it)?

> Research it against primary sources into rust/research/cross-env.md before porting what uses it

**D107** (dependency docusaurus-plugin-sass): Which crate replaces docusaurus-plugin-sass (declared, no unit imports it)?

> Research it against primary sources into rust/research/docusaurus-plugin-sass.md before porting what uses it

**D108** (dependency prism-react-renderer): Which crate replaces prism-react-renderer (declared, no unit imports it)?

> Research it against primary sources into rust/research/prism-react-renderer.md before porting what uses it

**D109** (dependency pwacompat): Which crate replaces pwacompat (declared, no unit imports it)?

> Research it against primary sources into rust/research/pwacompat.md before porting what uses it

**D110** (dependency react): Which crate replaces react (declared, no unit imports it)?

> Research it against primary sources into rust/research/react.md before porting what uses it

**D111** (dependency sass): Which crate replaces sass (declared, no unit imports it)?

> Research it against primary sources into rust/research/sass.md before porting what uses it

**D112** (dependency sass-loader): Which crate replaces sass-loader (declared, no unit imports it)?

> Research it against primary sources into rust/research/sass-loader.md before porting what uses it

**D113** (dependency vite-plugin-html): Which crate replaces vite-plugin-html (declared, no unit imports it)?

> Research it against primary sources into rust/research/vite-plugin-html.md before porting what uses it

**D114** (dependency playwright): playwright maps to chromiumoxide only in part (used by 1 unit; drives Chrome over CDP; the page API differs). Use it?

> Use chromiumoxide, and record cases for the behavior it does not cover

**D115** (dependency socket.io-client): socket.io-client maps to socketioxide only in part (used by 1 unit). Use it?

> Use socketioxide, and record cases for the behavior it does not cover

**D116** (tangled units): packages/element/src/Scene.ts, packages/element/src/arrowStacking.ts, packages/element/src/binding.ts, packages/element/src/boundText.ts, packages/element/src/bounds.ts, packages/element/src/collision.ts, packages/element/src/comparisons.ts, packages/element/src/containerCache.ts, packages/element/src/distance.ts, packages/element/src/elbowArrow.ts, packages/element/src/fractionalIndex.ts, packages/element/src/frame.ts, packages/element/src/frameChildren.ts, packages/element/src/geometricShapes.ts, packages/element/src/groups.ts, packages/element/src/heading.ts, packages/element/src/linearElementEditor.ts, packages/element/src/mutateElement.ts, packages/element/src/renderCache.ts, packages/element/src/renderEnvironment.ts, packages/element/src/sceneElements.ts, packages/element/src/selection.ts, packages/element/src/shape.ts, packages/element/src/sizeHelpers.ts, packages/element/src/stickyNote.ts, packages/element/src/textElement.ts, packages/element/src/textMeasurements.ts, packages/element/src/textWrapping.ts, packages/element/src/transformHandles.ts, packages/element/src/typeChecks.ts, packages/element/src/types.ts, packages/element/src/utils.ts, packages/element/src/viewport.ts import each other (20904 lines). Port them as one piece?

> Yes: one piece in wave 0, no glue between its parts

**D117** (tangled units): packages/common/src/constants.ts, packages/common/src/types.ts import each other (681 lines). Port them as one piece?

> Yes: one piece in wave 1, no glue between its parts

**D118** (tangled units): packages/history/src/delta.ts, packages/history/src/store.ts, packages/history/src/storeSnapshot.ts import each other (2456 lines). Port them as one piece?

> Yes: one piece in wave 1, no glue between its parts

**D119** (tangled units): packages/excalidraw/fonts/, packages/excalidraw/fonts/Cascadia/, packages/excalidraw/fonts/ComicShanns/, packages/excalidraw/fonts/Emoji/, packages/excalidraw/fonts/Excalifont/, packages/excalidraw/fonts/Helvetica/, packages/excalidraw/fonts/Liberation/, packages/excalidraw/fonts/Lilita/, packages/excalidraw/fonts/Nunito/, packages/excalidraw/fonts/Virgil/, packages/excalidraw/fonts/Xiaolai/ import each other (3337 lines). Port them as one piece?

> Yes: one piece in wave 3, no glue between its parts

**D120** (tangled units): packages/excalidraw/clients.ts, packages/excalidraw/renderer/, packages/excalidraw/scene/, packages/excalidraw/viewport.ts import each other (6798 lines). Port them as one piece?

> Yes: one piece in wave 4, no glue between its parts

