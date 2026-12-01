//! Pins the menu rows a runtime test here cannot see.
//!
//! The menu itself needs a running app, so these read the source the way the frontend's
//! `shortcuts.test.ts` does: the row's id, its accelerator, and the fact that it is handled in Rust
//! rather than forwarded are three facts no runtime test can reach. The Window menu is the same
//! shape of fact: which submenu id AppKit is handed, and that no row takes `Cmd+`` back from it.

/// The menu source, read where cargo runs the test.
fn source(file: &str) -> String {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("src/menu")
        .join(file);
    std::fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("cannot read {}: {error}", path.display()))
}

#[test]
fn the_file_menu_declares_new_window_with_its_chord() {
    let menu = source("mod.rs");

    let row = menu
        .split("with_id(\"new-window\"")
        .nth(1)
        .expect("the File menu should declare a new-window row")
        .split(".build(app)?")
        .next()
        .expect("the row should be built");

    assert!(
        row.contains("CmdOrCtrl+Shift+N"),
        "New Window should answer to CmdOrCtrl+Shift+N"
    );
    assert!(
        menu.contains(".item(&new_window)"),
        "the row should be added to a submenu, not merely built"
    );
}

/// The Window submenu, from its builder to its build call, with its prose dropped.
fn window_submenu(menu: &str) -> String {
    menu.split("let window_sub = ")
        .nth(1)
        .and_then(|block| block.split(".build()?").next())
        .expect("the menu should declare a window_sub submenu")
        .lines()
        .filter(|line| !line.trim_start().starts_with("//"))
        .collect::<Vec<_>>()
        .join("\n")
}

#[test]
fn the_window_submenu_is_the_one_appkit_owns() {
    // AppKit cycles an app's windows only through the menu it was handed as `NSApp.windowsMenu`,
    // and Tauri hands it the submenu whose id is `WINDOW_SUBMENU_ID`. A generated id leaves the
    // app with no Window menu at all, so the system has nothing to cycle.
    let menu = source("mod.rs");
    let window = window_submenu(&menu);

    assert!(
        window.contains("tauri::menu::WINDOW_SUBMENU_ID"),
        "the Window submenu should carry the id Tauri registers with AppKit"
    );
    assert!(
        window.contains("with_id"),
        "a submenu built with `new` gets a generated id, which AppKit never sees"
    );
}

#[test]
fn the_window_submenu_carries_the_standard_window_rows() {
    let menu = source("mod.rs");
    let window = window_submenu(&menu);

    for row in [
        "PredefinedMenuItem::minimize",
        "PredefinedMenuItem::maximize",
        "PredefinedMenuItem::bring_all_to_front",
    ] {
        assert!(
            menu.contains(row),
            "the Window menu should declare {row}, which is the crate's standard window row"
        );
    }

    for item in ["&minimize", "&zoom", "&bring_all_to_front"] {
        assert!(
            window.contains(item),
            "{item} should be added to the Window menu"
        );
    }
}

#[test]
fn no_menu_row_claims_the_system_window_cycle_chord() {
    // `Cmd+`` cycles an app's windows because AppKit owns the chord. A row wearing it would take
    // the chord back for the webview and reproduce the bug this plan removed.
    let menu = source("mod.rs");

    for rest in menu.split(".accelerator(\"").skip(1) {
        let accelerator = rest.split('"').next().unwrap_or_default();
        assert!(
            !accelerator.contains('`'),
            "{accelerator} claims the backtick chord, which belongs to AppKit"
        );
    }
}

#[test]
fn new_window_is_handled_in_rust_and_not_forwarded() {
    let events = source("events.rs");

    assert!(
        events.contains("id == \"new-window\""),
        "the row should be matched in the event handler"
    );
    assert!(
        events.contains("windows::open_window"),
        "the handler should create the window itself"
    );

    // A forwarded id would travel to whichever webview holds focus, which is exactly what window
    // creation must survive; the id must not appear in the forwarded table.
    let forwarded = events
        .split("const FORWARDED")
        .nth(1)
        .and_then(|rest| rest.split(']').next())
        .expect("the forwarded table should exist");
    assert!(
        !forwarded.contains("\"new-window\""),
        "new-window must not be forwarded to the frontend"
    );
}
