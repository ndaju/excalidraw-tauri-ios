use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

use base64::Engine as _;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};

const EXCALIDRAW_EXT: &str = ".excalidraw";
const AUTOSAVE_SCENE_FILE: &str = ".excalidraw-autosave.json";
const AUTOSAVE_LIBRARY_FILE: &str = ".excalidraw-library.json";
const EXPORTS_SUBDIR: &str = "Exports";

/// Tauri event emitted to the `"main"` window when macOS/iOS opens a `.excalidraw` file.
pub const OPEN_FILE_EVENT: &str = "excalidraw://open-file";

static TEMP_FILE_COUNTER: AtomicU64 = AtomicU64::new(0);

struct LaunchFileState(Mutex<Option<String>>);

/// Metadata for a `.excalidraw` drawing stored in the app's `Documents/` workspace.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DrawingEntry {
    pub name: String,
    pub path: String,
    pub modified_ms: u64,
    pub size_bytes: u64,
}

/// Persisted scene & library autosave payloads stored in `Documents/`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutosaveData {
    pub scene_json: Option<String>,
    pub library_json: Option<String>,
}

/// Resolves the app's `Documents/` directory (exposed to the iOS Files app via
/// `UIFileSharingEnabled`), falling back to `app_local_data_dir()` on desktop if needed.
fn resolve_documents_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .document_dir()
        .or_else(|_| app.path().app_local_data_dir())
        .map_err(|e| format!("Failed to resolve documents directory: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| {
        format!(
            "Failed to create documents directory {}: {e}",
            dir.display()
        )
    })?;
    Ok(dir)
}

/// Validates and sanitizes a single filename component against path traversal, hidden dotfiles,
/// and cross-platform invalid filename characters.
fn sanitize_filename(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Filename must not be empty".to_string());
    }
    if trimmed.starts_with('.') {
        return Err("Filename must not start with a dot".to_string());
    }
    if trimmed.contains("..") {
        return Err("Filename must not contain '..'".to_string());
    }
    if trimmed.chars().any(|c| {
        matches!(
            c,
            '/' | '\\' | '\0' | ':' | '*' | '?' | '"' | '<' | '>' | '|'
        ) || c.is_control()
    }) {
        return Err("Filename contains invalid characters".to_string());
    }

    let mut components = Path::new(trimmed).components();
    match (components.next(), components.next()) {
        (Some(Component::Normal(_)), None) => Ok(trimmed.to_string()),
        _ => Err("Filename must be a single path segment".to_string()),
    }
}

/// Sanitizes a drawing filename and ensures it ends with lowercase `.excalidraw`.
fn normalize_excalidraw_filename(raw: &str) -> Result<String, String> {
    let sanitized = sanitize_filename(raw)?;
    if sanitized.len() >= EXCALIDRAW_EXT.len()
        && sanitized[sanitized.len() - EXCALIDRAW_EXT.len()..].eq_ignore_ascii_case(EXCALIDRAW_EXT)
    {
        let stem = &sanitized[..sanitized.len() - EXCALIDRAW_EXT.len()];
        if stem.trim().is_empty() {
            return Err("Filename must not be empty".to_string());
        }
        Ok(format!("{stem}{EXCALIDRAW_EXT}"))
    } else {
        Ok(format!("{sanitized}{EXCALIDRAW_EXT}"))
    }
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn percent_decode_utf8(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_value(bytes[i + 1]), hex_value(bytes[i + 2])) {
                out.push((hi << 4) | lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(out).unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned())
}

/// Strips a `file://` URL prefix (including optional `localhost` host) and percent-decodes
/// UTF-8 path bytes. Returns the original string unchanged if it is not a `file://` URL.
fn decode_file_url(input: &str) -> String {
    let prefix = "file://";
    if input.len() < prefix.len() || !input[..prefix.len()].eq_ignore_ascii_case(prefix) {
        return input.to_string();
    }

    let rest = &input[prefix.len()..];
    let path_part = if rest.len() >= "localhost/".len()
        && rest[.."localhost/".len()].eq_ignore_ascii_case("localhost/")
    {
        &rest["localhost".len()..]
    } else {
        rest
    };

    let decoded = percent_decode_utf8(path_part);

    // Normalize Windows drive URLs such as `file:///C:/Users/demo.excalidraw` -> `C:/Users/demo.excalidraw`.
    let bytes = decoded.as_bytes();
    if bytes.len() >= 3 && bytes[0] == b'/' && bytes[1].is_ascii_alphabetic() && bytes[2] == b':' {
        decoded[1..].to_string()
    } else {
        decoded
    }
}

fn unique_temp_path(dest: &Path) -> Result<PathBuf, String> {
    let parent = dest
        .parent()
        .ok_or_else(|| format!("Invalid destination path: {}", dest.display()))?;
    let file_name = dest.file_name().and_then(|n| n.to_str()).unwrap_or("file");
    let seq = TEMP_FILE_COUNTER.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    Ok(parent.join(format!(".tmp-{file_name}-{pid}-{seq}")))
}

/// Writes `data` atomically by writing to a sibling temp file and renaming into place.
fn atomic_write_bytes(dest: &Path, data: &[u8]) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create directory {}: {e}", parent.display()))?;
        }
    }

    let tmp_path = unique_temp_path(dest)?;
    if let Err(e) = std::fs::write(&tmp_path, data) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!(
            "Failed to write temp file {}: {e}",
            tmp_path.display()
        ));
    }

    if let Err(e) = std::fs::rename(&tmp_path, dest) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!(
            "Failed to move file into place {}: {e}",
            dest.display()
        ));
    }

    Ok(())
}

fn atomic_write_str(dest: &Path, contents: &str) -> Result<(), String> {
    atomic_write_bytes(dest, contents.as_bytes())
}

fn build_drawing_entry(path: &Path) -> Result<DrawingEntry, String> {
    let metadata = std::fs::metadata(path)
        .map_err(|e| format!("Failed to read metadata for {}: {e}", path.display()))?;
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| format!("Invalid filename for {}", path.display()))?
        .to_string();
    let modified_ms = metadata
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    Ok(DrawingEntry {
        name,
        path: path.to_string_lossy().into_owned(),
        modified_ms,
        size_bytes: metadata.len(),
    })
}

fn list_drawings_in_dir(dir: &Path) -> Result<Vec<DrawingEntry>, String> {
    if !dir.exists() {
        return Ok(Vec::new());
    }

    let mut entries = Vec::new();
    let read_dir = std::fs::read_dir(dir)
        .map_err(|e| format!("Failed to list directory {}: {e}", dir.display()))?;

    for item in read_dir {
        let entry = match item {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        let file_name = match path.file_name().and_then(|n| n.to_str()) {
            Some(n) => n,
            None => continue,
        };

        // Exclude hidden files (e.g. `.excalidraw-autosave.json`, `.tmp-*`, `.DS_Store`).
        if file_name.starts_with('.') {
            continue;
        }

        if !file_name
            .get(file_name.len().saturating_sub(EXCALIDRAW_EXT.len())..)
            .is_some_and(|ext| ext.eq_ignore_ascii_case(EXCALIDRAW_EXT))
        {
            continue;
        }

        let is_file = entry.file_type().map(|t| t.is_file()).unwrap_or(false);
        if !is_file {
            continue;
        }

        if let Ok(drawing) = build_drawing_entry(&path) {
            entries.push(drawing);
        }
    }

    entries.sort_by(|a, b| {
        b.modified_ms
            .cmp(&a.modified_ms)
            .then_with(|| a.name.cmp(&b.name))
    });

    Ok(entries)
}

fn read_drawing_from_dir(dir: &Path, path_or_name: &str) -> Result<String, String> {
    let trimmed = path_or_name.trim();
    if trimmed.is_empty() {
        return Err("Drawing path or filename must not be empty".to_string());
    }

    let decoded = decode_file_url(trimmed);

    // 1. If it is a plain sanitized filename, resolve inside `Documents/` first.
    if let Ok(safe_name) = sanitize_filename(&decoded) {
        let direct = dir.join(&safe_name);
        if direct.is_file() {
            return std::fs::read_to_string(&direct)
                .map_err(|e| format!("Failed to read {}: {e}", direct.display()));
        }
        if let Ok(normalized) = normalize_excalidraw_filename(&safe_name) {
            let with_ext = dir.join(&normalized);
            if with_ext.is_file() {
                return std::fs::read_to_string(&with_ext)
                    .map_err(|e| format!("Failed to read {}: {e}", with_ext.display()));
            }
        }
    }

    // 2. Otherwise allow reading a valid existing file path (blocking relative `..` traversal).
    let candidate = PathBuf::from(&decoded);
    if candidate
        .components()
        .any(|c| matches!(c, Component::ParentDir))
    {
        return Err("Path traversal ('..') is not allowed".to_string());
    }

    if !candidate.is_file() {
        return Err(format!("Drawing file does not exist: {decoded}"));
    }

    std::fs::read_to_string(&candidate)
        .map_err(|e| format!("Failed to read {}: {e}", candidate.display()))
}

fn save_drawing_in_dir(dir: &Path, filename: &str, contents: &str) -> Result<DrawingEntry, String> {
    let normalized = normalize_excalidraw_filename(filename)?;
    let dest = dir.join(&normalized);
    atomic_write_str(&dest, contents)?;
    build_drawing_entry(&dest)
}

fn rename_drawing_in_dir(
    dir: &Path,
    old_name: &str,
    new_name: &str,
) -> Result<DrawingEntry, String> {
    let old_norm = normalize_excalidraw_filename(old_name)?;
    let new_norm = normalize_excalidraw_filename(new_name)?;

    let old_path = dir.join(&old_norm);
    let new_path = dir.join(&new_norm);

    if !old_path.is_file() {
        return Err(format!("Drawing does not exist: {old_norm}"));
    }

    if old_norm == new_norm {
        return build_drawing_entry(&old_path);
    }

    let is_case_only = old_norm.eq_ignore_ascii_case(&new_norm);
    if !is_case_only && new_path.exists() {
        return Err(format!("A drawing named '{new_norm}' already exists"));
    }

    if is_case_only {
        // Two-step rename guarantees casing changes apply on case-insensitive APFS/NTFS volumes.
        let tmp_path = unique_temp_path(&new_path)?;
        std::fs::rename(&old_path, &tmp_path)
            .map_err(|e| format!("Failed to rename {old_norm}: {e}"))?;
        if let Err(e) = std::fs::rename(&tmp_path, &new_path) {
            let _ = std::fs::rename(&tmp_path, &old_path);
            return Err(format!("Failed to finalize rename to {new_norm}: {e}"));
        }
    } else {
        std::fs::rename(&old_path, &new_path)
            .map_err(|e| format!("Failed to rename {old_norm} to {new_norm}: {e}"))?;
    }

    build_drawing_entry(&new_path)
}

fn delete_drawing_in_dir(dir: &Path, name: &str) -> Result<(), String> {
    let normalized = normalize_excalidraw_filename(name)?;
    let target = dir.join(&normalized);
    if !target.is_file() {
        return Err(format!("Drawing does not exist: {normalized}"));
    }
    std::fs::remove_file(&target).map_err(|e| format!("Failed to delete {normalized}: {e}"))
}

fn export_binary_in_dir(dir: &Path, filename: &str, base64_data: &str) -> Result<String, String> {
    let safe_name = sanitize_filename(filename)?;
    let trimmed = base64_data.trim();
    let payload = if let Some(rest) = trimmed.strip_prefix("data:") {
        rest.split_once(";base64,")
            .map(|(_, b64)| b64)
            .unwrap_or(trimmed)
    } else {
        trimmed
    };

    let compact: String = payload.chars().filter(|c| !c.is_whitespace()).collect();
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(compact)
        .map_err(|e| format!("Invalid base64 data: {e}"))?;

    let exports_dir = dir.join(EXPORTS_SUBDIR);
    std::fs::create_dir_all(&exports_dir)
        .map_err(|e| format!("Failed to create Exports directory: {e}"))?;

    let dest = exports_dir.join(&safe_name);
    atomic_write_bytes(&dest, &bytes)?;
    Ok(dest.to_string_lossy().into_owned())
}

fn save_autosave_in_dir(
    dir: &Path,
    scene_json: &str,
    library_json: Option<&str>,
) -> Result<(), String> {
    atomic_write_str(&dir.join(AUTOSAVE_SCENE_FILE), scene_json)?;
    if let Some(lib_json) = library_json {
        atomic_write_str(&dir.join(AUTOSAVE_LIBRARY_FILE), lib_json)?;
    }
    Ok(())
}

fn load_autosave_from_dir(dir: &Path) -> Result<AutosaveData, String> {
    let scene_path = dir.join(AUTOSAVE_SCENE_FILE);
    let scene_json = if scene_path.is_file() {
        Some(
            std::fs::read_to_string(&scene_path)
                .map_err(|e| format!("Failed to read autosave scene: {e}"))?,
        )
    } else {
        None
    };

    let library_path = dir.join(AUTOSAVE_LIBRARY_FILE);
    let library_json = if library_path.is_file() {
        Some(
            std::fs::read_to_string(&library_path)
                .map_err(|e| format!("Failed to read autosave library: {e}"))?,
        )
    } else {
        None
    };

    Ok(AutosaveData {
        scene_json,
        library_json,
    })
}

/// Returns the `.excalidraw` file path passed on startup (e.g. via Windows file association
/// or iOS "Open In"), consuming it so subsequent polls do not reopen the same file.
#[tauri::command]
fn get_launch_file(state: State<'_, LaunchFileState>) -> Option<String> {
    let mut guard = state.0.lock().ok()?;
    guard.take()
}

/// Alias of `get_launch_file` for polling incoming files on mobile & desktop.
#[tauri::command]
fn get_pending_open_file(state: State<'_, LaunchFileState>) -> Option<String> {
    let mut guard = state.0.lock().ok()?;
    guard.take()
}

/// Reads a `.excalidraw` JSON file from disk.
#[tauri::command]
fn read_excalidraw_file(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if !p.is_file() {
        return Err(format!("File does not exist: {path}"));
    }
    std::fs::read_to_string(&p).map_err(|e| format!("Failed to read {path}: {e}"))
}

/// Writes a `.excalidraw` JSON file to disk.
#[tauri::command]
fn write_excalidraw_file(path: String, contents: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if let Some(parent) = p.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create parent directory: {e}"))?;
        }
    }
    std::fs::write(&p, contents).map_err(|e| format!("Failed to write {path}: {e}"))
}

/// Returns `true` when running on iOS or Android.
#[tauri::command]
fn is_mobile_platform() -> bool {
    cfg!(any(target_os = "ios", target_os = "android"))
}

/// Returns the resolved `Documents/` workspace directory path.
#[tauri::command]
fn get_documents_dir(app: AppHandle) -> Result<String, String> {
    let dir = resolve_documents_dir(&app)?;
    Ok(dir.to_string_lossy().into_owned())
}

/// Lists all `.excalidraw` drawings inside `Documents/`, excluding hidden files,
/// sorted by `modifiedMs` descending.
#[tauri::command]
fn list_local_drawings(app: AppHandle) -> Result<Vec<DrawingEntry>, String> {
    let dir = resolve_documents_dir(&app)?;
    list_drawings_in_dir(&dir)
}

/// Reads a `.excalidraw` drawing by filename in `Documents/` or by absolute/existing path
/// (supports `file://` URLs with percent-encoding).
#[tauri::command]
fn read_local_drawing(app: AppHandle, path_or_name: String) -> Result<String, String> {
    let dir = resolve_documents_dir(&app)?;
    read_drawing_from_dir(&dir, &path_or_name)
}

/// Saves a `.excalidraw` drawing atomically inside `Documents/`.
#[tauri::command]
fn save_local_drawing(
    app: AppHandle,
    filename: String,
    contents: String,
) -> Result<DrawingEntry, String> {
    let dir = resolve_documents_dir(&app)?;
    save_drawing_in_dir(&dir, &filename, &contents)
}

/// Renames a `.excalidraw` drawing inside `Documents/`.
#[tauri::command]
fn rename_local_drawing(
    app: AppHandle,
    old_name: String,
    new_name: String,
) -> Result<DrawingEntry, String> {
    let dir = resolve_documents_dir(&app)?;
    rename_drawing_in_dir(&dir, &old_name, &new_name)
}

/// Deletes a `.excalidraw` drawing inside `Documents/`.
#[tauri::command]
fn delete_local_drawing(app: AppHandle, name: String) -> Result<(), String> {
    let dir = resolve_documents_dir(&app)?;
    delete_drawing_in_dir(&dir, &name)
}

/// Decodes a base64 binary payload and saves it atomically inside `Documents/Exports/`.
#[tauri::command]
fn export_binary_file(
    app: AppHandle,
    filename: String,
    base64_data: String,
) -> Result<String, String> {
    let dir = resolve_documents_dir(&app)?;
    export_binary_in_dir(&dir, &filename, &base64_data)
}

/// Writes the active scene (and optional library) autosave atomically to `Documents/`.
#[tauri::command]
fn save_autosave(
    app: AppHandle,
    scene_json: String,
    library_json: Option<String>,
) -> Result<(), String> {
    let dir = resolve_documents_dir(&app)?;
    save_autosave_in_dir(&dir, &scene_json, library_json.as_deref())
}

/// Loads the persisted autosave scene and library payloads from `Documents/`.
#[tauri::command]
fn load_autosave(app: AppHandle) -> Result<AutosaveData, String> {
    let dir = resolve_documents_dir(&app)?;
    load_autosave_from_dir(&dir)
}

/// Safe cross-platform haptic trigger command (no-op when native haptics plugin is absent).
#[tauri::command]
fn trigger_haptic(style: Option<String>) -> Result<(), String> {
    let _ = style;
    Ok(())
}

fn find_launch_file_from_args() -> Option<String> {
    std::env::args().skip(1).find(|arg| {
        !arg.starts_with('-')
            && PathBuf::from(arg)
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| e.eq_ignore_ascii_case("excalidraw"))
    })
}

/// Toggles native window fullscreen mode on desktop platforms.
#[tauri::command]
fn toggle_fullscreen(window: tauri::WebviewWindow) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        let next = !window.is_fullscreen().map_err(|e| e.to_string())?;
        window.set_fullscreen(next).map_err(|e| e.to_string())?;
        Ok(next)
    }
    #[cfg(not(desktop))]
    {
        let _ = window;
        Ok(false)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_file = find_launch_file_from_args();

    let app = tauri::Builder::default()
        .manage(LaunchFileState(Mutex::new(initial_file)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            #[cfg(desktop)]
            {
                // Persist WebView2 cookies, localStorage, and IndexedDB in a stable per-user directory
                // across restarts for both the portable .exe and NSIS installation.
                let data_dir = app.path().app_local_data_dir()?.join("webview-data");
                std::fs::create_dir_all(&data_dir)?;

                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("Excalidraw")
                    .inner_size(1280.0, 800.0)
                    .min_inner_size(800.0, 600.0)
                    .resizable(true)
                    .center()
                    .data_directory(data_dir)
                    .initialization_script(
                        r#"
window.addEventListener("keydown", function (e) {
  if (e.key === "F11" && !e.repeat) {
    e.preventDefault();
    e.stopPropagation();
    window.__TAURI_INTERNALS__?.invoke("toggle_fullscreen");
  }
}, true);
"#,
                    )
                    .build()?;
            }

            #[cfg(not(desktop))]
            {
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .build()?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_launch_file,
            get_pending_open_file,
            read_excalidraw_file,
            write_excalidraw_file,
            toggle_fullscreen,
            is_mobile_platform,
            get_documents_dir,
            list_local_drawings,
            read_local_drawing,
            save_local_drawing,
            rename_local_drawing,
            delete_local_drawing,
            export_binary_file,
            save_autosave,
            load_autosave,
            trigger_haptic,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Excalidraw application");

    app.run(|app_handle, event| {
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        if let tauri::RunEvent::Opened { urls } = event {
            use tauri::Emitter;

            if let Some(path) = urls.into_iter().find_map(|url| {
                url.to_file_path()
                    .ok()
                    .and_then(|p| p.to_str().map(ToOwned::to_owned))
                    .or_else(|| {
                        let raw = url.as_str();
                        if raw.len() >= 7 && raw[..7].eq_ignore_ascii_case("file://") {
                            Some(decode_file_url(raw))
                        } else {
                            None
                        }
                    })
            }) {
                if let Ok(mut guard) = app_handle.state::<LaunchFileState>().0.lock() {
                    *guard = Some(path.clone());
                }
                let _ = app_handle.emit_to("main", OPEN_FILE_EVENT, path);
            }
        }

        #[cfg(not(any(target_os = "macos", target_os = "ios")))]
        let _ = (app_handle, event);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::thread;
    use std::time::Duration;

    struct TempDirGuard(PathBuf);

    impl TempDirGuard {
        fn new(label: &str) -> Self {
            let seq = TEMP_FILE_COUNTER.fetch_add(1, Ordering::Relaxed);
            let dir = std::env::temp_dir().join(format!(
                "excalidraw-tauri-test-{label}-{}-{seq}",
                std::process::id()
            ));
            std::fs::create_dir_all(&dir).expect("failed to create temp test dir");
            Self(dir)
        }

        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDirGuard {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn sanitize_filename_blocks_traversal_and_invalid_names() {
        assert!(sanitize_filename("").is_err());
        assert!(sanitize_filename("   ").is_err());
        assert!(sanitize_filename("..").is_err());
        assert!(sanitize_filename("../secret.excalidraw").is_err());
        assert!(sanitize_filename("..\\secret.excalidraw").is_err());
        assert!(sanitize_filename("sub/dir.excalidraw").is_err());
        assert!(sanitize_filename("sub\\dir.excalidraw").is_err());
        assert!(sanitize_filename(".excalidraw-autosave.json").is_err());
        assert!(sanitize_filename(".hidden").is_err());
        assert!(sanitize_filename("bad:name.excalidraw").is_err());
        assert!(sanitize_filename("bad\0name").is_err());

        assert_eq!(sanitize_filename("  My Sketch  ").unwrap(), "My Sketch");
        assert_eq!(
            sanitize_filename("Architecture-v2.excalidraw").unwrap(),
            "Architecture-v2.excalidraw"
        );
    }

    #[test]
    fn normalize_excalidraw_filename_enforces_extension() {
        assert_eq!(
            normalize_excalidraw_filename("wireframe").unwrap(),
            "wireframe.excalidraw"
        );
        assert_eq!(
            normalize_excalidraw_filename("wireframe.excalidraw").unwrap(),
            "wireframe.excalidraw"
        );
        assert_eq!(
            normalize_excalidraw_filename("Wireframe.EXCALIDRAW").unwrap(),
            "Wireframe.excalidraw"
        );
        assert!(normalize_excalidraw_filename(".excalidraw").is_err());
        assert!(normalize_excalidraw_filename("../escape").is_err());
    }

    #[test]
    fn decode_file_url_strips_prefix_and_percent_decodes() {
        assert_eq!(
            decode_file_url("file:///var/mobile/Documents/My%20Drawing%20%231.excalidraw"),
            "/var/mobile/Documents/My Drawing #1.excalidraw"
        );
        assert_eq!(
            decode_file_url("file://localhost/Users/demo/Caf%C3%A9.excalidraw"),
            "/Users/demo/Café.excalidraw"
        );
        assert_eq!(
            decode_file_url("file:///C:/Users/Test%20User/demo.excalidraw"),
            "C:/Users/Test User/demo.excalidraw"
        );
        assert_eq!(
            decode_file_url("/plain/path/file.excalidraw"),
            "/plain/path/file.excalidraw"
        );
    }

    #[test]
    fn save_list_read_rename_delete_lifecycle() {
        let tmp = TempDirGuard::new("lifecycle");

        // Write a hidden autosave file that must not appear in list_drawings_in_dir.
        save_autosave_in_dir(
            tmp.path(),
            r#"{"elements":[]}"#,
            Some(r#"{"libraryItems":[]}"#),
        )
        .expect("autosave failed");

        let first = save_drawing_in_dir(tmp.path(), "first", r#"{"version":1}"#)
            .expect("save first failed");
        assert_eq!(first.name, "first.excalidraw");
        assert!(first.size_bytes > 0);

        // Sleep briefly so `second` has a strictly newer mtime on filesystems with coarse clocks.
        thread::sleep(Duration::from_millis(25));
        let second = save_drawing_in_dir(tmp.path(), "second.excalidraw", r#"{"version":2}"#)
            .expect("save second failed");
        assert_eq!(second.name, "second.excalidraw");

        let listed = list_drawings_in_dir(tmp.path()).expect("list failed");
        assert_eq!(listed.len(), 2);
        assert_eq!(listed[0].name, "second.excalidraw");
        assert_eq!(listed[1].name, "first.excalidraw");

        // Read by name without extension, with extension, and via file:// URL.
        assert_eq!(
            read_drawing_from_dir(tmp.path(), "first").unwrap(),
            r#"{"version":1}"#
        );
        assert_eq!(
            read_drawing_from_dir(tmp.path(), "first.excalidraw").unwrap(),
            r#"{"version":1}"#
        );
        let first_url = format!(
            "file:///{}",
            first.path.replace('\\', "/").trim_start_matches('/')
        );
        assert_eq!(
            read_drawing_from_dir(tmp.path(), &first_url).unwrap(),
            r#"{"version":1}"#
        );
        assert!(read_drawing_from_dir(tmp.path(), "../outside.excalidraw").is_err());

        // Rename collision must fail.
        assert!(rename_drawing_in_dir(tmp.path(), "first", "second").is_err());

        // Case-only rename must succeed.
        let recased =
            rename_drawing_in_dir(tmp.path(), "first", "First").expect("case-only rename failed");
        assert_eq!(recased.name, "First.excalidraw");

        // Normal rename must succeed.
        let renamed =
            rename_drawing_in_dir(tmp.path(), "First", "renamed-diagram").expect("rename failed");
        assert_eq!(renamed.name, "renamed-diagram.excalidraw");

        // Delete must remove the file.
        delete_drawing_in_dir(tmp.path(), "renamed-diagram").expect("delete failed");
        let after_delete = list_drawings_in_dir(tmp.path()).expect("list after delete failed");
        assert_eq!(after_delete.len(), 1);
        assert_eq!(after_delete[0].name, "second.excalidraw");

        // Verify autosave load works independently.
        let autosave = load_autosave_from_dir(tmp.path()).expect("load autosave failed");
        assert_eq!(autosave.scene_json.as_deref(), Some(r#"{"elements":[]}"#));
        assert_eq!(
            autosave.library_json.as_deref(),
            Some(r#"{"libraryItems":[]}"#)
        );
    }

    #[test]
    fn export_binary_decodes_base64_into_exports_subdir() {
        let tmp = TempDirGuard::new("export");
        let raw_bytes: &[u8] = b"\x89PNG\r\n\x1a\nfake-png-bytes";
        let encoded = base64::engine::general_purpose::STANDARD.encode(raw_bytes);

        let saved_path = export_binary_in_dir(tmp.path(), "diagram.png", &encoded)
            .expect("export_binary_in_dir failed");
        let path = PathBuf::from(&saved_path);
        assert!(path.is_file());
        assert_eq!(
            path.parent()
                .and_then(|p| p.file_name())
                .and_then(|n| n.to_str()),
            Some(EXPORTS_SUBDIR)
        );
        assert_eq!(std::fs::read(&path).unwrap(), raw_bytes);

        // Also accepts data URL prefix and rejects path traversal.
        let data_url = format!("data:image/png;base64,{encoded}");
        let saved_path2 = export_binary_in_dir(tmp.path(), "diagram-2.png", &data_url)
            .expect("export data URL failed");
        assert_eq!(std::fs::read(&saved_path2).unwrap(), raw_bytes);
        assert!(export_binary_in_dir(tmp.path(), "../evil.png", &encoded).is_err());
        assert!(export_binary_in_dir(tmp.path(), "bad.png", "!!!not-base64!!!").is_err());
    }

    #[test]
    fn serde_json_uses_camel_case_field_names() {
        let entry = DrawingEntry {
            name: "demo.excalidraw".to_string(),
            path: "/docs/demo.excalidraw".to_string(),
            modified_ms: 1_700_000_000_000,
            size_bytes: 512,
        };
        let entry_val = serde_json::to_value(&entry).unwrap();
        assert_eq!(entry_val["modifiedMs"], 1_700_000_000_000u64);
        assert_eq!(entry_val["sizeBytes"], 512u64);

        let autosave = AutosaveData {
            scene_json: Some("{}".to_string()),
            library_json: None,
        };
        let autosave_val = serde_json::to_value(&autosave).unwrap();
        assert_eq!(autosave_val["sceneJson"], "{}");
        assert!(autosave_val["libraryJson"].is_null());
    }
}
