//! Window labels, kept pure so uniqueness is testable without a GUI.
//!
//! Tauri keys every window by its label and refuses a second one with the same name, so a new
//! window's label must be picked against the labels that are alive at that moment. The numbering is
//! a scan for the first free index rather than a counter: a closed window's number becomes free
//! again, and a counter would keep climbing and never reuse it.
//!
//! The conf's window carries [`super::MAIN_LABEL`], and a legacy single-window file's entry takes the
//! same label so the reopen path adopts that window instead of opening a second one.

/// The label for the next window, given the ones already alive.
///
/// Starts at `window-2`, because `main` is window one, and returns the first index whose label is
/// not taken. A gap left by a closed window is filled first, so labels stay small.
pub fn next_label(live: &[String]) -> String {
    let mut index = 2;
    loop {
        let candidate = format!("window-{index}");
        if !live.iter().any(|label| label == &candidate) {
            return candidate;
        }
        index += 1;
    }
}
