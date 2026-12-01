//! Panel flags on a window entry: the two that only became per-window with this change.

use super::*;

#[cfg(test)]
mod tests_group_panels {
    use crate::settings::WindowSession;

    fn window() -> WindowSession {
        WindowSession {
            label: "main".to_string(),
            root: Some("/p/one".to_string()),
            ..Default::default()
        }
    }

    #[test]
    fn an_entry_written_before_the_panels_existed_still_parses() {
        let back: WindowSession =
            serde_json::from_str(r#"{"label":"main","root":"/p/one"}"#).expect("parses");

        assert!(
            !back.terminal_open,
            "a missing flag is closed, not an error"
        );
        assert!(!back.disasm_open);
    }

    #[test]
    fn the_terminal_and_disassembly_panels_are_part_of_the_entry() {
        let session = WindowSession {
            terminal_open: true,
            disasm_open: true,
            ..window()
        };
        let text = serde_json::to_string(&session).expect("serializes");
        let back: WindowSession = serde_json::from_str(&text).expect("parses");

        assert!(back.terminal_open, "the terminal panel must come back open");
        assert!(back.disasm_open, "the assembly split must come back open");
    }
}
