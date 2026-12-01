//! The running instance's hand-off socket.
//!
//! On macOS `tauri-plugin-single-instance` binds `/tmp/<identifier-with-underscores>_si.sock` and
//! reads `cwd\0\0<argv joined by \0>`. Writing that frame ourselves lets the CLI hand a path to the
//! running app without starting a second process — or activating the user's window just to deliver
//! an argument. A failed write means no instance is listening, so the caller starts the app instead.

use std::io::{self, BufWriter, Write};
use std::path::{Path, PathBuf};

/// From `identifier` in `tauri.conf.json`, as the plugin derives its socket name.
#[cfg(target_os = "macos")]
pub const IDENTIFIER: &str = "land.jyz.quarry";

/// Deliver `args` to the socket, if an instance is listening.
#[cfg(target_os = "macos")]
pub fn notify_running(args: &[String]) -> io::Result<()> {
    let name = format!("{}_si.sock", IDENTIFIER.replace(['.', '-'], "_"));
    notify(&PathBuf::from("/tmp").join(name), args)
}

/// Write one plugin frame. Public so the hand-off can be tested against a fake listener.
#[cfg(unix)]
pub fn notify(socket: &Path, args: &[String]) -> io::Result<()> {
    use std::os::unix::net::UnixStream;
    let mut stream = UnixStream::connect(socket)?;
    let mut writer = BufWriter::new(&mut stream);
    let cwd = std::env::current_dir().unwrap_or_default();
    writer.write_all(cwd.to_string_lossy().as_bytes())?;
    writer.write_all(b"\0\0")?;
    writer.write_all(args.join("\0").as_bytes())?;
    writer.flush()
}

#[cfg(not(target_os = "macos"))]
pub fn notify_running(_args: &[String]) -> io::Result<()> {
    Err(io::Error::new(
        io::ErrorKind::Unsupported,
        "no instance socket on this platform",
    ))
}

#[cfg(not(unix))]
pub fn notify(_socket: &Path, _args: &[String]) -> io::Result<()> {
    Err(io::Error::new(
        io::ErrorKind::Unsupported,
        "no instance socket on this platform",
    ))
}
