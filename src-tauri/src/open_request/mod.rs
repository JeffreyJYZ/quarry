//! Opening a path sent by the `quarry` CLI.
//!
//! The CLI launches a second app process with a small internal argv contract. On a cold start the
//! first process reads that argv after its windows are restored; when an app is already running the
//! single-instance plugin forwards the same argv to it instead. Both paths land in [`route`], which
//! queues the request for one window and never opens a second window for a project already open.
//!
//! The queue is drained by that window's own webview, after its session has finished restoring.

mod args;
mod queue;
mod route;
mod selection;
mod transport;

#[cfg(test)]
mod tests;
#[cfg(test)]
mod tests_transport;

pub use args::*;
pub use queue::*;
pub use route::*;
pub use selection::*;
pub use transport::*;
