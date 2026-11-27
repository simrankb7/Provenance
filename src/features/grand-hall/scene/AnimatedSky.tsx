/** Animated celestial sky layers, clouds, and stars. */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';

import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshBasicMaterial,
  Color,
  Points,
  ShaderMaterial,
  Texture,
} from 'three';


type Props = {
  skyBase: Texture | null;
  skyStars: Texture | null;
  skyCloudsFar: Texture | null;
  skyCloudsNear: Texture | null;
  animate: boolean;
};


const SKY_SETTINGS = {
  farCloudSpeed: 0.008,
  nearCloudSpeed: 0.018,

  cloudWaveSpeed: 0.25,
  cloudWaveStrength: 0.006,

  atmosphericPulseSpeed: 0.15,

  // Three star sizes, with most stars tiny and only a few noticeable ones.
  smallStars: 1100,
  mediumStars: 340,
  brightStars: 85,
  smallStarPixelSize: 1.7,
  mediumStarPixelSize: 2.6,
  brightStarPixelSize: 4.0,
  starOpacity: 0.98,
  starSphereRadius: 88.6,

  // Darker indigo-violet tint over the existing sky texture.
  skyTintOpacity: 0.10,
};


const cloudVertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;

    gl_Position =
      projectionMatrix *
      modelViewMatrix *
      vec4(position, 1.0);
  }
`;


const cloudFragmentShader = `
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform float uWaveSpeed;
  uniform float uWaveStrength;
  uniform float uOpacity;
  uniform float uDrift;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;

    float time = uTime * uWaveSpeed;

    // Horizontal flowing distortion.
    float wave1 =
      sin(uv.y * 12.0 + time) *
      uWaveStrength;

    float wave2 =
      sin(uv.y * 23.0 - time * 0.65) *
      uWaveStrength * 0.35;

    // Gentle vertical movement.
    float verticalWave =
      sin(uv.x * 9.0 + time * 0.7) *
      uWaveStrength * 0.25;

    uv.x += wave1 + wave2 + uDrift;
    uv.y += verticalWave;

    uv.x = fract(uv.x);

    vec4 cloud = texture2D(uTexture, uv);

    // Subtle changing illumination.
    float illumination =
      0.96 +
      0.04 *
      sin(uTime * 0.18 + uv.x * 8.0);

    cloud.rgb *= illumination;
    cloud.a *= uOpacity;

    gl_FragColor = cloud;

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;


function CloudLayer({
  texture,
  radius,
  opacity,
  speed,
  waveStrength,
  animate,
}: {
  texture: Texture;
  radius: number;
  opacity: number;
  speed: number;
  waveStrength: number;
  animate: boolean;
}) {
  const meshRef = useRef<Mesh>(null);

  const material = useMemo(() => {
    return new ShaderMaterial({
      uniforms: {
        uTexture: { value: texture },
        uTime: { value: 0 },
        uWaveSpeed: { value: SKY_SETTINGS.cloudWaveSpeed },
        uWaveStrength: { value: waveStrength },
        uOpacity: { value: opacity },
        uDrift: { value: 0 },
      },
      vertexShader: cloudVertexShader,
      fragmentShader: cloudFragmentShader,
      transparent: true,
      depthWrite: false,
      side: BackSide,
      fog: false,
    });
  }, [texture, opacity, waveStrength]);

  useEffect(() => {
    return () => material.dispose();
  }, [material]);

  useFrame(({ clock }, delta) => {
    if (!animate) return;

    const time = clock.getElapsedTime();
    material.uniforms.uTime.value = time;
    material.uniforms.uDrift.value = (time * speed * 0.12) % 1;

    if (meshRef.current) {
      meshRef.current.rotation.y += delta * speed;
      meshRef.current.rotation.x = Math.sin(time * 0.11) * 0.012;
      meshRef.current.rotation.z = Math.sin(time * 0.07) * 0.006;
    }
  });

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[radius, 96, 64]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

// Celestial Starfield — Individual, Asynchronous Twinkling

// Each star has its own phase and frequency, so the sky doesn't pulse in unison.
const starVertexShader = `
  attribute vec3 color;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aBrightness;

  uniform float uTime;
  uniform float uPixelSize;

  varying vec3 vColor;
  varying float vVisibility;

  void main() {
    float twinkle =
      0.88 + 0.12 * sin(uTime * aSpeed + aPhase);

    vColor = color * (aBrightness * twinkle);
    vVisibility = twinkle;

    vec4 viewPosition =
      modelViewMatrix * vec4(position, 1.0);

    gl_Position =
      projectionMatrix * viewPosition;

    gl_PointSize = uPixelSize;
  }
`;

const starFragmentShader = `
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vVisibility;

  void main() {
    // Round points rather than square pixels (especially for bright stars).
    float distanceFromCenter =
      length(gl_PointCoord - vec2(0.5));

    float softEdge =
      1.0 - smoothstep(0.30, 0.50, distanceFromCenter);

    if (softEdge <= 0.01) discard;

    // Brighter centers with soft, naturally fading edges.
    float core =
      1.0 - smoothstep(0.0, 0.22, distanceFromCenter);

    float brightness =
      0.80 + core * 0.20;

    gl_FragColor = vec4(
      vColor * brightness,
      uOpacity * vVisibility * softEdge
    );

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

type StarLayerProps = {
  count: number;
  pixelSize: number;
  seed: number;
  animate: boolean;
};

function StarLayer({
  count,
  pixelSize,
  seed,
  animate,
}: StarLayerProps) {
  const starsRef = useRef<Points>(null);

  const geometry = useMemo(() => {
    const result = new BufferGeometry();

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const brightnesses = new Float32Array(count);

    // Deterministic random placements: stars don't jump when the component rerenders.
    let value = seed;

    const random = () => {
      value =
        (Math.imul(value, 1664525) + 1013904223) >>> 0;

      return value / 4294967296;
    };

    const palette = [
      '#f7f3e9', // soft ivory
      '#d9e6ff', // cool blue-white
      '#ffe4bd', // faint warm gold
      '#e9dcff', // pale lavender
      '#ffffff', // crisp white
    ];

    for (let i = 0; i < count; i++) {
      const longitude = random() * Math.PI * 2;

      // Concentrate stars above the horizon, where they are visible
      // through the Grand Hall's celestial dome.
      const y = 0.12 + random() * 0.86;

      const horizontalRadius =
        Math.sqrt(1 - y * y);

      const radius =
        SKY_SETTINGS.starSphereRadius;

      positions[i * 3] =
        Math.cos(longitude) * horizontalRadius * radius;

      positions[i * 3 + 1] =
        y * radius;

      positions[i * 3 + 2] =
        Math.sin(longitude) * horizontalRadius * radius;

      const starColor = new Color(
        palette[Math.floor(random() * palette.length)]
      );

      colors[i * 3] = starColor.r;
      colors[i * 3 + 1] = starColor.g;
      colors[i * 3 + 2] = starColor.b;

      brightnesses[i] = 0.75 + random() * 0.25;
      phases[i] = random() * Math.PI * 2;
      speeds[i] = 0.3 + random() * 1.1;
    }

    result.setAttribute(
      'position',
      new BufferAttribute(positions, 3)
    );

    result.setAttribute(
      'color',
      new BufferAttribute(colors, 3)
    );

    result.setAttribute(
      'aPhase',
      new BufferAttribute(phases, 1)
    );

    result.setAttribute(
      'aSpeed',
      new BufferAttribute(speeds, 1)
    );

    result.setAttribute(
      'aBrightness',
      new BufferAttribute(brightnesses, 1)
    );

    return result;
  }, [count, seed]);

  const material = useMemo(
    () => new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelSize: { value: pixelSize },
        uOpacity: {
          value: SKY_SETTINGS.starOpacity,
        },
      },
      vertexShader: starVertexShader,
      fragmentShader: starFragmentShader,
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
    [pixelSize]
  );

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame((state, delta) => {
    if (!animate) return;

    material.uniforms.uTime.value =
      state.clock.getElapsedTime();

    if (starsRef.current) {
      starsRef.current.rotation.y += delta * 0.0004;
    }
  });

  return (
    <points ref={starsRef} geometry={geometry}>
      <primitive object={material} attach="material" />
    </points>
  );
}

function AnimatedStars({ animate }: { animate: boolean }) {
  return (
    <group>
      <StarLayer
        count={SKY_SETTINGS.smallStars}
        pixelSize={SKY_SETTINGS.smallStarPixelSize}
        seed={2152}
        animate={animate}
      />

      <StarLayer
        count={SKY_SETTINGS.mediumStars}
        pixelSize={SKY_SETTINGS.mediumStarPixelSize}
        seed={8091}
        animate={animate}
      />

      <StarLayer
        count={SKY_SETTINGS.brightStars}
        pixelSize={SKY_SETTINGS.brightStarPixelSize}
        seed={4377}
        animate={animate}
      />
    </group>
  );
}


export function AnimatedSky({
  skyBase,
  skyStars,
  skyCloudsFar,
  skyCloudsNear,
  animate,
}: Props) {
  const atmosphericRef = useRef<MeshBasicMaterial>(null);

  useFrame(({ clock }) => {
    if (!animate) return;

    const time = clock.getElapsedTime();

    if (atmosphericRef.current) {
      const pulse =
        Math.sin(
          time * SKY_SETTINGS.atmosphericPulseSpeed
        ) * 0.025;

      atmosphericRef.current.color.setRGB(
        1 + pulse,
        1 + pulse * 0.75,
        1 + pulse * 0.9
      );
    }
  });

  return (
    <group position={[0, 6, 0]}>
      {/* Deep-blue celestial atmosphere */}
      <mesh>
        <sphereGeometry args={[89, 64, 40]} />
        <meshBasicMaterial
          ref={atmosphericRef}
          map={skyBase}
          color="#ffffff"
          side={BackSide}
          fog={false}
        />
      </mesh>

      {/* A translucent indigo-violet wash darkens the original sky gently. */}
      <mesh>
        <sphereGeometry args={[88.88, 64, 40]} />
        <meshBasicMaterial
          color="#242445"
          transparent
          opacity={SKY_SETTINGS.skyTintOpacity}
          depthWrite={false}
          side={BackSide}
          fog={false}
          toneMapped={false}
        />
      </mesh>

      {/* Fewer stars, with natural variation in color and apparent size. */}
      {skyStars && (
        <AnimatedStars animate={animate} />
      )}

      {/* Small distant clouds */}
      {skyCloudsFar && (
        <CloudLayer
          texture={skyCloudsFar}
          radius={88.1}
          opacity={0.60}
          speed={SKY_SETTINGS.farCloudSpeed}
          waveStrength={SKY_SETTINGS.cloudWaveStrength}
          animate={animate}
        />
      )}

      {/* Smaller foreground cloud formations */}
      {skyCloudsNear && (
        <CloudLayer
          texture={skyCloudsNear}
          radius={87.5}
          opacity={0.68}
          speed={SKY_SETTINGS.nearCloudSpeed}
          waveStrength={
            SKY_SETTINGS.cloudWaveStrength * 1.8
          }
          animate={animate}
        />
      )}
    </group>
  );
}
