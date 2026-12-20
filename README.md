# Astam Resort · Interactive 3D Walkthrough

Explore Astam Resort in Thulikuwa, Pokhara, Nepal, from the pool terrace to the hillside villas.

**[Open the interactive walkthrough](https://astamresortplan.vercel.app/)** · [Site plan](https://astamresortplan.vercel.app/#site) · [Round Block lobby](https://astamresortplan.vercel.app/#lobby) · [Villa interior](https://astamresortplan.vercel.app/#suite)

![Pool terrace overlooking the Round Block and the Himalayas in walk mode](astam-3d/previews/Astam_3.png)

| Resort layout | Hillside terraces |
| :---: | :---: |
| ![Aerial view of the property boundary, buildings, pool and paths](astam-3d/previews/Astam_1.png) | ![Hillside view of the villas, terraced fields and Himalayan skyline](astam-3d/previews/Astam_2.png) |

The viewer combines surveyed property boundaries, proposed site zones, modeled field terraces, a 1.5 km surrounding neighborhood layer, regional Himalayan terrain, and 16 enterable buildings with precomputed lighting.

For controls, GIS/elevation sources, modeling assumptions, lighting bakes, and Blender asset workflows, see [astam-3d/README.md](astam-3d/README.md).

---

## Quick Start

Requires **Node.js 22+** (no external `npm install` dependencies are needed; runtime libraries and assets are vendored in `astam-3d/`).

```sh
npm run dev
```

Open **[http://127.0.0.1:5173/#terraces](http://127.0.0.1:5173/#terraces)** in a browser with WebGL 2 enabled.

### Direct View Links

Append any of these hash fragments to your local or deployed URL to jump straight to a location or mode:

| Hash | View |
| :--- | :--- |
| `#walk` / `#pool` | Walkthrough starting at the swimming terrace |
| `#suite` | Furnished mini villa interior |
| `#lobby` | Round Block atrium lounge |
| `#round` | Round Block exterior entrance |
| `#villa` | First proposed mini villa |
| `#cottage` | Hillside cottage |
| `#play` | Children's nature play & swing garden |
| `#terraces` | Field terraces elevation profile study |
| `#parking` | Approach road, drop-off & parking study |
| `#plan` | North-up 2D parcel & proposals plan (SVG) |
| `#site` | Aerial interactive parcel & GIS view |

---

## Scripts

Run from the repository root:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the local development server on port `5173` (`--host` and `--port` supported) |
| `npm test` | Run navigation, collision, lighting, terrain grid, and ES module integrity checks |
| `npm run build` | Build static production files (~53 MiB) into `dist/` |
| `npm run preview` | Serve the production `dist/` folder locally on port `4173` |
| `npm start` | Serve source directly on port `4173` |
| `npm run offline` | Package a single self-contained offline HTML file (`astam-3d/Astam Resort 3D.html`, requires Python 3) |

---

## Project Structure

```text
.
├── astam-3d/
│   ├── index.html        # Application shell and UI controls
│   ├── styles.css        # Interface styling
│   ├── src/              # Modular ES6 Three.js scene, terrain, buildings, and UI logic
│   ├── data/             # Elevation grids (.f32), world/neighborhood JSON, SVG plan, textures, GLBs & lightmaps
│   ├── vendor/           # Vendored Three.js, EZ-Tree, and loaders with licenses
│   ├── previews/         # Design study render snapshots
│   ├── tools/            # Node & Python build, verification, lightmap baking, and GIS scripts
│   └── README.md         # Detailed scene guide, data sources, Blender & baking instructions
├── vercel.json           # Vercel static build settings and security/noindex headers
└── package.json          # Project scripts
```

---

## Deploying to GitHub & Vercel

> **Privacy Note:** This project includes real property coordinates, parcel boundaries, and proposed site layouts. Use a **private GitHub repository** and configure **Vercel Deployment Protection** if you want to restrict public access (`X-Robots-Tag: noindex` headers are configured in [vercel.json](vercel.json), which only block search engine indexing).

### 1. Push to GitHub

`.gitignore` and `.vercelignore` are preconfigured to exclude local build outputs (`dist/`), raw GIS shapefiles (`Resort_Complete/`, `resort-proposed-areas/`), Blender working files (`outputs/`), and the standalone offline HTML bundle.

```sh
git branch -M main
git add .
git status --short
git commit -m "Initial commit: Astam Resort 3D walkthrough"
```

Connect your remote repository and push `main` to GitHub.

### 2. Host on Vercel

Import the GitHub repository in Vercel with the root directory set to `./`. [vercel.json](vercel.json) automatically configures the build:

- **Framework Preset:** Other
- **Node.js Version:** 22.x (or newer)
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

No environment variables, API keys, or server runtimes are required.
