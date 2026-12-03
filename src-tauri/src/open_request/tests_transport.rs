//! The hand-off is proven against a fake listener: no app launch, no window, no focus change.

#![cfg(unix)]

use super::{LINE_ARG, PATH_ARG, notify, parse_app_args};
use std::io::Read;
use std::os::unix::net::UnixListener;
use std::time::{SystemTime, UNIX_EPOCH};

fn socket() -> std::path::PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    std::env::temp_dir().join(format!("quarry-cli-{}-{nanos}.sock", std::process::id()))
}

#[test]
fn the_hand_off_frame_carries_the_request_to_the_listener() {
    let path = socket();
    let listener = UnixListener::bind(&path).unwrap();
    let args = vec![
        "quarry".to_string(),
        PATH_ARG.to_string(),
        "/work/main.cpp".to_string(),
        LINE_ARG.to_string(),
        "42".to_string(),
    ];
    let reader = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut text = String::new();
        stream.read_to_string(&mut text).unwrap();
        text
    });
    notify(&path, &args).unwrap();
    let frame = reader.join().unwrap();
    std::fs::remove_file(&path).unwrap();

    let (cwd, payload) = frame.split_once("\0\0").unwrap();
    assert_eq!(cwd, std::env::current_dir().unwrap().to_string_lossy());
    let received: Vec<String> = payload.split('\0').map(str::to_string).collect();
    let request = parse_app_args(&received).unwrap();
    assert_eq!(request.path, "/work/main.cpp");
    assert_eq!(request.line, Some(42));
}

#[test]
fn no_listener_is_a_miss_instead_of_a_launch() {
    let path = socket();
    assert!(notify(&path, &[]).is_err());
}
