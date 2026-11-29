//! The operator's own slide backgrounds: copies kept in the app data folder, so a
//! picture stays usable after the original is moved or deleted.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::ipc::Response;
use tauri::{AppHandle, Manager};

use crate::commands::images::{is_supported_image, natural_cmp};
use crate::error::AppError;

fn backgrounds_dir(app: &AppHandle) -> Result<PathBuf, AppError> {
    Ok(app.path().app_data_dir()?.join("backgrounds"))
}

/// Resolves a stored background from its file name. Anything that is not a plain
/// image file name (a path, `..`) is refused.
fn resolve_background(dir: &Path, name: &str) -> Result<PathBuf, AppError> {
    let plain = Path::new(name).file_name().and_then(|n| n.to_str()) == Some(name);
    if !plain || !is_supported_image(Path::new(name)) {
        return Err(AppError::new("invalid background name"));
    }
    Ok(dir.join(name))
}

/// The stored copy of this very picture (same file name, same bytes), if any.
fn find_copy(source: &Path, dir: &Path, file_name: &str) -> Result<Option<String>, AppError> {
    let bytes = fs::read(source)?;
    for name in stored_names(dir)? {
        let same_name = name.split_once('-').map(|(_, rest)| rest) == Some(file_name);
        if same_name && fs::read(dir.join(&name))? == bytes {
            return Ok(Some(name));
        }
    }
    Ok(None)
}

/// Copies `source` into `dir` as `<stamp>-<file name>`. The stamp keeps a name
/// unique for good, so a removed background is never mistaken for a new one.
/// A picture added twice is only kept once.
fn copy_background(source: &Path, dir: &Path, stamp: u128) -> Result<String, AppError> {
    let file_name = source
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|_| is_supported_image(source))
        .ok_or_else(|| AppError::new("unsupported image"))?;
    // Refuses a file that only carries an image extension.
    image::image_dimensions(source)?;

    if let Some(existing) = find_copy(source, dir, file_name)? {
        return Ok(existing);
    }

    let name = format!("{stamp}-{file_name}");
    fs::create_dir_all(dir)?;
    fs::copy(source, dir.join(&name))?;
    Ok(name)
}

fn stored_names(dir: &Path) -> Result<Vec<String>, AppError> {
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut names: Vec<String> = fs::read_dir(dir)?
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .filter(|path| path.is_file() && is_supported_image(path))
        .filter_map(|path| Some(path.file_name()?.to_str()?.to_string()))
        .collect();
    // The stamp comes first: oldest to newest.
    names.sort_by(|a, b| natural_cmp(a, b));
    Ok(names)
}

#[tauri::command(async)]
pub fn list_backgrounds(app: AppHandle) -> Result<Vec<String>, AppError> {
    stored_names(&backgrounds_dir(&app)?)
}

/// `path` comes from the native file dialog or from the list of slides.
#[tauri::command(async)]
pub fn add_background(app: AppHandle, path: String) -> Result<String, AppError> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|err| AppError::new(err.to_string()))?
        .as_millis();
    copy_background(Path::new(&path), &backgrounds_dir(&app)?, stamp)
}

#[tauri::command(async)]
pub fn get_background(app: AppHandle, name: String) -> Result<Response, AppError> {
    let path = resolve_background(&backgrounds_dir(&app)?, &name)?;
    Ok(Response::new(fs::read(path)?))
}

/// Deletes the app's copy only; the original picture is never touched.
#[tauri::command(async)]
pub fn remove_background(app: AppHandle, name: String) -> Result<(), AppError> {
    let path = resolve_background(&backgrounds_dir(&app)?, &name)?;
    fs::remove_file(path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("liteshow-bg-{tag}-{stamp}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn refuses_anything_but_a_plain_image_name() {
        let dir = Path::new("backgrounds");
        assert!(resolve_background(dir, "1-sunday.png").is_ok());
        assert!(resolve_background(dir, "../secret.png").is_err());
        assert!(resolve_background(dir, "sub/slide.png").is_err());
        assert!(resolve_background(dir, "C:\\slide.png").is_err() || cfg!(not(windows)));
        assert!(resolve_background(dir, "notes.txt").is_err());
        assert!(resolve_background(dir, "..").is_err());
    }

    #[test]
    fn copies_a_picture_and_lists_it() {
        let dir = temp_dir("copy");
        let source = dir.join("sunday.png");
        image::RgbImage::new(2, 2).save(&source).unwrap();
        let store = dir.join("store");

        assert!(stored_names(&store).unwrap().is_empty());
        let name = copy_background(&source, &store, 42).unwrap();

        assert_eq!(name, "42-sunday.png");
        assert_eq!(stored_names(&store).unwrap(), [name]);
        assert!(source.exists());

        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn keeps_one_copy_of_the_same_picture() {
        let dir = temp_dir("twice");
        let source = dir.join("sunday.png");
        image::RgbImage::new(2, 2).save(&source).unwrap();
        let store = dir.join("store");

        let first = copy_background(&source, &store, 1).unwrap();
        assert_eq!(copy_background(&source, &store, 2).unwrap(), first);

        // Same file name, another picture: both are kept.
        image::RgbImage::new(3, 3).save(&source).unwrap();
        assert_eq!(copy_background(&source, &store, 3).unwrap(), "3-sunday.png");
        assert_eq!(stored_names(&store).unwrap().len(), 2);

        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn refuses_a_file_that_is_not_a_picture() {
        let dir = temp_dir("fake");
        let source = dir.join("fake.png");
        fs::write(&source, b"not a picture").unwrap();

        assert!(copy_background(&source, &dir.join("store"), 1).is_err());

        fs::remove_dir_all(&dir).unwrap();
    }
}
