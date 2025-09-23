async function migrateScionActorsInFolder() {
  // Buscar carpeta raíz "Scion"
  const root = game.folders.find(f => f.type === "Actor" && f.name === "Scion");
  if (!root) {
    console.warn("⚠️ Carpeta 'Scion' no encontrada.");
    return;
  }

  // Recolectar carpeta raíz + todas las subcarpetas
  function collectFolders(folder) {
    let all = [folder];
    for (let child of folder.children) {
      all = all.concat(collectFolders(child));
    }
    return all;
  }
  const folders = collectFolders(root);

  // Recolectar actores en todas esas carpetas (solo Actor docs)
  const actors = folders.flatMap(f => f.contents).filter(a => a instanceof Actor);

  console.log(`🔎 Encontrados ${actors.length} actores en 'Scion' y subcarpetas.`);

  const mapping = {
    skills_physical: "skills_scion_1",
    skills_social:   "skills_scion_2",
    skills_mental:   "skills_scion_3"
  };

  let updated = [];

  for (let actor of actors) {
    if (!actor.system) continue; // seguridad extra
    if (actor.system?.characterType !== "Scion") continue;

    const sys = actor.system;
    const updateData = {};

    for (const [oldKey, newKey] of Object.entries(mapping)) {
      if (sys[oldKey]) {
        updateData[`system.${newKey}`] = foundry.utils.deepClone(sys[oldKey]);
      }
    }

    if (Object.keys(updateData).length > 0) {
      await actor.update(updateData);
      updated.push(actor.name);
      console.log(`✅ Migrado: ${actor.name}`);
    }
  }

  console.log(`🏁 Migración completada. Actores actualizados: ${updated.length}`);
}

migrateScionActorsInFolder();
