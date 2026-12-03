//! Moving an entry into another directory, for the Explorer's drag and drop.
//!
//! `rename_path` only renames in place. A move needs its own checks: the target directory cannot be
//! the source folder (or anything inside it), and an existing entry at the destination must never be
//! overwritten. Both checks run on resolved paths so a symlink cannot turn a "safe" move into a
//! recursive one or an escape from the project root.

pub use std::fs;
pub use std::path::{Path, PathBuf};

use super::*;

#[tauri::command]
pub fn move_path(root: String, source: String, target_dir: String) -> Result<String, String> {
    let root = resolve_root(&root)?;
    let source = ensure_within(&root, Path::new(&source))?;
    let target_dir = ensure_within(&root, Path::new(&target_dir))?;
    if source == root {
        return Err("cannot move the project root".to_string());
    }
    if !source.exists() {
        return Err(format!("does not exist: {}", source.display()));
    }
    if !target_dir.is_dir() {
        return Err(format!("not a directory: {}", target_dir.display()));
    }
    let source_real = source
        .canonicalize()
        .map_err(|error| format!("cannot resolve {}: {error}", source.display()))?;
    let target_real = target_dir
        .canonicalize()
        .map_err(|error| format!("cannot resolve {}: {error}", target_dir.display()))?;
    if target_real.starts_with(&source_real) {
        return Err("cannot move a folder into itself or its descendant".to_string());
    }
    let name = source
        .file_name()
        .ok_or_else(|| "no file name".to_string())?;
    let target = ensure_within(&root, &target_dir.join(name))?;
    if target.exists() {
        return Err(format!("already exists: {}", target.display()));
    }
    fs::rename(&source, &target)
        .map_err(|error| format!("cannot move {}: {error}", source.display()))?;
    Ok(target.to_string_lossy().into_owned())
}
