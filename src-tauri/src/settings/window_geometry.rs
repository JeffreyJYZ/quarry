#![allow(unused_imports)]

pub use serde::{Deserialize, Serialize};
pub use std::fs;
pub use std::path::PathBuf;
pub use tauri::{AppHandle, Manager};

/// Where a window was on screen, in logical pixels so a second display keeps its meaning.
///
/// Physical pixels would restore the right size on the same monitor and the wrong one on a display
/// with a different scale factor, which is exactly the case a reboot or a dock/undock hits.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct WindowGeometry {
    #[serde(default)]
    pub x: f64,
    #[serde(default)]
    pub y: f64,
    #[serde(default)]
    pub width: f64,
    #[serde(default)]
    pub height: f64,
    #[serde(default)]
    pub maximized: bool,
}

impl WindowGeometry {
    /// The rectangle a stored one means, or `None` when it cannot describe an open window.
    ///
    /// A window that was never mapped reports a zero size, and a maximised one reports the screen it
    /// filled; storing either as a normal window would come back too small or too large.
    pub fn restored(&self) -> Option<(f64, f64, f64, f64)> {
        if self.width <= 0.0 || self.height <= 0.0 {
            return None;
        }
        Some((self.x, self.y, self.width, self.height))
    }
}

/// Whether a stored rectangle still lands on a monitor that exists now.
///
/// A window dragged to a second display and reopened after it was unplugged would otherwise open
/// off-screen with no way to reach it, so the platform places it instead when this says no.
pub fn lands_on_a_monitor(geometry: &WindowGeometry, monitors: &[(f64, f64, f64, f64)]) -> bool {
    /// How much of the window must stay reachable for the entry to count as visible.
    const VISIBLE_W: f64 = 80.0;
    const VISIBLE_H: f64 = 40.0;
    monitors.iter().any(|(mx, my, mw, mh)| {
        let overlap_w = (geometry.x + geometry.width).min(mx + mw) - geometry.x.max(*mx);
        let overlap_h = (geometry.y + geometry.height).min(my + mh) - geometry.y.max(*my);
        overlap_w >= VISIBLE_W && overlap_h >= VISIBLE_H
    })
}
