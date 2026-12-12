---
id: ivysim1
title: "🌿 Deterministic Procedural Ivy in C++: Godot GDExtension, PCG32 & Planar Surface Samplers"
seoTitle: "Deterministic Procedural Ivy in C++ Godot GDExtension PCG32 and Planar Surface Samplers"
date: "2026-12-21"
category: "Game Dev"
summary: "Architects a decoupled C++17 Godot 4 GDExtension for procedural ivy simulation—separating topological growth from 3D rendering, implementing unbiased PCG32 randomness, orthonormal planar wall transforms, and a zero-dependency toroidal bilinear attraction sampler."
project: "Ivy Sim"
tags: ["C++17", "Godot 4", "GDExtension", "Procedural Generation", "PCG32", "Unit Testing"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

When an upcoming project calls for organic, climbing foliage that reacts naturally to wall geometry and surface guidance maps, you quickly run into a choice: hand-author static meshes for every surface, or build a **reusable procedural generator**.

Instead of burying ivy logic inside one game's scene scripts, I built **[Ivy Sim](https://github.com/maximoh-mmo/ivy-sim)** as a standalone, dual-licensed **C++17 Godot 4 GDExtension (`godot-cpp`)**. The core design goal was strict separation of concerns so the simulation could power anything from a pure 2D stylized canvas to full 3D tapered geometry—while remaining 100% deterministic across runs and platforms.

---

## 1. Two-Layer Architecture & Why `IvyGenerator` Is `RefCounted`

Early on, I briefly prototyped `IvyGenerator` as a Godot `Node` before refactoring it back to **`RefCounted`**. A procedural solver does not need a transform in the scene tree, `_process()` callbacks, or scene lifecycle coupling—making it `RefCounted` means callers can instantiate it cleanly inside editor tools, background scripts, or headless integration tests without touching the scene hierarchy.

More importantly, the addon splits cleanly into two decoupled layers:

1. **Layer 1 — Simulation Core (`IvyGenerator`, `IvySettings`):** Simulates climbing vines across an oriented planar surface in native C++ and outputs pure topological arrays: `PackedVector3Array` (`positions`), `PackedFloat32Array` (`thicknesses`), and `PackedInt32Array` (`parent_indices`). Zero meshes, zero materials, zero rendering assumptions.
2. **Layer 2 — 3D Mesh & Leaf Builder (`IvyMeshBuilder`, `IvyMeshSettings`):** Consumes those raw arrays to generate 3D tapered tube `ArrayMesh` geometry and `MultiMeshInstance3D` leaf transforms.

Because Layer 1 knows nothing about 3D rendering, a pure 2D `Node2D` scene can drive the exact same C++ simulation directly:

![Pure 2D Layer 1 Node2D canvas example driven by IvyGenerator](/images/ivy-sim/preview_2d.png)

---

## 2. Deterministic Cross-Platform Randomness with `PCG32`

For procedural level dressing—and especially for unit testing—seed `42` must produce the exact same vine graph on Windows MSVC, Linux GCC, and macOS Clang. Rather than relying on `std::mt19937` or engine-coupled RNG state, I implemented **`IvyRandom`** using the **PCG32 (`PCG-XSH-RR`)** algorithm with explicit 64-bit state, odd stream increments, and rejection sampling to eliminate modulo bias in bounded integers:

```cpp
uint32_t IvyRandom::next_u32() {
	const uint64_t old_state = m_state;
	m_state = old_state * PCG32_MULTIPLIER + m_increment;

	const uint32_t xorshifted = static_cast<uint32_t>(((old_state >> 18u) ^ old_state) >> 27u);
	const uint32_t rotation = static_cast<uint32_t>(old_state >> 59u);
	return rotate_right(xorshifted, rotation);
}

uint32_t IvyRandom::random_int(uint32_t min, uint32_t max) {
	if (min > max) {
		return min;
	}

	const uint64_t range = static_cast<uint64_t>(max) - min + 1;
	if (range == (uint64_t{ 1 } << 32)) {
		return next_u32();
	}

	const uint32_t bound = static_cast<uint32_t>(range);
	const uint32_t threshold = static_cast<uint32_t>(-bound) % bound;

	uint32_t value;
	do {
		value = next_u32();
	} while (value < threshold);

	return min + (value % bound);
}
```

Single-precision floats in `[0.0, 1.0)` extract the top 24 bits directly (`static_cast<float>(next_u32() >> 8) * (1.0f / 16777216.0f)`), matching IEEE-754 float32 mantissa precision cleanly without ever rounding up to `1.0f`.

---

## 3. Oriented Planar Math with `IvyWall`

Rather than hardcoding growth to the XY plane, **`IvyWall`** models any arbitrarily oriented 3D rectangle via an `origin`, two orthonormal tangent vectors (`axis_u`, `axis_v`), physical dimensions (`width`, `height`), and texture tiling parameters (`uv_scale`, `uv_offset`).

This lets the growth solver operate entirely in clean 2D local `(u, v)` space while mapping seamlessly back to 3D world coordinates—and even growing vines sideways from walls or downward from ceilings simply by rotating `axis_u` and `axis_v`:

```cpp
Vector2 IvyWall::world_to_local(const Vector3 &world_position) const {
	const Vector3 relative_position = world_position - origin;
	return Vector2(relative_position.dot(axis_u), relative_position.dot(axis_v));
}

Vector3 IvyWall::local_to_world(const Vector2 &local_position) const {
	return origin + local_position.x * axis_u + local_position.y * axis_v;
}

bool IvyWall::is_on_surface(const Vector3 &world_position, float tolerance) const {
	if (!is_valid() || !world_position.is_finite() || !std::isfinite(tolerance) || tolerance < 0.0f) {
		return false;
	}
	const Vector3 diff = world_position - origin;
	const float perp_distance = std::abs(diff.dot(get_normal()));
	if (perp_distance > tolerance) {
		return false;
	}
	const Vector2 local = world_to_local(world_position);
	return local.x >= -tolerance && local.x <= width + tolerance &&
			local.y >= -tolerance && local.y <= height + tolerance;
}
```

Before any simulation starts, `IvyWall::is_valid()` rejects NaN/Inf values, zero-sized walls, zero UV scales, unnormalized basis vectors, or non-orthogonal axes (`std::abs(axis_u.dot(axis_v)) > 0.0001f`).

---

## 4. Decoupling Surface Sampling for Native C++ Tests

To guide ivy along brick mortar, cracks, or sunlight patches, the solver reads a continuous grayscale **attraction map**. If that sampler depended directly on `godot::Image`, running fast native C++ unit tests without booting the Godot engine would become painful.

I solved this with a two-class boundary:

* **`IvyPixelSampler` (Pure C++17, zero Godot dependencies):** Stores a flat row-major `std::vector<float>` buffer and performs **toroidal bilinear interpolation** with texel-center offsets (`u * width - 0.5f`) and a vertical flip (`1.0f - v`) so bottom-up wall V coordinates match top-down image rows:

```cpp
float IvyPixelSampler::sample_attraction(float u, float v) const {
	if (!is_valid()) {
		return 0.0f;
	}

	u = wrap_uv(u);
	v = wrap_uv(v);

	const float x = u * static_cast<float>(m_width) - 0.5f;
	const float y = (1.0f - v) * static_cast<float>(m_height) - 0.5f;

	const int x0 = static_cast<int>(std::floor(x));
	const int y0 = static_cast<int>(std::floor(y));
	const float tx = x - static_cast<float>(x0);
	const float ty = y - static_cast<float>(y0);

	const float top = get_pixel(x0, y0) + (get_pixel(x0 + 1, y0) - get_pixel(x0, y0)) * tx;
	const float bottom = get_pixel(x0, y0 + 1) + (get_pixel(x0 + 1, y0 + 1) - get_pixel(x0, y0 + 1)) * tx;
	return top + (bottom - top) * ty;
}
```

* **`IvySurfaceSampler` (Thin Godot Adapter):** Validates `Image::FORMAT_L8`, `FORMAT_RGB8`, or `FORMAT_RGBA8` resources (rejecting non-grayscale RGB images where `r != g || g != b`), normalizes bytes to `[0.0, 1.0]`, and hands the float buffer to `IvyPixelSampler`.

This split enabled two independent test runners from day one: a standalone native C++ binary (`SConstruct.tests` → `ivy_tests`) that compiles and runs in seconds, paired with headless Godot integration tests (`test_runner.gd`) exercising the GDExtension bindings end to end.

---

## Up Next

In **Part 2**, we step inside **`IvyGrowthSolver`**: attraction gradient ascent, iso-contour adherence, Da Vinci's pipe-model vascular thickening, zero-allocation spatial-grid self-avoidance, and two-phase target waypoint steering.
