---
id: ivysim2
title: "🌱 Simulating Organic Growth: Attraction Gradients, Pipe-Model Thickening, Self-Avoidance & Waypoint Steering"
seoTitle: "Simulating Organic Growth Attraction Gradients Pipe Model Thickening Self Avoidance and Waypoint Steering"
date: "2026-12-25"
category: "Game Dev"
summary: "Breaks down the C++ IvyGrowthSolver behind Ivy Sim: topological tree invariants, saturated surface-gradient ascent, Leonardo da Vinci pipe-model vascular thickening, flat 2D spatial-grid self-avoidance, and two-phase target waypoint reachability."
project: "Ivy Sim"
tags: ["C++17", "Godot 4", "Procedural Generation", "Algorithms", "Spatial Hashing", "Simulation"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

In **Part 1**, we established the deterministic foundation of **[Ivy Sim](https://github.com/maximoh-mmo/ivy-sim)**: `PCG32` randomness, orthonormal `IvyWall` projections, and bilinear attraction sampling.

With the environment in place, the harder question is biological believability. Random walks look like scribbled wire; naive upward lines look like barcodes. Real climbing ivy balances **momentum, phototropism, surface crevices, crowding, vascular stem thickness, and canopy spread**—while still letting level designers direct vines toward specific landmarks.

---

## 1. The Topological Graph Invariant

Every vine node is stored sequentially in `IvyGrowthGraph` (`std::vector<IvyPoint>`) with just three fields: `position`, `thickness`, and `parent_index` (`-1` for roots).

`add_point()` enforces one strict structural invariant: **`parent_index < child_index`** for every non-root node. Because children are always appended after their parents, the flat array is automatically topologically sorted—allowing bottom-up tree passes (like vascular thickening) to run in a single reverse $O(N)$ loop with zero recursion and zero pointer-chasing.

---

## 2. Saturated Gradient Ascent & Iso-Contour Following

At every step, each active tip evaluates the attraction map around its current UV coordinate using central finite differences (`±gradient_epsilon`), scales the UV gradient back into physical wall units (`uv_scale / wall_size`), and converts raw gradient magnitude into a bounded steering response via a hyperbolic saturation curve:

```cpp
const float step_gain = gradient_length * m_config->step_length;
const float strength = (m_config->gradient_saturation > 0.0f)
		? (step_gain / (step_gain + m_config->gradient_saturation))
		: 1.0f;

const godot::Vector2 gradient_dir = physical_gradient / gradient_length;
out_attraction_direction = gradient_dir * strength;

const godot::Vector2 tangent(-gradient_dir.y, gradient_dir.x);
const godot::Vector2 contour_dir =
		(tangent.dot(reference_direction) >= 0.0f) ? tangent : -tangent;
out_contour_direction = contour_dir * strength;
```

Two details make this behave organically:

* **Hyperbolic saturation (`step_gain / (step_gain + gradient_saturation)`):** Prevents razor-sharp texture transitions (like crisp brick mortar masks) from producing giant gradient spikes that snap vines rigidly at 90 degrees.
* **Dual attraction + contour vectors:** `attraction_weight` pulls tips *into* high-value crevices, while `contour_weight` steers along the perpendicular iso-contour tangent aligned with the vine's current heading—making stems naturally trace mortar lines and architectural edges.

---

## 3. Da Vinci's Pipe Model: $O(N)$ Thickening & Healthy Boundaries

Real vines aren't uniform noodles: main trunks thicken to feed active downstream shoots, while dead side twigs stay thin or wither.

After every growth step, `update_thicknesses()` exploits our `parent_index < child_index` invariant to propagate active tip counts upward toward the roots in a single reverse pass:

```cpp
// Accumulate downstream active-tip support upward toward roots in O(N).
for (int32_t i = point_count - 1; i >= 0; --i) {
	const int32_t support = downstream_tips[static_cast<size_t>(i)];
	const uint8_t healthy = is_healthy_boundary[static_cast<size_t>(i)];
	if (support <= 0 && healthy == 0) {
		continue;
	}

	const IvyPoint *point = m_graph.get_point(i);
	if (point->parent_index >= 0 && point->parent_index < point_count) {
		downstream_tips[static_cast<size_t>(point->parent_index)] += support;
		if (healthy != 0) {
			is_healthy_boundary[static_cast<size_t>(point->parent_index)] = 1;
		}
	}
}
```

Each non-tip segment then updates its radius according to Leonardo da Vinci's pipe model (`thickness_growth_per_step * std::sqrt(support)`), clamped to `max_thickness`.

Notice `is_healthy_boundary`: early prototypes withered any branch whose tip stopped growing—meaning tall, healthy vines that successfully reached the top of the wall suddenly shrank! Tracking `m_boundary_tips` separately freezes boundary-reaching stems at their mature thickness while still allowing crowded-out interior shoots to wither gracefully down to `min_withered_thickness`.

Near the top of the wall, a soft **top-edge canopy band** (`max_top_edge_steps`) also fades out upward tropism and gently curves tips horizontally along the roofline before terminating cleanly, avoiding awkward flat clamping along `y = wall.height`.

---

## 4. Zero-Allocation Spatial-Grid Self-Avoidance

Without repulsion, branching vines pile on top of each other into dense knots. Rather than checking every pair of points in $O(N^2)$ or allocating `std::vector` buckets per grid cell, `IvyGrowthSolver` maintains a **flat intrusive linked-list spatial grid** in two contiguous `std::vector<int32_t>` buffers (`m_grid_heads` and `m_grid_next`):

```cpp
const int32_t cell = row * m_grid_cols + col;
m_grid_next.push_back(m_grid_heads[static_cast<size_t>(cell)]);
m_grid_heads[static_cast<size_t>(cell)] = point_index;
```

Querying a tip's 3×3 neighborhood ignores recent ancestors and immediate siblings via `is_recent_lineage()` (so a vine never repels its own freshly grown stem or sibling fork), accumulates inverse-distance repulsion for `avoidance_weight`, and cleanly terminates overcrowded tips once `count_crowding_neighbors()` reaches `max_crowding_neighbors`.

---

## 5. Two-Phase Target Waypoint Reachability

Pure simulation is great for ambient foliage, but level artists often need ivy to **definitely reach** a window frame, pillar, or gameplay anchor.

![3D Ivy Sim showcase with interactive target waypoints and live settings panel](/images/ivy-sim/preview_3d_targets_ui.png)

`IvyGrowthSolver` guarantees reachability without ruining natural growth via a **two-phase strategy**:

1. **Phase 1 — Soft Steering (`compute_target_vector`):** During normal growth, active tips within `target_influence_radius` experience a smooth linear pull toward the nearest unsatisfied waypoint. Segment-to-point distance tests (`update_reached_targets`) mark waypoints satisfied even if a vine passes across the acceptance circle mid-step.
2. **Phase 2 — Mandatory Lateral Tendrils (`connect_unreached_targets`):** Once normal stepping finishes, any waypoint still unreached finds its closest existing node in the entire graph and grows a dedicated, organically jittered lateral tendril directly to the target—still respecting wall bounds, surface attraction, and `max_points` capacity.

---

## Up Next

In **Part 3**, we turn this 3D point graph into render-ready geometry: **`IvyMeshGenerator`**'s trunk-continuity chain decomposition, twist-free tube rings, semantic vertex colors, deterministic `MultiMeshInstance3D` leaf transforms, and two real C++/CI bugs caught along the way.
