# Custom 3D Model Drop-In Folder

Place optional Blender / Mixamo `.glb` files in this folder to automatically replace the built-in stylized procedural meshes (no code changes needed):

| File | Replaces | Suggested Notes |
| --- | --- | --- |
| `avatar.glb` | Stylized player avatar | Facing `+Z`, origin at feet/seat base, height ~1.5 units. Suggested clip names: `Idle`, `Shake`, `Shocked`, `Point`, `Laugh`, `ThiefEscape`. |
| `hands.glb` | Shuffler's cupped hands | Centered at origin, cupped upward to hold chits inside. |
| `table.glb` | Central round wooden table | Tabletop surface aligned near `y = 0.78`, radius ~`1.65`. |
| `chair.glb` | Player chair | Facing `+Z`, seat height near `0.45`. |
| `revolver.glb` | Police first-person action prop | Barrel pointing `-Z` forward toward table center. |

When any `.glb` file is missing, `ModelSlot` cleanly falls back to the built-in procedural 3D meshes.
