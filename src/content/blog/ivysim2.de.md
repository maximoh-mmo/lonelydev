---
id: ivysim2
title: "🌱 Organisches Wachstum simulieren: Attraktionsgradienten, Pipe-Modell-Verdickung, Selbstvermeidung & Wegpunkt-Steuerung"
seoTitle: "Organisches Wachstum simulieren Attraktionsgradienten Pipe Modell Verdickung Selbstvermeidung und Wegpunkt Steuerung"
date: "2026-12-25"
category: "Game Dev"
summary: "Zerlegt den C++-IvyGrowthSolver hinter Ivy Sim: topologische Baum-Invarianten, gesättigter Oberflächen-Gradientenaufstieg, Gefäßverdickung nach dem Da-Vinci-Pipe-Modell, flache 2D-Spatial-Grid-Selbstvermeidung und zweiphasige Zielwegpunkt-Erreichbarkeit."
project: "Ivy Sim"
tags: ["C++17", "Godot 4", "Procedural Generation", "Algorithms", "Spatial Hashing", "Simulation"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

In **Teil 1** haben wir das deterministische Fundament von **[Ivy Sim](https://github.com/maximoh-mmo/ivy-sim)** gelegt: `PCG32`-Zufallszahlen, orthonormale `IvyWall`-Projektionen und bilineares Attraktions-Sampling.

Mit der Umgebung im Griff stellt sich die eigentliche Herausforderung: biologische Glaubwürdigkeit. Reine Zufallspfade wirken wie gekritzelter Draht, naive Aufwärtslinien wie Barcodes. Echtes Kletterefeu balanciert **Impuls, Phototropismus, Oberflächenfugen, Platzkonkurrenz, Stammverdickung und Kronenausbreitung** – und muss es Level-Designern dennoch erlauben, Ranken gezielt zu bestimmten Orientierungspunkten zu lenken.

---

## 1. Die topologische Graph-Invariante

Jeder Rankenknoten liegt sequenziell in `IvyGrowthGraph` (`std::vector<IvyPoint>`) mit genau drei Feldern: `position`, `thickness` und `parent_index` (`-1` für Wurzeln).

`add_point()` erzwingt eine strikte strukturelle Invariante: **`parent_index < child_index`** für jeden Nicht-Wurzelknoten. Da Kinder stets nach ihren Eltern angehängt werden, ist das flache Array automatisch topologisch sortiert – Bottom-up-Baumdurchläufe (wie die Gefäßverdickung) laufen dadurch in einer einzigen rückwärts laufenden $O(N)$-Schleife ohne Rekursion und ohne Pointer-Chasing.

---

## 2. Gesättigter Gradientenaufstieg & Iso-Kontur-Verfolgung

In jedem Schritt wertet jede aktive Spitze die Attraktionskarte rund um ihre aktuelle UV-Koordinate per zentraler Finiter Differenzen (`±gradient_epsilon`) aus, skaliert den UV-Gradienten in physische Wand-Einheiten (`uv_scale / wall_size`) zurück und überführt die rohe Gradientenstärke über eine hyperbolische Sättigungskurve in eine begrenzte Lenkantwort:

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

Zwei Details sorgen für organisches Verhalten:

* **Hyperbolische Sättigung (`step_gain / (step_gain + gradient_saturation)`):** Verhindert, dass scharfe Texturkanten (etwa harte Ziegelfugen-Masken) riesige Gradientenspitzen erzeugen, die Ranken starr im 90-Grad-Winkel abknicken lassen.
* **Duale Attraktions- und Konturvektoren:** `attraction_weight` zieht Spitzen *in* hochwertige Fugen hinein, während `contour_weight` entlang der senkrechten Iso-Kontur-Tangente passend zur aktuellen Wuchsrichtung lenkt – so folgen Stämme ganz natürlich Mörtellinien und Architekturkanten.

---

## 3. Da Vincis Pipe-Modell: $O(N)$-Verdickung & gesunde Wandgrenzen

Echte Ranken sind keine gleichmäßig dicken Schnüre: Hauptstämme verdicken sich, um aktive Triebe stromabwärts zu versorgen, während abgestorbene Seitenzweige dünn bleiben oder eintrocknen.

Nach jedem Wachstumsschritt nutzt `update_thicknesses()` die Invariante `parent_index < child_index`, um die Anzahl aktiver Spitzen in einem einzigen Rückwärtsdurchlauf bis zu den Wurzeln aufzusummieren:

```cpp
// Aktive Spitzen stromabwärts in O(N) Richtung Wurzeln aufsummieren.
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

Jedes Nicht-Spitzen-Segment aktualisiert anschließend seinen Radius nach Leonardo da Vincis Pipe-Modell (`thickness_growth_per_step * std::sqrt(support)`), gedeckelt bei `max_thickness`.

Entscheidend ist `is_healthy_boundary`: Frühe Prototypen ließen jeden Zweig eintrocknen, sobald seine Spitze stoppte – wodurch hohe, gesunde Ranken plötzlich schrumpften, sobald sie erfolgreich die Oberkante der Wand erreichten. Indem `m_boundary_tips` separat geführt werden, frieren Rand-Stämme auf ihrer ausgewachsenen Stärke ein, während verdrängte Innentriebe weiterhin sauber bis `min_withered_thickness` ausdünnen.

Nahe der Oberkante blendet ein weiches **Kronenband** (`max_top_edge_steps`) den Aufwärtstropismus schrittweise aus und lenkt Spitzen sanft horizontal entlang der Dachlinie, statt sie abrupt flach auf `y = wall.height` abzuschneiden.

---

## 4. Allokationsfreie Spatial-Grid-Selbstvermeidung

Ohne Abstoßung stapeln sich verzweigende Ranken zu dichten Knoten. Statt alle Punktpaare in $O(N^2)$ zu prüfen oder pro Gitterzelle einen eigenen `std::vector` zu allokieren, pflegt `IvyGrowthSolver` ein **flaches intrusives Linked-List-Spatial-Grid** in zwei zusammenhängenden `std::vector<int32_t>`-Puffern (`m_grid_heads` und `m_grid_next`):

```cpp
const int32_t cell = row * m_grid_cols + col;
m_grid_next.push_back(m_grid_heads[static_cast<size_t>(cell)]);
m_grid_heads[static_cast<size_t>(cell)] = point_index;
```

Beim Abfragen der 3×3-Nachbarschaft einer Spitze ignoriert `is_recent_lineage()` direkte Vorfahren und Geschwisterknoten (damit eine Ranke niemals ihren eigenen frischen Stamm oder eine Geschwistergabelung abstößt), summiert abstandsgewichtete Abstoßung für `avoidance_weight` und beendet überfüllte Spitzen sauber, sobald `count_crowding_neighbors()` den Schwellwert `max_crowding_neighbors` erreicht.

---

## 5. Zweiphasige Zielwegpunkt-Erreichbarkeit

Reine Simulation eignet sich ideal für Hintergrundbewuchs, aber Level-Artists müssen sich oft darauf verlassen können, dass Efeu ein Fenster, eine Säule oder einen Gameplay-Anker **garantiert erreicht**.

![3D-Ivy-Sim-Showcase mit interaktiven Zielwegpunkten und Live-Einstellungs-Panel](/images/ivy-sim/preview_3d_targets_ui.png)

`IvyGrowthSolver` garantiert Erreichbarkeit ohne unnatürliches Wuchsbild über eine **Zweiphasen-Strategie**:

1. **Phase 1 — Sanfte Lenkung (`compute_target_vector`):** Während des regulären Wachstums erfahren aktive Spitzen innerhalb von `target_influence_radius` einen linearen Zug Richtung nächstem unerreichten Wegpunkt. Segment-zu-Punkt-Abstandsprüfungen (`update_reached_targets`) markieren Wegpunkte auch dann als erreicht, wenn ein Segment den Akzeptanzkreis im Schrittverlauf schneidet.
2. **Phase 2 — Verbindliche Seitenranken (`connect_unreached_targets`):** Nach Abschluss der normalen Schritte sucht jeder noch unerreichte Wegpunkt seinen nächstgelegenen existierenden Knoten im gesamten Graphen und lässt von dort eine organisch leicht variierte Seitenranke gezielt bis zum Ziel wachsen – weiterhin unter Wahrung von Wandgrenzen, Oberflächenattraktion und `max_points`-Budget.

---

## Ausblick

In **Teil 3** verwandeln wir diesen 3D-Punktgraphen in renderfertige Geometrie: **`IvyMeshGenerator`** mit Stammkontinuitäts-Kettenzerlegung, drallfreien Röhrenringen, semantischen Vertex-Farben, deterministischen `MultiMeshInstance3D`-Blatttransformationen und zwei echten C++-/CI-Bugs aus der Entwicklung.
