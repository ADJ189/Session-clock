//! Zero-allocation procedural ambient audio DSP engine for Aurihour.
//! Designed for AudioWorklet 128-sample blocks with raw linear-memory pointers
//! (`render(frames) -> *const f32`) and deterministic seeding.

pub const MAX_BLOCK_FRAMES: usize = 512;

pub struct AmbientSynth {
    sample_rate: f32,
    rng_state: u64,
    // Pink/brown noise filter state
    b0: f32,
    b1: f32,
    b2: f32,
    brown: f32,
    // Simple stereo delay-line room ambience (fixed, zero heap alloc)
    delay_l: [f32; 2048],
    delay_r: [f32; 2048],
    delay_pos: usize,
    // Parameters (0.0..=1.0)
    rain_gain: f32,
    wind_gain: f32,
    master_gain: f32,
    last_energy: f32,
    out_buf: [f32; MAX_BLOCK_FRAMES * 2],
}

impl AmbientSynth {
    pub fn new(sample_rate: f32, seed: u64) -> Self {
        Self {
            sample_rate: if sample_rate.is_finite() && sample_rate >= 8_000.0 {
                sample_rate
            } else {
                48_000.0
            },
            rng_state: if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed },
            b0: 0.0,
            b1: 0.0,
            b2: 0.0,
            brown: 0.0,
            delay_l: [0.0; 2048],
            delay_r: [0.0; 2048],
            delay_pos: 0,
            rain_gain: 0.45,
            wind_gain: 0.2,
            master_gain: 0.7,
            last_energy: 0.0,
            out_buf: [0.0; MAX_BLOCK_FRAMES * 2],
        }
    }

    pub fn set_param(&mut self, id: u32, raw_value: f32) {
        let v = if raw_value.is_finite() {
            raw_value.clamp(0.0, 1.0)
        } else {
            return;
        };
        match id {
            0 => self.master_gain = v,
            1 => self.rain_gain = v,
            2 => self.wind_gain = v,
            _ => {}
        }
    }

    pub fn sample_rate(&self) -> f32 {
        self.sample_rate
    }

    pub fn last_energy(&self) -> f32 {
        self.last_energy
    }

    #[inline]
    fn next_white(&mut self) -> f32 {
        let mut x = self.rng_state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.rng_state = x;
        ((x as u32) as f32 / (u32::MAX as f32)) * 2.0 - 1.0
    }

    #[inline]
    fn soft_limit(x: f32) -> f32 {
        if !x.is_finite() {
            return 0.0;
        }
        x.tanh()
    }

    /// Renders interleaved stereo `[L0, R0, L1, R1, ...]` with zero allocations.
    pub fn render_interleaved(&mut self, frames: usize) -> &[f32] {
        let count = frames.min(MAX_BLOCK_FRAMES);
        let mut energy_acc = 0.0f32;
        for i in 0..count {
            let w = self.next_white();
            // Paul Kellet refined pink noise approximation (rain texture)
            self.b0 = 0.997_65 * self.b0 + w * 0.099_046_0;
            self.b1 = 0.963_00 * self.b1 + w * 0.296_516_4;
            self.b2 = 0.570_00 * self.b2 + w * 1.052_691_3;
            let pink = (self.b0 + self.b1 + self.b2 + w * 0.1848) * 0.18;

            // Brown noise (wind/room tone)
            self.brown = (self.brown + 0.02 * w) / 1.02;
            let wind = self.brown * 2.4;

            let dry = pink * self.rain_gain + wind * self.wind_gain;
            let tap_l = (self.delay_pos + 2048 - 731) & 2047;
            let tap_r = (self.delay_pos + 2048 - 1103) & 2047;
            let rev_l = self.delay_l[tap_l] * 0.32;
            let rev_r = self.delay_r[tap_r] * 0.32;

            self.delay_l[self.delay_pos] = dry + rev_r * 0.45;
            self.delay_r[self.delay_pos] = dry * 0.94 + rev_l * 0.45;
            self.delay_pos = (self.delay_pos + 1) & 2047;

            let out_l = Self::soft_limit((dry + rev_l) * self.master_gain);
            let out_r = Self::soft_limit((dry + rev_r) * self.master_gain);
            self.out_buf[i * 2] = out_l;
            self.out_buf[i * 2 + 1] = out_r;
            energy_acc += 0.5 * (out_l * out_l + out_r * out_r);
        }
        self.last_energy = if count > 0 {
            (energy_acc / count as f32).sqrt().clamp(0.0, 1.0)
        } else {
            0.0
        };
        &self.out_buf[..count * 2]
    }
}

static mut GLOBAL_SYNTH: Option<AmbientSynth> = None;

#[no_mangle]
pub extern "C" fn init_synth(sample_rate: f32, seed: u32) {
    unsafe {
        core::ptr::write(core::ptr::addr_of_mut!(GLOBAL_SYNTH), Some(AmbientSynth::new(sample_rate, seed as u64)));
    }
}

#[no_mangle]
pub extern "C" fn set_param(id: u32, value: f32) {
    unsafe {
        let slot = core::ptr::addr_of_mut!(GLOBAL_SYNTH);
        if let Some(synth) = (*slot).as_mut() {
            synth.set_param(id, value);
        }
    }
}

#[no_mangle]
pub extern "C" fn render(frames: usize) -> *const f32 {
    unsafe {
        let slot = core::ptr::addr_of_mut!(GLOBAL_SYNTH);
        if let Some(synth) = (*slot).as_mut() {
            return synth.render_interleaved(frames).as_ptr();
        }
        core::ptr::null()
    }
}

#[no_mangle]
pub extern "C" fn get_energy() -> f32 {
    unsafe {
        let slot = core::ptr::addr_of!(GLOBAL_SYNTH);
        (*slot).as_ref().map_or(0.0, AmbientSynth::last_energy)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_bounded_finite_stereo_block() {
        let mut s = AmbientSynth::new(48_000.0, 42);
        s.set_param(0, 0.8);
        s.set_param(1, 0.7);
        s.set_param(2, 0.4);
        let block = s.render_interleaved(128);
        assert_eq!(block.len(), 256);
        assert!(block.iter().all(|v| v.is_finite() && v.abs() <= 1.0));
        assert!(s.last_energy() > 0.0);
    }

    #[test]
    fn rejects_non_finite_params() {
        let mut s = AmbientSynth::new(f32::NAN, 0);
        assert_eq!(s.sample_rate(), 48_000.0);
        s.set_param(0, f32::INFINITY);
        let block = s.render_interleaved(64);
        assert!(block.iter().all(|v| v.is_finite()));
    }
}
