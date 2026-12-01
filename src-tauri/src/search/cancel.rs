#![allow(unused_imports)]

use super::*;

/// Claims the slot for a new run, returning the flag it must honour.
///
/// A run already holding the slot is stopped first, so a newer query ends the older one instead of
/// letting two searches compete for the same result list.
pub fn begin_search() -> Arc<AtomicBool> {
    cancel_active_search();
    let stop = Arc::new(AtomicBool::new(false));
    let mut slot = lock();
    *slot = Some(Arc::clone(&stop));
    stop
}

/// Releases the slot and reports whether this run was cancelled while it held it.
pub fn end_search(stop: &Arc<AtomicBool>) -> bool {
    let cancelled = stop.load(Ordering::SeqCst);
    let mut slot = lock();
    // A newer search may already own the slot: only clear it when this run still holds it.
    if slot
        .as_ref()
        .is_some_and(|current| Arc::ptr_eq(current, stop))
    {
        *slot = None;
    }
    cancelled
}

/// Stop the search that is still running, if any: a cancel, and every newer query.
pub fn cancel_active_search() {
    let stop = lock().take();
    if let Some(stop) = stop {
        stop.store(true, Ordering::SeqCst);
    }
}

/// True while any search holds the slot, which is what a test asserts after a cancel.
#[cfg(test)]
pub fn search_in_flight() -> bool {
    lock().is_some()
}

fn lock() -> std::sync::MutexGuard<'static, Option<Arc<AtomicBool>>> {
    static ACTIVE_STOP: std::sync::Mutex<Option<Arc<AtomicBool>>> = std::sync::Mutex::new(None);
    ACTIVE_STOP
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}
