import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // deck.gl / loaders.gl ship modern ESM that Next otherwise leaves untranspiled.
  transpilePackages: [
    "@deck.gl/core",
    "@deck.gl/maplibre",
    "@deck.gl/geo-layers",
    "@deck.gl/layers",
    "@deck.gl/mesh-layers",
    "@loaders.gl/core",
    "@loaders.gl/3d-tiles",
    "@loaders.gl/gltf",
    "@loaders.gl/tiles",
    "@luma.gl/core",
    "@luma.gl/engine",
    "@luma.gl/shadertools",
    "@luma.gl/webgl",
  ],
};

export default nextConfig;
