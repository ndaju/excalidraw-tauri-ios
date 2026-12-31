# Glossary

| Original Term (TS) | Meaning | Rust Name / Module |
| --- | --- | --- |
| `ExcalidrawElement` | Core shape/text/arrow element model on the canvas | `ExcalidrawElement` (pending unit port) |
| `Scene` / `.excalidraw` JSON | Serialized drawing document (`elements`, `appState`, `files`) | `ExcalidrawScene` / JSON string bridge |
| `Point` (`[number, number]` / `GlobalPoint` / `LocalPoint`) | 2D canvas coordinates in `@excalidraw/math` | `Point` (`[f64; 2]`) |
| `Vector` | 2D directional vector in `@excalidraw/math` | `Vector` (`[f64; 2]`) |
| `LineSegment` | Pair of 2D endpoints `[Point, Point]` | `LineSegment` |
| `Polygon` | Closed list of 2D vertices | `Polygon` |
| `Tauri Desktop Shell` | Native Rust host (`src-tauri`) wrapping `excalidraw-app` | `excalidraw_desktop_lib` |
