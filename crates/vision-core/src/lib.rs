//! Fast wallpaper dominant-color & WCAG luminance extractor for My Worlds
//! and LiMusic-style dynamic accent tinting (`--accent-h/-s/-l`).

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rgb {
    pub r: u8,
    pub g: u8,
    pub b: u8,
}

pub fn relative_luminance(c: Rgb) -> f32 {
    let ch = |v: u8| {
        let s = v as f32 / 255.0;
        if s <= 0.03928 { s / 12.92 } else { ((s + 0.055) / 1.055).powf(2.4) }
    };
    0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b)
}

pub fn recommended_scrim(fg: Rgb, bg: Rgb) -> f32 {
    let l1 = relative_luminance(fg);
    let l2 = relative_luminance(bg);
    let ratio = (l1.max(l2) + 0.05) / (l1.min(l2) + 0.05);
    if ratio >= 7.0 {
        0.0
    } else if ratio >= 4.5 {
        0.18
    } else if ratio >= 3.0 {
        0.42
    } else {
        0.65
    }
}

/// Samples RGBA pixels and computes an average dominant color.
pub fn average_rgb_rgba(rgba: &[u8]) -> Rgb {
    let pixels = rgba.len() / 4;
    if pixels == 0 {
        return Rgb { r: 6, g: 3, b: 15 };
    }
    let mut sr = 0u64;
    let mut sg = 0u64;
    let mut sb = 0u64;
    let mut n = 0u64;
    let step = (pixels / 1024).max(1);
    for idx in (0..pixels).step_by(step) {
        let base = idx * 4;
        if rgba[base + 3] < 16 {
            continue;
        }
        sr += rgba[base] as u64;
        sg += rgba[base + 1] as u64;
        sb += rgba[base + 2] as u64;
        n += 1;
    }
    if n == 0 {
        return Rgb { r: 6, g: 3, b: 15 };
    }
    Rgb {
        r: (sr / n) as u8,
        g: (sg / n) as u8,
        b: (sb / n) as u8,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_dominant_average_and_scrim() {
        let rgba = [20, 40, 200, 255, 40, 60, 220, 255];
        let avg = average_rgb_rgba(&rgba);
        assert_eq!(avg, Rgb { r: 30, g: 50, b: 210 });
        assert_eq!(recommended_scrim(Rgb { r: 255, g: 255, b: 255 }, Rgb { r: 0, g: 0, b: 0 }), 0.0);
    }
}
