use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Emitter, Manager};

use crate::commands::images::{list_images, natural_cmp, ImageFile};
use crate::error::AppError;
use crate::state::AppState;

pub const VIDEO_SCHEME: &str = "lsvideo";

const SUPPORTED_EXTENSIONS: [&str; 4] = ["mp4", "m4v", "mov", "webm"];
const VIDEO_CONTROL_EVENT: &str = "video-control";
const VIDEO_SEEK_EVENT: &str = "video-seek";

/// Upper bound for one response. The webview asks for `bytes=0-` and reads as much as
/// it needs: answering with a slice keeps a 2 GB video out of memory.
const MAX_CHUNK: u64 = 4 * 1024 * 1024;

#[derive(Debug, Serialize, PartialEq)]
pub struct VideoFile {
    pub name: String,
}

fn is_supported_video(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| SUPPORTED_EXTENSIONS.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}

fn content_type(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.to_lowercase())
        .as_deref()
    {
        Some("webm") => "video/webm",
        // QuickTime files with H.264 play as MP4 in Chromium.
        _ => "video/mp4",
    }
}

/// Resolves a bare file name to a video inside `folder`. Anything that could leave
/// the folder (separators, drive prefixes, `..`) is refused, so the frontend can
/// never use the protocol to read an arbitrary file.
fn resolve_video(folder: &Path, name: &str) -> Option<PathBuf> {
    if name.is_empty() || name == ".." || name.contains(['/', '\\', ':']) {
        return None;
    }
    let path = folder.join(name);
    (is_supported_video(&path) && path.is_file()).then_some(path)
}

fn percent_decode(input: &str) -> Option<String> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = input.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Parses a single `Range` header into an inclusive `(start, end)` clamped to the
/// file and to `MAX_CHUNK`. `None` means unsatisfiable.
fn parse_range(header: Option<&str>, len: u64) -> Option<(u64, u64)> {
    if len == 0 {
        return None;
    }
    let (start, end) = match header {
        None => (0, len - 1),
        Some(header) => {
            let spec = header.strip_prefix("bytes=")?;
            let (from, to) = spec.split_once('-')?;
            if from.is_empty() {
                let suffix: u64 = to.parse().ok()?;
                (len.saturating_sub(suffix), len - 1)
            } else {
                let start: u64 = from.parse().ok()?;
                let end = if to.is_empty() {
                    len - 1
                } else {
                    to.parse::<u64>().ok()?.min(len - 1)
                };
                (start, end)
            }
        }
    };
    if start > end || start >= len {
        return None;
    }
    Some((start, end.min(start + MAX_CHUNK - 1)))
}

fn error_response(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .body(Vec::new())
        .unwrap_or_default()
}

fn serve_video(app: &AppHandle, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let state = app.state::<AppState>();
    let folder = state.video_folder.lock().ok().and_then(|f| f.clone());
    let Some(path) =
        percent_decode(request.uri().path().trim_start_matches('/')).and_then(|name| {
            let registered = |map: &std::sync::Mutex<HashMap<String, PathBuf>>| {
                map.lock().ok().and_then(|map| map.get(&name).cloned())
            };
            let dropped =
                registered(&state.slide_videos).or_else(|| registered(&state.extra_videos));
            dropped
                .filter(|path| path.is_file())
                .or_else(|| folder.and_then(|folder| resolve_video(&folder, &name)))
        })
    else {
        return error_response(StatusCode::NOT_FOUND);
    };

    let read = || -> std::io::Result<Response<Vec<u8>>> {
        let mut file = File::open(&path)?;
        let len = file.metadata()?.len();
        let range = request
            .headers()
            .get(header::RANGE)
            .and_then(|value| value.to_str().ok());
        let Some((start, end)) = parse_range(range, len) else {
            return Ok(Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{len}"))
                .body(Vec::new())
                .unwrap_or_default());
        };

        let mut body = vec![0; (end - start + 1) as usize];
        file.seek(SeekFrom::Start(start))?;
        file.read_exact(&mut body)?;

        Ok(Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_TYPE, content_type(&path))
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{len}"))
            .body(body)
            .unwrap_or_default())
    };

    read().unwrap_or_else(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR))
}

/// Serves the files of the folder picked in the "Vidéos" tab to the webviews, with
/// Range support (seeking, and playback starting before the file is read).
pub fn register_protocol(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    builder.register_asynchronous_uri_scheme_protocol(VIDEO_SCHEME, |ctx, request, responder| {
        let app = ctx.app_handle().clone();
        // Reading from disk must not block the webview's UI thread.
        std::thread::spawn(move || responder.respond(serve_video(&app, &request)));
    })
}

#[tauri::command(async)]
pub fn list_videos(
    state: tauri::State<AppState>,
    folder: String,
) -> Result<Vec<VideoFile>, AppError> {
    let mut videos: Vec<VideoFile> = fs::read_dir(&folder)?
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .filter(|path| path.is_file() && is_supported_video(path))
        .filter_map(|path| {
            let name = path.file_name()?.to_str()?.to_string();
            Some(VideoFile { name })
        })
        .collect();

    videos.sort_by(|a, b| natural_cmp(&a.name, &b.name));

    // A new folder replaces the list, dropped videos included.
    state
        .extra_videos
        .lock()
        .map_err(|_| AppError::new("extra_videos lock poisoned"))?
        .clear();
    *state
        .video_folder
        .lock()
        .map_err(|_| AppError::new("video_folder lock poisoned"))? = Some(PathBuf::from(folder));
    Ok(videos)
}

/// A name for a dropped file that clashes with nothing already served: `name`, else
/// `stem (2).ext`, `stem (3).ext`…
fn unique_name(
    name: &str,
    folder: Option<&Path>,
    extra: &HashMap<String, PathBuf>,
    path: &Path,
) -> String {
    let taken = |candidate: &str| match extra.get(candidate) {
        Some(existing) => existing != path,
        None => folder.is_some_and(|folder| folder.join(candidate).is_file()),
    };
    if !taken(name) {
        return name.to_string();
    }
    let (stem, ext) = match name.rsplit_once('.') {
        Some((stem, ext)) => (stem, format!(".{ext}")),
        None => (name, String::new()),
    };
    (2..)
        .map(|n| format!("{stem} ({n}){ext}"))
        .find(|candidate| !taken(candidate))
        .unwrap_or_else(|| name.to_string())
}

/// Registers videos dropped onto the window from outside the current folder and
/// returns the ones accepted, under the names the frontend must use from now on.
/// The protocol still only ever receives a name, never a path.
#[tauri::command(async)]
pub fn add_videos(
    state: tauri::State<AppState>,
    paths: Vec<String>,
) -> Result<Vec<VideoFile>, AppError> {
    let folder = state
        .video_folder
        .lock()
        .map_err(|_| AppError::new("video_folder lock poisoned"))?
        .clone();
    let mut extra = state
        .extra_videos
        .lock()
        .map_err(|_| AppError::new("extra_videos lock poisoned"))?;

    let mut added = Vec::new();
    for raw in paths {
        let path = PathBuf::from(raw);
        let Some(file_name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !path.is_file() || !is_supported_video(&path) {
            continue;
        }
        let name = unique_name(file_name, folder.as_deref(), &extra, &path);
        if extra.get(&name) != Some(&path) {
            extra.insert(name.clone(), path);
        }
        added.push(VideoFile { name });
    }
    Ok(added)
}

/// An item of the "Slides" tab: a picture, or a video when `video` holds the name
/// the video protocol serves it under.
#[derive(Debug, Serialize, PartialEq)]
pub struct Slide {
    pub name: String,
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub video: Option<String>,
}

/// The served name of a slide video: the same one for the same file. The `|` can't
/// appear in a Windows file name, so it never clashes with a listed video.
fn slide_video_name(registered: &mut HashMap<String, PathBuf>, path: &Path) -> Option<String> {
    let file_name = path.file_name()?.to_str()?;
    if let Some((name, _)) = registered.iter().find(|(_, known)| *known == path) {
        return Some(name.clone());
    }
    let name = format!("|{}|{file_name}", registered.len());
    registered.insert(name.clone(), path.to_path_buf());
    Some(name)
}

fn video_slides(state: &AppState, paths: Vec<PathBuf>) -> Result<Vec<Slide>, AppError> {
    let mut registered = state
        .slide_videos
        .lock()
        .map_err(|_| AppError::new("slide_videos lock poisoned"))?;
    Ok(paths
        .into_iter()
        .filter(|path| path.is_file() && is_supported_video(path))
        .filter_map(|path| {
            Some(Slide {
                video: Some(slide_video_name(&mut registered, &path)?),
                name: path.file_name()?.to_str()?.to_string(),
                path: path.to_str()?.to_string(),
            })
        })
        .collect())
}

/// The pictures and videos of a folder, together, in natural name order.
#[tauri::command(async)]
pub fn list_slides(state: tauri::State<AppState>, folder: String) -> Result<Vec<Slide>, AppError> {
    let videos = fs::read_dir(&folder)?
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .collect();
    let mut slides = video_slides(&state, videos)?;
    slides.extend(
        list_images(folder)?
            .into_iter()
            .map(|image: ImageFile| Slide {
                name: image.name,
                path: image.path,
                video: None,
            }),
    );
    slides.sort_by(|a, b| natural_cmp(&a.name, &b.name));
    Ok(slides)
}

/// Registers videos dropped onto the "Slides" tab.
#[tauri::command(async)]
pub fn add_slide_videos(
    state: tauri::State<AppState>,
    paths: Vec<String>,
) -> Result<Vec<Slide>, AppError> {
    video_slides(&state, paths.into_iter().map(PathBuf::from).collect())
}

/// Asks the projection window to play/pause the current video.
#[tauri::command]
pub fn toggle_video_playback(app: AppHandle) -> Result<(), AppError> {
    app.emit(VIDEO_CONTROL_EVENT, "toggle")?;
    Ok(())
}

/// Asks the projection window to jump to `position` seconds in the current video.
#[tauri::command]
pub fn seek_video(app: AppHandle, position: f64) -> Result<(), AppError> {
    if position.is_finite() && position >= 0.0 {
        app.emit(VIDEO_SEEK_EVENT, position)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_known_video_extensions() {
        assert!(is_supported_video(Path::new("intro.mp4")));
        assert!(is_supported_video(Path::new("intro.WEBM")));
        assert!(is_supported_video(Path::new("intro.mov")));
        assert!(!is_supported_video(Path::new("intro.avi")));
        assert!(!is_supported_video(Path::new("slide.png")));
    }

    #[test]
    fn decodes_percent_escapes() {
        assert_eq!(
            percent_decode("Intro%20%C3%A9t%C3%A9.mp4").as_deref(),
            Some("Intro été.mp4")
        );
        assert_eq!(percent_decode("bad%2").as_deref(), None);
        assert_eq!(percent_decode("bad%zz").as_deref(), None);
    }

    #[test]
    fn range_without_header_starts_at_zero() {
        assert_eq!(parse_range(None, 100), Some((0, 99)));
    }

    #[test]
    fn range_forms() {
        assert_eq!(parse_range(Some("bytes=10-19"), 100), Some((10, 19)));
        assert_eq!(parse_range(Some("bytes=90-"), 100), Some((90, 99)));
        assert_eq!(parse_range(Some("bytes=-10"), 100), Some((90, 99)));
        assert_eq!(parse_range(Some("bytes=50-500"), 100), Some((50, 99)));
    }

    #[test]
    fn range_is_capped_to_one_chunk() {
        let len = MAX_CHUNK * 3;
        assert_eq!(parse_range(Some("bytes=0-"), len), Some((0, MAX_CHUNK - 1)));
    }

    #[test]
    fn rejects_unsatisfiable_ranges() {
        assert_eq!(parse_range(Some("bytes=100-"), 100), None);
        assert_eq!(parse_range(Some("bytes=20-10"), 100), None);
        assert_eq!(parse_range(Some("items=0-1"), 100), None);
        assert_eq!(parse_range(Some("bytes=0-1"), 0), None);
    }

    #[test]
    fn dropped_names_never_clash() {
        let mut extra = HashMap::new();
        let a = PathBuf::from("/a/intro.mp4");
        let b = PathBuf::from("/b/intro.mp4");
        assert_eq!(unique_name("intro.mp4", None, &extra, &a), "intro.mp4");
        extra.insert("intro.mp4".to_string(), a.clone());
        // The same file again keeps its name; another file with that name does not.
        assert_eq!(unique_name("intro.mp4", None, &extra, &a), "intro.mp4");
        assert_eq!(unique_name("intro.mp4", None, &extra, &b), "intro (2).mp4");
    }

    #[test]
    fn slide_videos_keep_one_name_per_file() {
        let mut registered = HashMap::new();
        let a = PathBuf::from("/a/intro.mp4");
        let b = PathBuf::from("/b/intro.mp4");
        let first = slide_video_name(&mut registered, &a);
        assert_eq!(first.as_deref(), Some("|0|intro.mp4"));
        assert_eq!(slide_video_name(&mut registered, &a), first);
        assert_ne!(slide_video_name(&mut registered, &b), first);
    }

    #[test]
    fn resolves_only_videos_inside_the_folder() {
        let dir = std::env::temp_dir().join(format!(
            "liteshow-video-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("intro.mp4"), b"x").unwrap();
        fs::write(dir.join("notes.txt"), b"x").unwrap();

        assert!(resolve_video(&dir, "intro.mp4").is_some());
        assert!(resolve_video(&dir, "notes.txt").is_none());
        assert!(resolve_video(&dir, "missing.mp4").is_none());
        assert!(resolve_video(&dir, "..").is_none());
        assert!(resolve_video(&dir, "../intro.mp4").is_none());
        assert!(resolve_video(&dir, "sub\\intro.mp4").is_none());
        assert!(resolve_video(&dir, "C:intro.mp4").is_none());
        assert!(resolve_video(&dir, "").is_none());

        fs::remove_dir_all(&dir).unwrap();
    }
}
