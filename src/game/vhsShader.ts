import * as THREE from 'three';

/**
 * 1990s Hi8 VHS Camcorder Post-Processing Shader
 * Features:
 * - Analog horizontal chroma shift & YIQ-style color bleed
 * - Subtle CRT scanlines & lens barrel vignette
 * - Animated tape grain & luma noise
 * - Periodic rolling VHS tracking distortion bar + surge glitch spikes
 * - Authentic Sony Handycam NightShot IR green phosphor mode
 */
export const VHSShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uGlitch: { value: 0.0 },
    uNightVision: { value: 0.0 },
    uZoom: { value: 1.0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
  },

  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGlitch;
    uniform float uNightVision;
    uniform float uZoom;
    uniform vec2 uResolution;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float noise1D(float x) {
      float i = floor(x);
      float f = fract(x);
      float u = f * f * (3.0 - 2.0 * f);
      return mix(hash12(vec2(i, 1.0)), hash12(vec2(i + 1.0, 1.0)), u);
    }

    // Subtle camcorder lens curvature
    vec2 barrelDistort(vec2 uv, float amt) {
      vec2 cc = uv - 0.5;
      float dist2 = dot(cc, cc);
      return uv + cc * dist2 * amt;
    }

    void main() {
      vec2 uv = barrelDistort(vUv, 0.065);

      // Black border outside barrel curve
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }

      // Rolling VHS tracking bar (slow drift down screen)
      float trackPos = fract(uTime * 0.075);
      float trackDist = abs(uv.y - trackPos);
      float trackBand = smoothstep(0.055 + uGlitch * 0.08, 0.0, trackDist);

      // Horizontal analog tape jitter (stronger in tracking band and during glitches)
      float lineJitter = (noise1D(uv.y * 140.0 + uTime * 28.0) - 0.5) * 0.0014;
      float trackingWave = sin(uv.y * 95.0 + uTime * 22.0) * 0.0045 * trackBand;
      float glitchTear = (noise1D(floor(uv.y * 28.0) + floor(uTime * 18.0)) - 0.5) * 0.032 * uGlitch;

      // Bottom-of-frame VHS head-switching noise strip
      float headSwitch = smoothstep(0.038, 0.0, uv.y);
      float headJitter = (hash12(vec2(floor(uv.y * 240.0), floor(uTime * 30.0))) - 0.5) * 0.025 * headSwitch;

      vec2 sampleUv = uv;
      sampleUv.x = clamp(sampleUv.x + lineJitter + trackingWave + glitchTear + headJitter, 0.001, 0.999);

      // Chromatic aberration & analog VHS color bleed (R/B horizontal smear)
      float chromaOffset = 0.0022 + trackBand * 0.004 + uGlitch * 0.0085 + (uZoom - 1.0) * 0.0006;
      float r = texture2D(tDiffuse, vec2(clamp(sampleUv.x + chromaOffset, 0.0, 1.0), sampleUv.y)).r;
      float g = texture2D(tDiffuse, sampleUv).g;
      float b = texture2D(tDiffuse, vec2(clamp(sampleUv.x - chromaOffset * 1.15, 0.0, 1.0), sampleUv.y)).b;

      // Slight horizontal VHS soft chroma smear
      vec3 smear = texture2D(tDiffuse, vec2(clamp(sampleUv.x - chromaOffset * 2.4, 0.0, 1.0), sampleUv.y)).rgb;
      vec3 color = vec3(r, g, b);
      color = mix(color, smear, 0.14);

      // Slight Hi8 warm-green magnetic tape cast & lifted dark blacks
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color = mix(vec3(luma), color, 0.86); // subtly desaturated analog tape
      color = color * vec3(0.98, 1.01, 0.96) + vec3(0.007, 0.009, 0.011);

      // NightShot IR green phosphor mode
      if (uNightVision > 0.01) {
        float boosted = pow(clamp(luma * 2.45 + 0.045, 0.0, 1.0), 0.82);
        vec3 irColor = vec3(boosted * 0.24, boosted * 1.06, boosted * 0.34);
        // Bright highlight bloom into pale green-white
        irColor += vec3(0.35, 0.5, 0.35) * smoothstep(0.72, 1.0, boosted);
        color = mix(color, irColor, uNightVision);
      }

      // Animated analog film grain & snow
      float grain = hash12(uv * uResolution * 0.5 + fract(uTime * 17.3) * 100.0) - 0.5;
      float grainAmp = 0.068 + uNightVision * 0.055 + trackBand * 0.08 + uGlitch * 0.16;
      color += vec3(grain * grainAmp);

      // White analog dropout speckles inside tracking bar / glitch bursts
      float snowChance = trackBand * 0.05 + headSwitch * 0.18 + uGlitch * 0.12;
      if (snowChance > 0.01) {
        float speck = hash12(vec2(floor(uv.x * 220.0), floor(uv.y * 240.0) + floor(uTime * 45.0)));
        if (speck > 1.0 - snowChance) {
          color = mix(color, vec3(0.82, 0.86, 0.84), 0.55);
        }
      }

      // Subtle interlaced scanlines
      float scanline = sin(uv.y * uResolution.y * 1.15) * 0.5 + 0.5;
      color *= 1.0 - (0.11 * (1.0 - scanline));

      // Lens edge vignette
      vec2 vigUv = (uv - 0.5) * vec2(1.22, 1.12);
      float vig = clamp(1.0 - dot(vigUv, vigUv) * 0.92, 0.18, 1.0);
      color *= vig;

      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
  `,
};
