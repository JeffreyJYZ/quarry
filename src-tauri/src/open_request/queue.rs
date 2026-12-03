//! Requests waiting for the webview that owns the chosen window.
//!
//! A webview mounts after its window is built, so emitting at launch would lose the request. The
//! backend keeps one queue per window label; the window drains its own after its session restores.

use super::OpenRequest;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{State, WebviewWindow};

#[derive(Default)]
pub struct OpenQueue(Mutex<HashMap<String, Vec<OpenRequest>>>);

impl OpenQueue {
    pub fn push(&self, label: &str, request: OpenRequest) {
        let mut guard = self.0.lock().unwrap_or_else(|error| error.into_inner());
        guard.entry(label.to_string()).or_default().push(request);
    }

    /// Take every request addressed to one window, leaving other windows' queues alone.
    pub fn take(&self, label: &str) -> Vec<OpenRequest> {
        let mut guard = self.0.lock().unwrap_or_else(|error| error.into_inner());
        guard.remove(label).unwrap_or_default()
    }
}

/// Drain only this webview's requests, once its session restore has finished.
#[tauri::command]
pub fn take_open_paths(window: WebviewWindow, queue: State<'_, OpenQueue>) -> Vec<OpenRequest> {
    queue.take(window.label())
}
