---
id: ivysim3
title: "🪵 Vom Wachstumsgraphen zu 3D-Laub: Native Röhren-Meshes, semantische Vertex-Farben & MSVC-/MT-CI-Fallen"
seoTitle: "Vom Wachstumsgraphen zu 3D Laub Native Roehren Meshes semantische Vertex Farben und MSVC MT CI Fallen"
date: "2026-12-28"
category: "Game Dev"
summary: "Verwandelt Schicht-1-Efeugraphen in nativem C++ in verjüngte 3D-Röhren-ArrayMeshes und MultiMeshInstance3D-Blatttransformationen, ergänzt semantische Vertex-Farben für materialunabhängiges Shading und analysiert zwei echte C++- und Windows-CI-Bugs."
project: "Ivy Sim"
tags: ["C++17", "Godot 4", "3D Mesh Generation", "GDExtension", "CI/CD", "Debugging"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Ein topologischer Graph aus `(position, thickness, parent_index)`-Arrays ist ideal für Simulation und 2D-Darstellung, aber 3D-Szenen brauchen glatte, verjüngte Stämme und Hunderte sauber ausgerichteter Blätter, ohne GDScript auszubremsen.

In Schicht 2 von **[Ivy Sim](https://github.com/maximoh-mmo/ivy-sim)** wandeln **`IvyMeshGenerator`** und sein Godot-Wrapper **`IvyMeshBuilder`** diese Schicht-1-Arrays in ein einziges gebündeltes `ArrayMesh` sowie deterministische `Transform3D`-Blattpositionen für `MultiMeshInstance3D` um – inklusive sofortiger Live-Retessellierung beim Verstellen von Mesh-Reglern, ohne die Wachstumssimulation neu auszuführen.

![Verjüngte 3D-Efeustämme und MultiMesh-Laub an einer Ziegelwand](/images/ivy-sim/preview_3d_hero.png)

---

## 1. Stammkontinuitäts-Kettenzerlegung & Gabelungs-Sitz

Ein verzweigter Baum lässt sich nicht als ein einziger durchgehender Zylinder extrudieren. Bevor ein einziges Dreieck entsteht, zerlegt `decompose_chains()` den Multi-Root-Baum in saubere **`StemChain`**-Folgen:

* An jeder Gabelung setzt die aktive Röhre den Pfad entlang des **dicksten Kindknotens** fort (für glatte Tangenten- und UV-Kontinuität entlang von Hauptstämmen).
* Sekundäre Zweige starten neue Ketten mit `starts_at_fork = true` direkt am Elternknoten, sodass keine schwebenden abgetrennten Stämme entstehen.
* Entscheidend: Ring 0 eines abgezweigten Seitenasts wird **in die wandversetzte Mittellinie des Elternstamms eingebettet** (`positions[idx] + normal * (parent_radius * config.wall_offset_ratio)`), während sein Radius auf `min(parent_radius, child_radius)` begrenzt wird – das verhindert sichtbare Lücken oder wulstige Nähte, wo dünne Triebe aus dickeren Holzstämmen entspringen.

---

## 2. Drallfreie Ringe, nahtlose UVs & semantische Vertex-Farben

Allgemeine Frenet-Serret-Rahmen kippen an Wendepunkten einer 3D-Kurve unkontrolliert um. Da unser Efeu an einer planaren Wand mit bekannter `wall_normal` wächst, lässt sich an jedem Knoten per Gram-Schmidt-Projektion senkrecht zur geglätteten Kettentangente ein vollständig **drallfreier lokaler Ringrahmen** konstruieren:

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

Jeder Ring erzeugt `radial_segments + 1` Vertices (dupliziert also den Naht-Vertex bei `u = 0.0` und `u = 1.0`, damit Rindentexturen ohne Rückwärts-Verzerrung umlaufen), wickelt Dreiecke im Uhrzeigersinn passend zu Godots Front-Face-Konvention und schließt Endspitzen optional mit einer verjüngten Kappe.

Um **materialunabhängig** zu bleiben, kodiert jeder Vertex drei normierte biologische Attribute in `ARRAY_COLOR`:

* **`R` (Stärke):** `effective_thickness / max_thickness` — ermöglicht Shadern einen fließenden Übergang von holzig-brauner Rinde an dicken Stämmen zu frischem Grün an jungen Spitzen.
* **`G` (Kettenfortschritt):** `0.0 → 1.0` entlang der Bogenlänge von der Basis bis zur Spitze.
* **`B` (Verzweigungsordnung):** `clamp(branch_order / 4.0, 0.0, 1.0)` — unterscheidet Hauptstämme von feineren Seitenranken.

---

## 3. Deterministische `MultiMeshInstance3D`-Blatttransformationen

Statt Tausende Blatt-Quads fest in das Stamm-Mesh einzubacken, durchläuft `build_leaf_transforms()` dieselben zerlegten Ketten mit einem eigenen `IvyRandom(leaf_seed)`-Stream.

Blätter wechseln alternierend die Seite (`side_sign = -side_sign`), lassen sich über `[leaf_min_thickness, leaf_max_thickness]` filtern (um etwa alte Holzstämme blattfrei zu halten) und folgen einer klaren rechtshändigen `Transform3D`-Konvention:

* **Ursprung:** Auf der äußeren Stammoberfläche am Blattstiel-Ansatz.
* **`-Z`-Achse:** Zeigt entlang der Blattspitze nach außen, mit konfigurierbarer Anhebung (`leaf_tilt_radians`) und `leaf_yaw_variation`.
* **`+Y`-Achse:** Normale der Blattoberseite mit zufälliger `leaf_roll_variation`.

Jedes eigene Blatt-Mesh nach dieser Godot-Standardausrichtung landet damit direkt in einem einzigen `MultiMeshInstance3D`-Draw-Call.

---

## 4. Zwei echte Bugs, aufgespürt durch native Tests & CI

Ein dual lizenziertes, plattformübergreifendes C++-Addon verlangt konsequente Prüfung von Speichersicherheit und Build-Toolchains. Zwei späte Fixes stachen besonders heraus:

### Bug 1: Dangling Pointer nach `std::vector`-Reallokation (`5ba8c14`)
In `IvyGrowthSolver::step()` kopierten wir aktive Punkte bereits per Wert (`const IvyPoint tip = *tip_ptr;`), bevor `m_graph.add_point()` aufgerufen wurde, weil ein wachsender `std::vector` seinen Speicherblock verschieben kann. Zwei native Unit-Tests hielten jedoch rohe `const IvyPoint *`-Zeiger (`branch_1` und `slide_1`) über einen weiteren `solver.step()`-Aufruf hinweg – was auf einem Allocator zufällig funktionierte und auf einem anderen bereits freigegebenen Speicher las. Das Zwischenspeichern von `const Vector3 branch_1_pos = branch_1->position;` vor dem nächsten Schritt beseitigte das undefinierte Verhalten endgültig.

### Bug 2: MSVC-`/MT`-Laufzeitkonflikt & verschluckte PowerShell-Exit-Codes (`441838f`)
In der Windows-CI kompiliert `godot-cpp` gegen die statische C-Runtime (`/MT`), während `SConstruct.tests` die nativen Tests anfangs ohne explizites `/MT` und ohne erzwungene MSVC-Toolchain baute – mit Linker-Fehlern als Folge. Noch tückischer: Ein mehrzeiliger PowerShell-`run:`-Block führte `.\bin\ivy_tests.exe` selbst nach einem fehlgeschlagenen `scons`-Lauf einfach weiter aus! Eine explizite Prüfung von `$LASTEXITCODE` (`if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`) und die `/MT`-Ausrichtung in `SConstruct.tests` machten die Windows-CI neben Linux- und macOS-Addon-Paketen zuverlässig grün.

---

## Ausblick

Nachdem **Ivy Sim** als sauberes, offenes C++17-Godot-Addon verpackt ist, machen die nächsten beiden Beiträge einen kurzen Abstecher zu **[LearnRust](https://learnrust.maxheinze.com)** – einer abhängigkeitsfreien, interaktiven Rust-Lernplattform, die auf jedem Gerät auch ohne lokales `rustc` läuft –, bevor es zurück zu **Achi** für den finalen Pre-Launch-Sprint geht.
