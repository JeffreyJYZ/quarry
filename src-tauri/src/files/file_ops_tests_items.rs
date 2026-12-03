#![allow(unused_imports)]

/// Directories that are never descended into (shared with the rest of the crate).
pub(crate) use crate::ignore;
pub use std::fs;
pub use std::path::{Path, PathBuf};

use super::*;

#[cfg(test)]
pub mod file_ops_tests {
    use super::*;
    use std::env;
    use std::fs;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};

    static COUNTER: AtomicU64 = AtomicU64::new(0);

    struct Fixture {
        path: PathBuf,
    }

    impl Fixture {
        fn new(label: &str) -> Self {
            let unique = COUNTER.fetch_add(1, Ordering::Relaxed);
            let path = env::temp_dir().join(format!(
                "quarry-fileops-{label}-{}-{unique}",
                std::process::id()
            ));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).expect("create fixture directory");
            Self { path }
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }

    #[test]
    fn separator_in_name_is_refused() {
        let fixture = Fixture::new("sep");
        let root = fixture.path.to_string_lossy().into_owned();
        let err = create_file(root.clone(), root.clone(), "a/b".to_string()).unwrap_err();
        assert!(err.contains("path separator"), "{err}");
    }

    #[test]
    fn path_outside_root_is_refused() {
        let fixture = Fixture::new("outside");
        let root = fixture.path.to_string_lossy().into_owned();
        let outside = env::temp_dir().join("elsewhere.txt");
        let err = delete_path(root.clone(), outside.to_string_lossy().into_owned()).unwrap_err();
        assert_eq!(err, "path is outside the project root");
    }

    #[test]
    fn existing_target_is_refused() {
        let fixture = Fixture::new("exists");
        let root = fixture.path.to_string_lossy().into_owned();
        fs::write(fixture.path.join("x.txt"), b"").unwrap();
        let err = create_file(root.clone(), root.clone(), "x.txt".to_string()).unwrap_err();
        assert!(err.contains("already exists"), "{err}");
    }

    #[test]
    fn create_rename_delete_round_trip() {
        let fixture = Fixture::new("roundtrip");
        let root = fixture.path.to_string_lossy().into_owned();
        let created = create_file(root.clone(), root.clone(), "a.txt".to_string()).unwrap();
        assert!(PathBuf::from(&created).exists());
        let renamed = rename_path(root.clone(), created.clone(), "b.txt".to_string()).unwrap();
        assert!(!PathBuf::from(&created).exists());
        assert!(PathBuf::from(&renamed).exists());
        delete_path(root.clone(), renamed.clone()).unwrap();
        assert!(!PathBuf::from(&renamed).exists());
    }

    #[test]
    fn case_only_rename_changes_the_name_on_disk_and_in_the_listing() {
        let fixture = Fixture::new("caseonly");
        let root = fixture.path.to_string_lossy().into_owned();
        fs::write(fixture.path.join("readme.md"), b"case-only rename").unwrap();
        let old = fixture
            .path
            .join("readme.md")
            .to_string_lossy()
            .into_owned();

        let renamed = rename_path(root.clone(), old, "README.md".to_string()).unwrap();
        assert!(renamed.ends_with("README.md"), "{renamed}");

        // The Explorer row comes from a fresh directory read, so the name on disk is the name shown.
        let entries = crate::workspace::list_dir(root).unwrap();
        let names: Vec<&str> = entries.iter().map(|entry| entry.name.as_str()).collect();
        assert!(names.contains(&"README.md"), "{names:?}");
        assert!(!names.contains(&"readme.md"), "{names:?}");
        assert_eq!(
            fs::read_to_string(fixture.path.join("README.md")).unwrap(),
            "case-only rename"
        );
    }

    #[test]
    fn rename_to_a_different_existing_file_is_still_refused() {
        let fixture = Fixture::new("renameexists");
        let root = fixture.path.to_string_lossy().into_owned();
        fs::write(fixture.path.join("a.txt"), b"a").unwrap();
        fs::write(fixture.path.join("b.txt"), b"b").unwrap();
        let old = fixture.path.join("a.txt").to_string_lossy().into_owned();

        let err = rename_path(root.clone(), old, "b.txt".to_string()).unwrap_err();
        assert!(err.contains("already exists"), "{err}");
        assert_eq!(fs::read_to_string(fixture.path.join("a.txt")).unwrap(), "a");
        assert_eq!(fs::read_to_string(fixture.path.join("b.txt")).unwrap(), "b");
    }

    #[test]
    fn deleting_missing_is_refused() {
        let fixture = Fixture::new("missing");
        let root = fixture.path.to_string_lossy().into_owned();
        let target = fixture.path.join("nope.txt");
        let err = delete_path(root, target.to_string_lossy().into_owned()).unwrap_err();
        assert!(err.contains("does not exist"), "{err}");
    }

    #[test]
    fn deleting_root_is_refused() {
        let fixture = Fixture::new("rootdel");
        let root = fixture.path.to_string_lossy().into_owned();
        let err = delete_path(root.clone(), root).unwrap_err();
        assert_eq!(err, "cannot delete the project root");
    }

    #[test]
    fn a_file_moves_into_a_directory() {
        let fixture = Fixture::new("move");
        let root = fixture.path.to_string_lossy().into_owned();
        fs::create_dir(fixture.path.join("dest")).unwrap();
        fs::write(fixture.path.join("a.txt"), b"hello\n").unwrap();
        let source = fixture.path.join("a.txt").to_string_lossy().into_owned();
        let dest = fixture.path.join("dest").to_string_lossy().into_owned();
        let moved = move_path(root, source.clone(), dest.clone()).unwrap();
        assert_eq!(PathBuf::from(&moved), fixture.path.join("dest/a.txt"));
        assert!(!PathBuf::from(source).exists());
        assert_eq!(fs::read_to_string(&moved).unwrap(), "hello\n");
    }

    #[test]
    fn a_folder_cannot_move_into_itself_or_its_descendant() {
        let fixture = Fixture::new("recursive");
        let root = fixture.path.to_string_lossy().into_owned();
        fs::create_dir_all(fixture.path.join("outer/inner")).unwrap();
        let outer = fixture.path.join("outer").to_string_lossy().into_owned();
        let inner = fixture
            .path
            .join("outer/inner")
            .to_string_lossy()
            .into_owned();
        assert_eq!(
            move_path(root.clone(), outer.clone(), outer.clone()).unwrap_err(),
            "cannot move a folder into itself or its descendant"
        );
        assert_eq!(
            move_path(root, outer, inner).unwrap_err(),
            "cannot move a folder into itself or its descendant"
        );
    }

    #[test]
    fn a_move_never_overwrites_an_existing_entry() {
        let fixture = Fixture::new("collision");
        let root = fixture.path.to_string_lossy().into_owned();
        fs::create_dir(fixture.path.join("dest")).unwrap();
        fs::write(fixture.path.join("a.txt"), b"source\n").unwrap();
        fs::write(fixture.path.join("dest/a.txt"), b"keep\n").unwrap();
        let source = fixture.path.join("a.txt").to_string_lossy().into_owned();
        let dest = fixture.path.join("dest").to_string_lossy().into_owned();
        let err = move_path(root, source, dest).unwrap_err();
        assert!(err.contains("already exists"), "{err}");
        assert_eq!(
            fs::read_to_string(fixture.path.join("dest/a.txt")).unwrap(),
            "keep\n"
        );
    }
}
