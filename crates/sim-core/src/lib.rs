//! Fixed-timestep curl-like flow-field particle simulator writing compact
//! `[x, y, vx, vy]` floats for WebGL2 instanced sprites or Canvas2D fallback.

pub struct ParticleField {
    /// Interleaved [x, y, vx, vy] in normalized [0..1] viewport space.
    state: Vec<f32>,
    count: usize,
    time: f32,
}

impl ParticleField {
    pub fn new(count: usize, seed: u64) -> Self {
        let n = count.clamp(1, 4_096);
        let mut s = if seed == 0 { 0xA5A5_1234_5678_9ABCu64 } else { seed };
        let mut rand01 = || -> f32 {
            s ^= s << 13;
            s ^= s >> 7;
            s ^= s << 17;
            (s as u32) as f32 / (u32::MAX as f32)
        };
        let mut state = Vec::with_capacity(n * 4);
        for _ in 0..n {
            state.push(rand01());
            state.push(rand01());
            state.push(0.0);
            state.push(0.0);
        }
        Self { state, count: n, time: 0.0 }
    }

    pub fn step(&mut self, dt_sec: f32, flow_strength: f32) -> &[f32] {
        let dt = if dt_sec.is_finite() { dt_sec.clamp(0.0, 0.05) } else { 0.0 };
        let strength = if flow_strength.is_finite() { flow_strength.clamp(0.0, 2.0) } else { 0.5 };
        self.time += dt;
        let t = self.time * 0.35;
        for i in 0..self.count {
            let base = i * 4;
            let mut x = self.state[base];
            let mut y = self.state[base + 1];
            let angle = (x * 6.283_185 + t).sin() * 1.4 + (y * 6.283_185 - t * 0.7).cos() * 1.4;
            let vx = angle.cos() * 0.04 * strength;
            let vy = (angle.sin() * 0.03 + 0.02) * strength;
            x = (x + vx * dt).rem_euclid(1.0);
            y = (y + vy * dt).rem_euclid(1.0);
            self.state[base] = x;
            self.state[base + 1] = y;
            self.state[base + 2] = vx;
            self.state[base + 3] = vy;
        }
        &self.state
    }

    pub fn count(&self) -> usize {
        self.count
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn particles_stay_normalized_and_finite() {
        let mut field = ParticleField::new(128, 7);
        let count = field.count();
        for _ in 0..10 {
            let out = field.step(0.016, 1.0);
            assert_eq!(out.len(), count * 4);
            assert!(out.iter().all(|v| v.is_finite()));
            for i in 0..count {
                assert!((0.0..=1.0).contains(&out[i * 4]));
                assert!((0.0..=1.0).contains(&out[i * 4 + 1]));
            }
        }
    }
}
