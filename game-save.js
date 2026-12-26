const gameSaveDatabaseName = "the-clasico-careers";
const gameSaveModeLabels = { normal: "일반 모드", transfer: "이적 모드", league: "리그 모드" };
const gameSaveTypes = new Set(["initial", "manual", "auto"]);
const savedGameVersions = new Map();
let gameSaveDatabase;
let gameSaveQueue = Promise.resolve();

function currentGameRoundCount(progress) {
  if (progress.conferenceLeague) {
    return progress.conferenceLeague.playedMatchdays + progress.conferenceLeague.playoffRounds.length;
  }
  return progress.roundsPlayed + progress.knockoutStages.length;
}

function migrateGameSaves(transaction) {
  const games = transaction.objectStore("games");
  const seasons = transaction.objectStore("seasons");
  const settings = transaction.objectStore("settings");
  const slots = transaction.objectStore("slots");
  const slotGames = transaction.objectStore("slotGames");
  const slotSeasons = transaction.objectStore("slotSeasons");
  const legacyGames = games.getAll();

  legacyGames.onsuccess = () => {
    const records = new Map(legacyGames.result.filter(({ mode }) => Object.hasOwn(gameSaveModeLabels, mode))
      .map(record => [record.mode, { record, id: `legacy-${record.mode}`, seasonCount: 0, pastRounds: 0 }]));
    const archives = seasons.openCursor();
    archives.onsuccess = () => {
      const cursor = archives.result;
      if (!cursor) {
        for (const [mode, { record, id, seasonCount, pastRounds }] of records) {
          if (seasonCount !== record.seasonCount) {
            transaction.abort();
            return;
          }
          const progress = { ...record.progress };
          progress.saveRoundCount ??= pastRounds + currentGameRoundCount(progress);
          slots.add({
            id, mode, name: `${gameSaveModeLabels[mode]} · 기존 세이브`, season: progress.season,
            roundCount: progress.saveRoundCount, saveType: "auto", updatedAt: Date.now(),
            seasonCount, revision: record.revision
          });
          slotGames.add({ id, progress, transferState: record.transferState ?? null });
          games.delete(mode);
        }
        const activeMode = settings.get("activeMode");
        activeMode.onsuccess = () => {
          settings.put(records.get(activeMode.result)?.id ?? null, "activeSlotId");
          settings.delete("activeMode");
        };
        return;
      }

      const { mode, index, result } = cursor.value;
      const archive = records.get(mode);
      if (archive) {
        if (index !== archive.seasonCount || index >= archive.record.seasonCount || !result) {
          transaction.abort();
          return;
        }
        archive.seasonCount++;
        if (index < archive.record.progress.season - 1) archive.pastRounds += result.matchRounds.length;
        slotSeasons.add({ id: archive.id, index, result });
        cursor.delete();
      }
      cursor.continue();
    };
  };
}

function openGameSaveDatabase() {
  if (gameSaveDatabase) return gameSaveDatabase;

  const opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(gameSaveDatabaseName, 2);
    let blocked = false;
    request.onupgradeneeded = event => {
      const database = request.result;
      database.createObjectStore("slots", { keyPath: "id" });
      database.createObjectStore("slotGames", { keyPath: "id" });
      database.createObjectStore("slotSeasons", { keyPath: ["id", "index"] });
      if (event.oldVersion === 0) database.createObjectStore("settings");
      if (event.oldVersion === 1) migrateGameSaves(request.transaction);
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

function loadSaveBox() {
  return queueGameSave(async () => {
    const database = await openGameSaveDatabase();
    const transaction = database.transaction(["slots", "settings"], "readonly");
    const [slots, activeSlotId] = await Promise.all([
      gameSaveRequestResult(transaction.objectStore("slots").getAll()),
      gameSaveRequestResult(transaction.objectStore("settings").get("activeSlotId")),
      gameSaveTransactionDone(transaction)
    ]);
    slots.sort((a, b) => b.updatedAt - a.updatedAt);
    return { activeSlotId: slots.some(slot => slot.id === activeSlotId) ? activeSlotId : null, slots };
  });
}

function loadGameSlot(id) {
  return queueGameSave(async () => {
    const database = await openGameSaveDatabase();
    const transaction = database.transaction(["slots", "slotGames", "slotSeasons"], "readonly");
    const [slot, saved, archives] = await Promise.all([
      gameSaveRequestResult(transaction.objectStore("slots").get(id)),
      gameSaveRequestResult(transaction.objectStore("slotGames").get(id)),
      gameSaveRequestResult(transaction.objectStore("slotSeasons").getAll(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]))),
      gameSaveTransactionDone(transaction)
    ]);
    if (!slot || !saved) throw new Error("Game save slot is missing.");
    if (archives.length !== slot.seasonCount || archives.some(({ index, result }, position) => index !== position || !result)) {
      throw new Error("Game save archive is incomplete.");
    }
    const seasonResults = archives.map(({ result }) => result);
    savedGameVersions.set(id, { revision: slot.revision, seasonResults: seasonResults.slice() });
    return { slot, progress: { ...saved.progress, seasonResults }, transferState: saved.transferState };
  });
}

async function saveGameSlot(slot, progress, transferState = null, saveType = "auto") {
  const { id, mode, name } = slot;
  if (typeof id !== "string" || !id || !Object.hasOwn(gameSaveModeLabels, mode)
    || typeof name !== "string" || !name.trim() || !gameSaveTypes.has(saveType)) {
    throw new Error("Invalid game save slot.");
  }
  const { seasonResults, ...currentProgress } = progress;
  const snapshot = structuredClone({ progress: currentProgress, transferState });
  // A finished result stays immutable. A reset removes it and a replay creates a new object.
  const archive = seasonResults.slice();

  return queueGameSave(async () => {
    const database = await openGameSaveDatabase();
    const previous = savedGameVersions.get(id) ?? { revision: 0, seasonResults: [] };
    const revision = previous.revision + 1;
    const transaction = database.transaction(["slots", "slotGames", "slotSeasons", "settings"], "readwrite");
    const done = gameSaveTransactionDone(transaction);
    const savedSlots = transaction.objectStore("slots");
    const savedSeasons = transaction.objectStore("slotSeasons");
    const current = savedSlots.get(id);
    let metadata;
    let failure;
    current.onsuccess = () => {
      try {
        if ((current.result?.revision ?? 0) !== previous.revision) {
          const conflict = new Error("This slot was saved in another tab.");
          conflict.name = "SaveConflictError";
          throw conflict;
        }
        if (current.result && current.result.mode !== mode) throw new Error("Game save mode cannot change.");

        metadata = {
          id, mode, name, season: snapshot.progress.season, roundCount: snapshot.progress.saveRoundCount,
          updatedAt: Date.now(), saveType, seasonCount: archive.length, revision
        };
        savedSlots.put(metadata);
        transaction.objectStore("slotGames").put({ id, ...snapshot });
        for (const [index, result] of archive.entries()) {
          if (previous.seasonResults[index] !== result) savedSeasons.put({ id, index, result });
        }
        for (let index = archive.length; index < previous.seasonResults.length; index++) {
          savedSeasons.delete([id, index]);
        }
        transaction.objectStore("settings").put(id, "activeSlotId");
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
    savedGameVersions.set(id, { revision, seasonResults: archive });
    return metadata;
  });
}

async function saveGameSelection(id) {
  if (id !== null && (typeof id !== "string" || !id)) throw new Error("Invalid game save slot.");
  return queueGameSave(async () => {
    const database = await openGameSaveDatabase();
    const transaction = database.transaction(["slots", "settings"], "readwrite");
    const done = gameSaveTransactionDone(transaction);
    const settings = transaction.objectStore("settings");
    let missing = false;
    if (id === null) {
      settings.put(null, "activeSlotId");
    } else {
      const slot = transaction.objectStore("slots").getKey(id);
      slot.onsuccess = () => {
        if (slot.result === undefined) {
          missing = true;
          transaction.abort();
          return;
        }
        settings.put(id, "activeSlotId");
      };
    }
    try {
      await done;
    } catch (error) {
      if (missing) throw new Error("Game save slot is missing.");
      throw error;
    }
  });
}
