#![allow(unused_imports)]

//! Which windows hold each language-server session.
//!
//! Sessions are keyed by `{kind}::{root}`, so two windows on the same project share one server —
//! which is what the memory cost of a second clangd argues for. The map alone cannot say who is
//! using it, so closing either window stopped a server the other one was still reading, and that
//! window lost hover, definitions and diagnostics with no message.
//!
//! This is the reference count by window label: the session stops when the *last* holder releases
//! it, and a window that never claimed a key cannot stop it.

use super::*;

/// How many windows hold each session key, and which.
///
/// A window claims the key when it starts or joins the session and releases it when its shell goes
/// away. Claiming twice from one window is one reference, because a reload re-runs the same start.
#[derive(Default)]
pub struct Owners {
    holders: Mutex<HashMap<String, Vec<String>>>,
}

impl Owners {
    /// Record `owner` as a holder of `key`, and answer how many windows hold it now.
    pub fn claim(&self, key: &str, owner: &str) -> usize {
        let mut holders = lock(&self.holders);
        let entry = holders.entry(key.to_string()).or_default();
        if !entry.iter().any(|held| held == owner) {
            entry.push(owner.to_string());
        }
        entry.len()
    }

    /// Drop `owner` from `key`.
    ///
    /// `None` means that window never held it, so nothing changed. `Some(0)` means it was the last
    /// holder and the session has to stop; any other count leaves the server running.
    pub fn release(&self, key: &str, owner: &str) -> Option<usize> {
        let mut holders = lock(&self.holders);
        let entry = holders.get_mut(key)?;
        let before = entry.len();
        entry.retain(|held| held != owner);
        if entry.len() == before {
            return None;
        }
        let remaining = entry.len();
        if remaining == 0 {
            holders.remove(key);
        }
        Some(remaining)
    }

    /// How many windows hold `key`.
    #[cfg(test)]
    pub fn count(&self, key: &str) -> usize {
        lock(&self.holders)
            .get(key)
            .map(|entry| entry.len())
            .unwrap_or(0)
    }

    /// The holders of `key`, in the order they claimed it. For messages and tests.
    #[cfg(test)]
    pub fn holders(&self, key: &str) -> Vec<String> {
        lock(&self.holders).get(key).cloned().unwrap_or_default()
    }

    /// Forget every holder; used on exit, where the sessions themselves are drained.
    pub fn clear(&self) {
        lock(&self.holders).clear();
    }
}
