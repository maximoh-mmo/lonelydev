---
id: ivysim3
title: "🪵 From Growth Graph to 3D Foliage: Native Tube Meshes, Semantic Vertex Colors & MSVC /MT CI Traps"
seoTitle: "From Growth Graph to 3D Foliage Native Tube Meshes Semantic Vertex Colors and MSVC MT CI Traps"
date: "2026-12-28"
category: "Game Dev"
summary: "Converts Layer 1 ivy graphs into 3D tapered tube ArrayMeshes and MultiMeshInstance3D leaf transforms in native C++, adds semantic vertex colors for material-agnostic shading, and dissects two real C++ and Windows CI bugs caught by the test suite."
project: "Ivy Sim"
tags: ["C++17", "Godot 4", "3D Mesh Generation", "GDExtension", "CI/CD", "Debugging"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

A topological graph of `(position, thickness, parent_index)` arrays is great for simulation and 2D rendering, but 3D scenes need smooth tapered stems and hundreds of oriented leaves without bogging down GDScript.

In Layer 2 of **[Ivy Sim](https://github.com/maximoh-mmo/ivy-sim)**, **`IvyMeshGenerator`** and its Godot wrapper **`IvyMeshBuilder`** convert those Layer 1 arrays into a single batched `ArrayMesh` plus deterministic `Transform3D` leaf placements for `MultiMeshInstance3D`—allowing live, instant retessellation whenever mesh sliders change without re-running the growth simulation.

![3D tapered ivy stems and MultiMesh foliage on a brick wall](/images/ivy-sim/preview_3d_hero.png)

---

## 1. Trunk-Continuity Chain Decomposition & Fork Seating

A branching tree cannot be extruded as one continuous cylinder. Before emitting any triangles, `decompose_chains()` partitions the multi-root tree into clean **`StemChain`** sequences:

* At every fork, the active tube continues along the **thickest child** (preserving smooth tangent and UV continuity along primary trunks).
* Secondary branches spawn new chains with `starts_at_fork = true`, starting at the parent node so there is never a detached floating stem.
* Crucially, Ring 0 of a forked side branch is **seated inside the parent's wall-offset centerline** (`positions[idx] + normal * (parent_radius * config.wall_offset_ratio)`) while clamping its radius to `min(parent_radius, child_radius)`—preventing unsightly collar gaps or bulging seams where thin shoots emerge from thicker woody trunks.

---

## 2. Twist-Free Rings, Seam-Free UVs & Semantic Vertex Colors

Generic Frenet-Serret frames flip wildly whenever a 3D curve inflects. Because our ivy adheres to a planar wall with a known `wall_normal`, we can construct a completely **twist-free local ring frame** at every node by Gram-Schmidt projecting `wall_normal` perpendicular to the smoothed chain tangent:

```cpp
const Vector3 &tangent = tangents[k];
Vector3 out = normal - tangent * tangent.dot(normal);
if (out.length_squared() > k_epsilon_sq) {
	out = out.normalized();
} else {
	out = compute_fallback_perpendicular(tangent);
}
const Vector3 right = tangent.cross(out).normalized();
```

Each ring emits `radial_segments + 1` vertices (duplicating the seam vertex at `u = 0.0` and `u = 1.0` so bark textures wrap without backward stretching), winds triangles clockwise for Godot's front-face convention, and optionally closes terminal tips with a tapered apex cap.

To stay **material-agnostic**, every vertex packs three normalized biological attributes into `ARRAY_COLOR`:

* **`R` (Thickness):** `effective_thickness / max_thickness` — lets shaders transition smoothly from woody brown bark on thick trunks to fresh green on slender tips.
* **`G` (Chain Progress):** `0.0 → 1.0` along arc length from base to tip.
* **`B` (Branch Order):** `clamp(branch_order / 4.0, 0.0, 1.0)` — distinguishes primary trunks from higher-order tendrils.

---

## 3. Deterministic `MultiMeshInstance3D` Leaf Transforms

Rather than baking thousands of leaf quads into the stem mesh, `build_leaf_transforms()` walks the exact same decomposed chains using a dedicated `IvyRandom(leaf_seed)` stream.

Leaves alternate sides (`side_sign = -side_sign`), filter by optional `[leaf_min_thickness, leaf_max_thickness]` bounds (keeping leaves off bare woody bases if desired), and construct an explicit right-handed `Transform3D` convention:

* **Origin:** Offset onto the outer stem surface at the petiole attachment point.
* **`-Z` axis:** Points outward along the leaf blade tip with configurable lift (`leaf_tilt_radians`) and `leaf_yaw_variation`.
* **`+Y` axis:** Upper leaf face normal with randomized `leaf_roll_variation`.

Any user-supplied leaf mesh following that standard Godot orientation drops straight into a single `MultiMeshInstance3D` draw call.

---

## 4. Two Real Bugs Caught by Native Tests & CI

Building dual-licensed, cross-platform C++ addons means testing both memory safety and build toolchains rigorously. Two late-stage fixes stood out:

### Bug 1: `std::vector` Reallocation Dangling Pointer (`5ba8c14`)
Inside `IvyGrowthSolver::step()`, we already copied active points by value (`const IvyPoint tip = *tip_ptr;`) before calling `m_graph.add_point()`, knowing `std::vector` growth can relocate its backing buffer. Yet two native unit tests held raw `const IvyPoint *` pointers (`branch_1` and `slide_1`) across a subsequent `solver.step()` call—passing by luck on one allocator while reading freed memory on another. Caching `const Vector3 branch_1_pos = branch_1->position;` before advancing eliminated the undefined behavior permanently.

### Bug 2: MSVC `/MT` Runtime Mismatch & Silent PowerShell Exit Codes (`441838f`)
On Windows CI, `godot-cpp` builds against the static C runtime (`/MT`), while `SConstruct.tests` initially compiled native tests without forcing `/MT` or explicitly selecting the MSVC toolset—causing linker mismatches. Worse, PowerShell's multi-line `run:` block kept executing `.\bin\ivy_tests.exe` even after `scons` failed! Checking `$LASTEXITCODE` explicitly (`if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`) and aligning `SConstruct.tests` to `/MT` made Windows CI rock solid alongside Linux and macOS addon packaging.

---

## Up Next

With **Ivy Sim** packaged as a clean, open C++17 Godot addon, our next two posts take a quick detour into **[LearnRust](https://learnrust.maxheinze.com)**—a zero-dependency interactive Rust learning platform built to run on any device, even without a local `rustc` toolchain—before returning to **Achi** for its final pre-launch sprint.
