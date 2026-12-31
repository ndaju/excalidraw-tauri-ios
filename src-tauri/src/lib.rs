use std::path::PathBuf;
use std::sync::Mutex;
use tauri::State;

struct LaunchFileState(Mutex<Option<String>>);

/// Returns the `.excalidraw` file path passed on startup (e.g. via Windows file association),
/// consuming it so subsequent polls do not reopen the same file.
#[tauri::command]
fn get_launch_file(state: State<'_, LaunchFileState>) -> Option<String> {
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

    tauri::Builder::default()
        .manage(LaunchFileState(Mutex::new(initial_file)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            #[cfg(desktop)]
            {
                use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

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
                use tauri::{WebviewUrl, WebviewWindowBuilder};

                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .build()?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_launch_file,
            read_excalidraw_file,
            write_excalidraw_file,
            toggle_fullscreen,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Excalidraw application");
}
