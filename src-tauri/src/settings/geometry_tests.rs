//! Geometry: what a stored rectangle means, and when it must be ignored instead.

use super::*;

#[cfg(test)]
mod tests_group_geometry {
    use crate::settings::{WindowGeometry, lands_on_a_monitor};

    fn geometry(x: f64, y: f64, width: f64, height: f64) -> WindowGeometry {
        WindowGeometry {
            x,
            y,
            width,
            height,
            maximized: false,
        }
    }

    #[test]
    fn an_unmapped_window_restores_no_rectangle() {
        assert!(geometry(0.0, 0.0, 0.0, 0.0).restored().is_none());
        assert_eq!(
            geometry(5.0, 6.0, 1200.0, 800.0).restored(),
            Some((5.0, 6.0, 1200.0, 800.0))
        );
    }

    #[test]
    fn a_rectangle_that_lost_its_monitor_is_not_restored() {
        let monitors = [(0.0, 0.0, 1920.0, 1080.0)];
        let on_screen = geometry(100.0, 100.0, 1200.0, 800.0);
        // Where a display used to be, which is exactly what an unplugged monitor leaves behind.
        let off_screen = geometry(2400.0, 100.0, 1200.0, 800.0);

        assert!(lands_on_a_monitor(&on_screen, &monitors));
        assert!(
            !lands_on_a_monitor(&off_screen, &monitors),
            "a window on a monitor that is gone must fall back to the platform"
        );
    }

    #[test]
    fn a_window_barely_overlapping_a_monitor_still_counts_as_reachable() {
        // A window dragged to the very edge: a sliver is enough to grab, and refusing it would put
        // the window back where the platform wants it instead of where the user left it.
        let monitors = [(0.0, 0.0, 1920.0, 1080.0)];
        let edge = geometry(1830.0, 1040.0, 1200.0, 800.0);

        assert!(lands_on_a_monitor(&edge, &monitors));
    }

    #[test]
    fn geometry_round_trips_through_the_file_shape() {
        let stored = WindowGeometry {
            x: 24.0,
            y: 48.0,
            width: 1200.0,
            height: 800.0,
            maximized: true,
        };
        let text = serde_json::to_string(&stored).expect("serializes");
        let back: WindowGeometry = serde_json::from_str(&text).expect("parses");

        assert_eq!(back, stored);
        assert!(text.contains(r#""maximized":true"#));
    }
}
