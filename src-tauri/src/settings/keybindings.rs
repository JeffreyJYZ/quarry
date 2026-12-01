//! Reading the user's keybindings without letting one bad entry cost the others.
//!
//! The block is a flat object of command name to chord string. A value that is not a string, or is
//! not a chord this build recognises, is dropped here; the command it named then answers to its
//! documented chord, which is the same result as never having been rebound.

use super::*;

/// A chord: one or more modifiers and exactly one key, in a spelling the frontend also accepts.
///
/// This is a shape check only. Whether the chord belongs to macOS or to another command is the
/// frontend's decision, because only it knows the sheet's rows.
pub(crate) fn is_chord_text(text: &str) -> bool {
    let mut key: Option<&str> = None;
    let mut parts = 0;
    for part in text.split('+') {
        let part = part.trim();
        if part.is_empty() {
            return false;
        }
        parts += 1;
        if matches!(part, "Cmd" | "Ctrl" | "Alt" | "Shift") {
            continue;
        }
        if key.is_some() {
            return false;
        }
        key = Some(part);
    }
    key.is_some() && parts > 0
}

/// Keep only the entries that are a chord string, so a malformed block degrades to defaults.
pub fn deserialize_keybindings<'de, D>(
    deserializer: D,
) -> Result<serde_json::Map<String, serde_json::Value>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = serde_json::Value::deserialize(deserializer).unwrap_or(serde_json::Value::Null);
    let Some(object) = value.as_object() else {
        return Ok(serde_json::Map::new());
    };
    let mut kept = serde_json::Map::new();
    for (action, binding) in object {
        let Some(text) = binding.as_str() else {
            continue;
        };
        if !is_chord_text(text) {
            continue;
        }
        kept.insert(action.clone(), binding.clone());
    }
    Ok(kept)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_chord_needs_one_key_and_at_most_one_of_them() {
        assert!(is_chord_text("Cmd+Alt+L"));
        assert!(is_chord_text("F9"));
        assert!(!is_chord_text("Cmd+Alt"));
        assert!(!is_chord_text("Cmd+A+B"));
        assert!(!is_chord_text("Cmd++L"));
        assert!(!is_chord_text(""));
    }

    #[test]
    fn a_malformed_entry_is_dropped_and_the_rest_survives() {
        let settings: Settings = serde_json::from_str(
            r#"{
                "lastRoot": null,
                "activeFile": null,
                "keybindings": { "Format active file": "Cmd+Alt+F", "Broken": 7, "Nope": "" }
            }"#,
        )
        .expect("the file parses");
        assert_eq!(
            settings.keybindings.get("Format active file"),
            Some(&serde_json::json!("Cmd+Alt+F"))
        );
        assert_eq!(settings.keybindings.len(), 1);
    }

    #[test]
    fn a_file_with_no_block_keeps_the_rest_of_its_settings() {
        let settings: Settings =
            serde_json::from_str(r#"{ "lastRoot": "/tmp/p", "activeFile": null }"#)
                .expect("the file parses");
        assert!(settings.keybindings.is_empty());
        assert_eq!(settings.last_root.as_deref(), Some("/tmp/p"));
    }

    #[test]
    fn a_malformed_block_costs_only_the_bindings() {
        let settings: Settings = serde_json::from_str(
            r#"{
                "lastRoot": "/tmp/p",
                "activeFile": null,
                "keybindings": { "Nope": "" },
                "preferences": { "editorFontSize": 18.0 }
            }"#,
        )
        .expect("a bad keybindings block cannot fail the whole file");
        assert!(settings.keybindings.is_empty());
        assert_eq!(settings.preferences.editor_font_size, 18.0);
        assert_eq!(settings.last_root.as_deref(), Some("/tmp/p"));
    }
}
