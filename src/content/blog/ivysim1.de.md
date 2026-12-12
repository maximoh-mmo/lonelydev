---
id: ivysim1
title: "🌿 Deterministisches prozedurales Efeu in C++: Godot GDExtension, PCG32 & planare Oberflächen-Sampler"
seoTitle: "Deterministisches prozedurales Efeu in C++ Godot GDExtension PCG32 und planare Oberflaechen Sampler"
date: "2026-12-21"
category: "Game Dev"
summary: "Entwirft eine entkoppelte C++17 Godot-4-GDExtension für prozedurale Efeusimulation – trennt topologisches Wachstum vom 3D-Rendering und implementiert verzerrungsfreien PCG32-Zufall, orthonormale Wandtransformationen sowie einen abhängigkeitsfreien toroidalen bilinearen Attraktions-Sampler."
project: "Ivy Sim"
tags: ["C++17", "Godot 4", "GDExtension", "Procedural Generation", "PCG32", "Unit Testing"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Wenn ein kommendes Projekt organisches Kletterpflanzen-Wachstum benötigt, das natürlich auf Wandgeometrie und Oberflächen-Steuerkarten reagiert, steht man schnell vor einer Grundsatzentscheidung: statische Meshes für jede einzelne Fläche von Hand bauen oder einen **wiederverwendbaren prozeduralen Generator** entwickeln.

Anstatt die Efeu-Logik direkt in den Szenen-Skripten eines einzelnen Spiels zu vergraben, habe ich **[Ivy Sim](https://github.com/maximoh-mmo/ivy-sim)** als eigenständige, dual lizenzierte **C++17 Godot-4-GDExtension (`godot-cpp`)** entwickelt. Das zentrale Entwurfsziel war eine strikte Trennung der Verantwortlichkeiten, sodass dieselbe Simulation sowohl eine reine 2D-Fläche als auch vollständige verjüngte 3D-Geometrie antreiben kann – und dabei über Läufe und Plattformen hinweg zu 100 % deterministisch bleibt.

---

## 1. Zweischicht-Architektur & warum `IvyGenerator` von `RefCounted` erbt

Zu Beginn hatte ich `IvyGenerator` kurzzeitig als Godot-`Node` umgesetzt, ihn aber rasch wieder zu **`RefCounted`** zurückrefaktoriert. Ein prozeduraler Solver braucht weder eine Transform im Szenenbaum noch `_process()`-Callbacks oder Kopplung an den Szenen-Lebenszyklus. Als `RefCounted` lässt er sich sauber in Editor-Tools, Hintergrundskripten oder Headless-Integrationstests instanziieren, ohne die Szenenhierarchie anzufassen.

Noch wichtiger ist die strikte Aufteilung in zwei entkoppelte Schichten:

1. **Schicht 1 — Simulationskern (`IvyGenerator`, `IvySettings`):** Simuliert kletternde Ranken über einer orientierten planaren Fläche in nativem C++ und gibt reine Topologie-Arrays aus: `PackedVector3Array` (`positions`), `PackedFloat32Array` (`thicknesses`) und `PackedInt32Array` (`parent_indices`). Keine Meshes, keine Materialien, keine Rendering-Annahmen.
2. **Schicht 2 — 3D-Mesh- & Blatt-Builder (`IvyMeshBuilder`, `IvyMeshSettings`):** Verarbeitet diese Rohdaten, um verjüngte 3D-Röhren-`ArrayMesh`-Geometrie und `MultiMeshInstance3D`-Blatttransformationen zu erzeugen.

Da Schicht 1 nichts über 3D-Rendering weiß, kann eine reine 2D-`Node2D`-Szene exakt dieselbe C++-Simulation direkt nutzen:

![Reines 2D-Schicht-1-Beispiel auf einer Node2D-Fläche, angetrieben von IvyGenerator](/images/ivy-sim/preview_2d.png)

---

## 2. Deterministischer plattformübergreifender Zufall mit `PCG32`

Für prozedurales Level-Dressing – und ganz besonders für Unit-Tests – muss Seed `42` unter Windows MSVC, Linux GCC und macOS Clang exakt denselben Rankengraphen erzeugen. Statt auf `std::mt19937` oder Engine-gebundenen RNG-Zustand zu setzen, habe ich **`IvyRandom`** auf Basis von **PCG32 (`PCG-XSH-RR`)** mit explizitem 64-Bit-Zustand, ungeraden Stream-Inkrementen und Rejection-Sampling gegen Modulo-Bias implementiert:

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

Single-Precision-Floats in `[0.0, 1.0)` extrahieren direkt die oberen 24 Bit (`static_cast<float>(next_u32() >> 8) * (1.0f / 16777216.0f)`), was exakt zur IEEE-754-Float32-Mantisse passt, ohne jemals auf `1.0f` aufzurunden.

---

## 3. Orientierte Ebenenmathematik mit `IvyWall`

Anstatt das Wachstum fest an die XY-Ebene zu binden, beschreibt **`IvyWall`** ein beliebig im 3D-Raum orientiertes Rechteck über `origin`, zwei orthonormale Tangentenvektoren (`axis_u`, `axis_v`), physische Abmessungen (`width`, `height`) und Textur-Tiling-Parameter (`uv_scale`, `uv_offset`).

Dadurch arbeitet der Wachstums-Solver vollständig im sauberen lokalen 2D-`(u, v)`-Raum, während alle Ergebnisse nahtlos in 3D-Weltkoordinaten zurückprojiziert werden – und Ranken lassen sich durch simples Drehen von `axis_u` und `axis_v` sogar seitlich über Wände oder von Decken abwärts wachsen lassen:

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

Vor dem Start jeder Simulation weist `IvyWall::is_valid()` NaN/Inf-Werte, degenerierte Abmessungen, Null-UV-Skalierungen, nicht normalisierte Basisvektoren oder nicht orthogonale Achsen (`std::abs(axis_u.dot(axis_v)) > 0.0001f`) ab.

---

## 4. Entkoppeltes Oberflächen-Sampling für native C++-Tests

Um Efeu entlang von Ziegelfugen, Rissen oder Lichtfeldern zu lenken, liest der Solver eine kontinuierliche Graustufen-**Attraktionskarte**. Hätte dieser Sampler direkt von `godot::Image` abgehangen, wären schnelle native C++-Unit-Tests ohne Starten der Godot-Engine unnötig schwerfällig geworden.

Die Lösung war eine saubere Trennung in zwei Klassen:

* **`IvyPixelSampler` (Reines C++17, null Godot-Abhängigkeiten):** Hält einen flachen zeilenweisen `std::vector<float>`-Puffer und führt **toroidale bilineare Interpolation** mit Texel-Mittelpunkt-Versatz (`u * width - 0.5f`) und vertikaler Spiegelung (`1.0f - v`) durch, sodass von unten nach oben laufende Wand-V-Koordinaten exakt den Bildzeilen entsprechen:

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

* **`IvySurfaceSampler` (Schlanker Godot-Adapter):** Validiert `Image::FORMAT_L8`, `FORMAT_RGB8` und `FORMAT_RGBA8` (und lehnt nicht-graustufige RGB-Bilder ab, bei denen `r != g || g != b`), normiert die Bytes auf `[0.0, 1.0]` und übergibt den Float-Puffer an `IvyPixelSampler`.

Diese Grenze ermöglichte von Anfang an zwei unabhängige Test-Runner: eine eigenständige native C++-Binary (`SConstruct.tests` → `ivy_tests`), die in Sekunden baut und läuft, ergänzt durch Headless-Godot-Integrationstests (`test_runner.gd`) für die GDExtension-Bindings.

---

## Ausblick

In **Teil 2** steigen wir direkt in **`IvyGrowthSolver`** ein: Attraktions-Gradientenaufstieg, Iso-Kontur-Verfolgung, Gefäßverdickung nach Leonardo da Vincis Pipe-Modell, allokationsfreie Selbstvermeidung per 2D-Spatial-Grid und zweiphasige Zielwegpunkt-Steuerung.
