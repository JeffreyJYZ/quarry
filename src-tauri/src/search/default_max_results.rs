#![allow(unused_imports)]

pub(crate) use crate::ignore;
pub(crate) use crate::types::{SearchMatch, SearchReport};
pub use regex::RegexBuilder;
pub use serde_json::Value;
pub use std::fs;
pub use std::path::{Path, PathBuf};
pub use std::time::Instant;

use super::*;

/// Default cap on returned matches.
pub const DEFAULT_MAX_RESULTS: u32 = 300;

#[derive(serde::Serialize)]
pub struct ReplaceReport {
    pub files_changed: u32,
    pub replacements: u32,
    pub errors: Vec<String>,
}

#[tauri::command]
pub async fn replace_project(
    root: String,
    query: String,
    replacement: String,
    case_sensitive: Option<bool>,
    fixed_strings: Option<bool>,
) -> Result<ReplaceReport, String> {
    let query = require_query(&query)?;
    if !Path::new(&root).is_dir() {
        return Err(format!("search root is not a directory: {root}"));
    }
    let case_sensitive = case_sensitive.unwrap_or(false);
    let fixed_strings = fixed_strings.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        replace(&root, &query, &replacement, case_sensitive, fixed_strings)
    })
    .await
    .map_err(|error| format!("replace task failed: {error}"))?
}

pub fn replace(
    root: &str,
    query: &str,
    replacement: &str,
    case_sensitive: bool,
    fixed_strings: bool,
) -> Result<ReplaceReport, String> {
    let root = absolute_root(root);
    let pattern = if fixed_strings {
        regex::escape(query)
    } else {
        query.to_string()
    };
    let re = RegexBuilder::new(&pattern)
        .case_insensitive(smart_case_insensitive(query, case_sensitive))
        .build()
        .map_err(|e| format!("invalid regular expression: {e}"))?;

    let mut files_changed = 0u32;
    let mut replacements = 0u32;
    let mut errors = Vec::new();
    // The same walk search uses, not a second list of names: hidden, gitignored, generated and
    // symlinked files never appear in the preview, so a replace must never write into them.
    let stop = Arc::new(AtomicBool::new(false));
    for entry in walker(&root, Arc::clone(&stop)) {
        let Ok(entry) = entry else {
            errors.push(format!("{}: cannot walk the project", root.display()));
            continue;
        };
        if !entry.file_type().is_some_and(|kind| kind.is_file()) {
            continue;
        }
        let path = entry.path();
        // The same containment the workspace commands enforce: a path that resolves outside every
        // open project is refused instead of read and rewritten.
        if let Err(error) = crate::workspace::contained(path) {
            errors.push(error);
            continue;
        }
        let bytes = match fs::read(path) {
            Ok(bytes) => bytes,
            Err(_) => continue,
        };
        if bytes.contains(&0) {
            continue;
        }
        let Ok(text) = String::from_utf8(bytes) else {
            continue;
        };
        let (new_text, count) = replace_text(&re, replacement, &text, fixed_strings);
        if count == 0 {
            continue;
        }
        // A sibling temp and a rename keep the source file whole when a write fails.
        match crate::atomic_write::replace(path, new_text.as_bytes()) {
            Ok(()) => {
                files_changed += 1;
                replacements += count;
            }
            Err(e) => errors.push(format!("{}: {e}", path.display())),
        }
    }
    Ok(ReplaceReport {
        files_changed,
        replacements,
        errors,
    })
}

#[tauri::command]
pub async fn cancel_search() -> Result<(), String> {
    cancel_active_search();
    Ok(())
}

#[tauri::command]
pub async fn search_project(
    root: String,
    query: String,
    max_results: Option<u32>,
    case_sensitive: Option<bool>,
    fixed_strings: Option<bool>,
) -> Result<SearchReport, String> {
    let query = require_query(&query)?;
    if !Path::new(&root).is_dir() {
        return Err(format!("search root is not a directory: {root}"));
    }

    let max_results = max_results.unwrap_or(DEFAULT_MAX_RESULTS);
    let case_sensitive = case_sensitive.unwrap_or(false);
    let fixed_strings = fixed_strings.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        search(&root, &query, max_results, case_sensitive, fixed_strings)
    })
    .await
    .map_err(|error| format!("search task failed: {error}"))?
}
