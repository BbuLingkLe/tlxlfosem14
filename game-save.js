const gameSaveDatabaseName = "the-clasico-careers";
const gameSaveModes = new Set(["normal", "transfer", "league"]);
const savedGameVersions = new Map();
let gameSaveDatabase;
let gameSaveQueue = Promise.resolve();

function openGameSaveDatabase() {
  if (gameSaveDatabase) return gameSaveDatabase;

  const opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(gameSaveDatabaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore("games", { keyPath: "mode" });
      database.createObjectStore("seasons", { keyPath: ["mode", "index"] });
      database.createObjectStore("settings");
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Game save database is blocked by another tab."));
    };
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      database.onversionchange = () => {
        database.close();
        gameSaveDatabase = undefined;
      };
      resolve(database);
    };
  });
  gameSaveDatabase = opening.catch(error => {
    gameSaveDatabase = undefined;
    throw error;
  });
  return gameSaveDatabase;
}

function queueGameSave(action) {
  const pending = gameSaveQueue.then(action);
  gameSaveQueue = pending.catch(() => {});
  return pending;
}

function gameSaveRequestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function gameSaveTransactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Game save transaction aborted."));
  });
}

function loadGameSaves() {
  return queueGameSave(async () => {
    const database = await openGameSaveDatabase();
    const transaction = database.transaction(["games", "seasons", "settings"], "readonly");
    const [records, seasons, activeMode] = await Promise.all([
      gameSaveRequestResult(transaction.objectStore("games").getAll()),
      gameSaveRequestResult(transaction.objectStore("seasons").getAll()),
      gameSaveRequestResult(transaction.objectStore("settings").get("activeMode")),
      gameSaveTransactionDone(transaction)
    ]);

    const archives = new Map();
    for (const { mode, index, result } of seasons) {
      if (!archives.has(mode)) archives.set(mode, []);
      archives.get(mode)[index] = result;
    }

    const games = new Map();
    const versions = new Map();
    let transferState = null;
    for (const record of records) {
      if (!gameSaveModes.has(record.mode)) continue;
      const seasonResults = archives.get(record.mode) ?? [];
      if (seasonResults.length !== record.seasonCount || seasonResults.includes(undefined)) {
        throw new Error("Game save archive is incomplete.");
      }
      games.set(record.mode, { ...record.progress, seasonResults });
      versions.set(record.mode, { revision: record.revision, seasonResults: seasonResults.slice() });
      if (record.mode === "transfer") transferState = record.transferState ?? null;
    }
    savedGameVersions.clear();
    for (const [mode, version] of versions) savedGameVersions.set(mode, version);
    return { activeMode: games.has(activeMode) ? activeMode : null, games, transferState };
  });
}

async function saveGameProgress(mode, progress, transferState = null) {
  if (!gameSaveModes.has(mode)) throw new Error("Unknown game save mode.");
  const { seasonResults, ...currentProgress } = progress;
  const snapshot = structuredClone({ progress: currentProgress, transferState });
  // A finished result stays immutable. A reset removes it and a replay creates a new object.
  const archive = seasonResults.slice();

  return queueGameSave(async () => {
    const database = await openGameSaveDatabase();
    const previous = savedGameVersions.get(mode) ?? { revision: 0, seasonResults: [] };
    const revision = previous.revision + 1;
    const transaction = database.transaction(["games", "seasons", "settings"], "readwrite");
    const done = gameSaveTransactionDone(transaction);
    const savedGames = transaction.objectStore("games");
    const savedSeasons = transaction.objectStore("seasons");
    const savedSettings = transaction.objectStore("settings");
    const current = savedGames.get(mode);
    let failure;
    current.onsuccess = () => {
      try {
        if ((current.result?.revision ?? 0) !== previous.revision) {
          const conflict = new Error("This mode was saved in another tab.");
          conflict.name = "SaveConflictError";
          throw conflict;
        }
        savedGames.put({ mode, revision, seasonCount: archive.length, ...snapshot });
        for (const [index, result] of archive.entries()) {
          if (previous.seasonResults[index] !== result) savedSeasons.put({ mode, index, result });
        }
        for (let index = archive.length; index < previous.seasonResults.length; index++) {
          savedSeasons.delete([mode, index]);
        }
        savedSettings.put(mode, "activeMode");
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    try {
      await done;
    } catch (error) {
      throw failure ?? error;
    }
    savedGameVersions.set(mode, { revision, seasonResults: archive });
  });
}

async function saveGameSelection(mode) {
  if (mode !== null && !gameSaveModes.has(mode)) throw new Error("Unknown game save mode.");
  return queueGameSave(async () => {
    const database = await openGameSaveDatabase();
    const transaction = database.transaction("settings", "readwrite");
    const done = gameSaveTransactionDone(transaction);
    transaction.objectStore("settings").put(mode, "activeMode");
    await done;
  });
}
