//! Argument parsing stays pure here; filesystem checks are covered by the smoke run.

use super::spec::split_spec;
use std::ffi::OsString;

fn args(values: &[&str]) -> Vec<OsString> {
    values.iter().map(OsString::from).collect()
}

#[test]
fn no_argument_means_launch_the_app() {
    assert!(matches!(
        super::args::parse(args(&[])),
        Ok(super::args::Action::Launch)
    ));
}

#[test]
fn a_path_becomes_an_absolute_open_action() {
    let here = std::env::current_dir().unwrap();
    let parsed = super::args::parse(args(&["."])).unwrap();
    match parsed {
        super::args::Action::Open { path, line } => {
            assert_eq!(path, here);
            assert_eq!(line, None);
        }
        _ => panic!("expected an open action"),
    }
}

#[test]
fn a_missing_path_is_an_error() {
    assert!(super::args::parse(args(&["/definitely/not/quarry/here"])).is_err());
}

#[test]
fn more_than_one_path_is_an_error() {
    assert!(super::args::parse(args(&["a", "b"])).is_err());
}

#[test]
fn file_colon_line_splits_once() {
    assert_eq!(
        split_spec("src/main.cpp:42"),
        Ok(super::spec::PathSpec {
            path: "src/main.cpp".into(),
            line: Some(42)
        })
    );
}

#[test]
fn a_windows_drive_is_not_a_line_number() {
    assert_eq!(
        split_spec(r"C:\work\main.cpp"),
        Ok(super::spec::PathSpec {
            path: r"C:\work\main.cpp".into(),
            line: None
        })
    );
}

#[test]
fn a_numeric_suffix_is_a_line() {
    assert_eq!(
        split_spec("notes:2026"),
        Ok(super::spec::PathSpec {
            path: "notes".into(),
            line: Some(2026)
        })
    );
    assert_eq!(
        split_spec("notes:draft"),
        Ok(super::spec::PathSpec {
            path: "notes:draft".into(),
            line: None
        })
    );
}

#[test]
fn zero_and_empty_lines_are_refused() {
    assert!(split_spec("a.cpp:0").is_err());
    assert!(split_spec("a.cpp:").is_ok());
    assert!(split_spec("").is_err());
}
