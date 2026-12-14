/**
 * アプリケーション状態管理・UI描画・イベント制御
 */
const state = {
  characters: JSON.parse(JSON.stringify(INITIAL_CHARACTERS)),
  myId: "kaoru",
  partnerId: "keika",
  threadId: "kaoru-keika",
  threadTitle: "かおる × 佳華",
  sceneId: "hakone-aquarium-plan",
  sceneTitle: "箱根旅行の相談と水族館",
  outputFormat: "logs",
  activeTab: "json",
  options: {
    includeTimestamp: true,
    keepDuplicateTimestamp: true,
    parseHonshin: false,
  },
  lastGeneratedLogs: [],
  lastFormattedJson: "",
};

const el = {
  inputMyId: document.getElementById("inputMyId"),
  inputPartnerId: document.getElementById("inputPartnerId"),
  inputMyName: document.getElementById("inputMyName"),
  inputPartnerName: document.getElementById("inputPartnerName"),
  quickMyIdChips: document.getElementById("quickMyIdChips"),
  quickPartnerIdChips: document.getElementById("quickPartnerIdChips"),
  btnToggleCharManager: document.getElementById("btnToggleCharManager"),
  charManagerPanel: document.getElementById("charManagerPanel"),
  characterListChips: document.getElementById("characterListChips"),
  charInputId: document.getElementById("charInputId"),
  charInputName: document.getElementById("charInputName"),
  charInputAvatar: document.getElementById("charInputAvatar"),
  btnResetCharForm: document.getElementById("btnResetCharForm"),
  btnSaveCharacter: document.getElementById("btnSaveCharacter"),
  inputThreadId: document.getElementById("inputThreadId"),
  inputThreadTitle: document.getElementById("inputThreadTitle"),
  inputSceneId: document.getElementById("inputSceneId"),
  inputSceneTitle: document.getElementById("inputSceneTitle"),
  optIncludeTimestamp: document.getElementById("optIncludeTimestamp"),
  optKeepDuplicateTimestamp: document.getElementById(
    "optKeepDuplicateTimestamp",
  ),
  optParseHonshin: document.getElementById("optParseHonshin"),
  rawLogInput: document.getElementById("rawLogInput"),
  logStatsBadge: document.getElementById("logStatsBadge"),
  detectedSpeakersHint: document.getElementById("detectedSpeakersHint"),
  selectOutputFormat: document.getElementById("selectOutputFormat"),
  jsonOutputCode: document.getElementById("jsonOutputCode"),
  previewContainer: document.getElementById("previewContainer"),
  panelJson: document.getElementById("panelJson"),
  panelPreview: document.getElementById("panelPreview"),
  tabButtons: document.querySelectorAll(".tab-btn"),
  countTotal: document.getElementById("countTotal"),
  countMessage: document.getElementById("countMessage"),
  countScene: document.getElementById("countScene"),
  countHonshinWrap: document.getElementById("countHonshinWrap"),
  countHonshin: document.getElementById("countHonshin"),
  legendMyName: document.getElementById("legendMyName"),
  legendPartnerName: document.getElementById("legendPartnerName"),
  btnConvert: document.getElementById("btnConvert"),
  btnLoadSample: document.getElementById("btnLoadSample"),
  btnClearLog: document.getElementById("btnClearLog"),
  btnCopyJson: document.getElementById("btnCopyJson"),
  btnDownloadJson: document.getElementById("btnDownloadJson"),
  toastContainer: document.getElementById("toastContainer"),
};

function showToast(message, type = "info") {
  const toast = document.createElement("div");
  const colorClass =
    type === "success"
      ? "bg-emerald-600 text-white"
      : type === "error"
        ? "bg-rose-600 text-white"
        : "bg-slate-800 text-white";

  toast.className = `${colorClass} px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold transition-all duration-200 pointer-events-auto`;
  toast.textContent = message;
  el.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    setTimeout(() => toast.remove(), 220);
  }, 2400);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * 入力されたIDまたは表示名からキャラクターIDを確定する（無ければ仮登録）
 */
function ensureCharacterFromInput(rawValue, fallbackId) {
  const trimmed = String(rawValue || "").trim();
  if (!trimmed) return fallbackId;

  if (state.characters[trimmed]) {
    return trimmed;
  }

  for (const charObj of Object.values(state.characters)) {
    if (charObj.name === trimmed) {
      return charObj.id;
    }
  }

  const lower = trimmed.toLowerCase();
  if (state.characters[lower]) {
    return lower;
  }

  const newId = trimmed.replace(/\s+/g, "_");
  state.characters[newId] = {
    id: newId,
    name: trimmed,
    avatarUrl: `images/${newId}.png`,
  };
  return newId;
}

function applyParticipantPair(rawId, rawName, fallbackId) {
  const cleanId = String(rawId || "")
    .trim()
    .replace(/\s+/g, "_");
  const cleanName = String(rawName || "").trim();

  if (!cleanId && !cleanName) {
    return fallbackId;
  }

  // IDが空で表記だけ入力された場合
  if (!cleanId && cleanName) {
    const existingByName = Object.values(state.characters).find(
      (c) => c.name === cleanName,
    );
    if (existingByName) return existingByName.id;

    const generatedId = cleanName.replace(/\s+/g, "_");
    state.characters[generatedId] = {
      id: generatedId,
      name: cleanName,
      avatarUrl: `images/${generatedId}.png`,
    };
    return generatedId;
  }

  // IDがある場合：既存キャラがあれば名前を更新（表記が空なら既存名かIDを維持）
  const prev = state.characters[cleanId];
  const resolvedName = cleanName || prev?.name || cleanId;
  state.characters[cleanId] = {
    id: cleanId,
    name: resolvedName,
    avatarUrl: prev?.avatarUrl || `images/${cleanId}.png`,
  };
  return cleanId;
}

function renderQuickChips(containerEl, activeId, targetRole) {
  const charEntries = Object.values(state.characters);

  containerEl.innerHTML = charEntries
    .map((c) => {
      const isSelected = c.id === activeId;
      const activeStyle =
        targetRole === "me"
          ? "bg-indigo-600 text-white border-indigo-600"
          : "bg-rose-600 text-white border-rose-600";
      const idleStyle =
        "bg-white text-slate-600 border-slate-200 hover:bg-slate-100";

      return `
        <button
          type="button"
          data-role="${targetRole}"
          data-char-id="${escapeHtml(c.id)}"
          class="quick-id-chip px-2 py-0.5 rounded-md border text-[11px] font-medium transition ${
            isSelected ? activeStyle : idleStyle
          }"
          title="${escapeHtml(c.name)} (${escapeHtml(c.id)})"
        >
          ${escapeHtml(c.name)}
        </button>
      `;
    })
    .join("");
}

function renderCharacterSelects() {
  const charEntries = Object.values(state.characters);

  if (state.myId === state.partnerId && charEntries.length > 1) {
    const alternative = charEntries.find((c) => c.id !== state.myId);
    if (alternative) {
      state.partnerId = alternative.id;
    }
  }

  const myChar = state.characters[state.myId];
  const partnerChar = state.characters[state.partnerId];

  el.inputMyId.value = state.myId;
  el.inputMyName.value = myChar?.name || state.myId;
  el.inputPartnerId.value = state.partnerId;
  el.inputPartnerName.value = partnerChar?.name || state.partnerId;

  renderQuickChips(el.quickMyIdChips, state.myId, "me");
  renderQuickChips(el.quickPartnerIdChips, state.partnerId, "partner");
  renderCharacterChips();
  updateLegends();
}

function renderCharacterChips() {
  const charEntries = Object.values(state.characters);
  el.characterListChips.innerHTML = charEntries
    .map((c) => {
      const isMe = c.id === state.myId;
      const isPartner = c.id === state.partnerId;
      const badge = isMe
        ? `<span class="ml-1 px-1.5 py-0.2 rounded bg-indigo-600 text-white text-[10px]">自分</span>`
        : isPartner
          ? `<span class="ml-1 px-1.5 py-0.2 rounded bg-rose-500 text-white text-[10px]">相手</span>`
          : "";

      return `
        <button
          type="button"
          data-edit-char="${escapeHtml(c.id)}"
          class="char-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50 text-xs text-slate-700 transition"
          title="クリックして編集"
        >
          <span class="font-semibold">${escapeHtml(c.name)}</span>
          <span class="code-font text-[11px] text-slate-400">${escapeHtml(c.id)}</span>
          ${badge}
        </button>
      `;
    })
    .join("");

  el.characterListChips.querySelectorAll(".char-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-edit-char");
      const target = state.characters[id];
      if (target) {
        el.charInputId.value = target.id;
        el.charInputName.value = target.name;
        el.charInputAvatar.value = target.avatarUrl || "";
      }
    });
  });
}

function updateLegends() {
  const myChar = state.characters[state.myId];
  const partnerChar = state.characters[state.partnerId];
  el.legendMyName.textContent = myChar
    ? `${myChar.name} (${myChar.id})`
    : state.myId;
  el.legendPartnerName.textContent = partnerChar
    ? `${partnerChar.name} (${partnerChar.id})`
    : state.partnerId;
}

function updateInputStats() {
  const text = el.rawLogInput.value;
  const lines = text ? text.split("\n").length : 0;
  el.logStatsBadge.textContent = `${lines.toLocaleString()} 行`;

  const foundNames = new Set();
  for (const line of text.split("\n")) {
    const m = matchMessageHeader(line, state);
    if (m && m.speaker) {
      foundNames.add(m.speaker);
    }
  }
  el.detectedSpeakersHint.textContent =
    foundNames.size > 0
      ? `検出された話者: ${Array.from(foundNames).join(" / ")}`
      : "";
}

function updateCounts(logs) {
  const total = logs.length;
  const msgCount = logs.filter((l) => l.type === "message").length;
  const sceneCount = logs.filter((l) => l.type === "scene").length;
  const honshinCount = logs.filter((l) => l.type === "honshin").length;

  el.countTotal.textContent = total;
  el.countMessage.textContent = msgCount;
  el.countScene.textContent = sceneCount;

  if (honshinCount > 0) {
    el.countHonshinWrap.classList.remove("hidden");
    el.countHonshin.textContent = honshinCount;
  } else {
    el.countHonshinWrap.classList.add("hidden");
  }
}

function renderPreview(logs) {
  if (!logs || logs.length === 0) {
    el.previewContainer.innerHTML = `
      <div class="h-full flex flex-col items-center justify-center text-center text-slate-400 py-12">
        <p class="text-sm font-medium">変換されたログがありません</p>
        <p class="text-xs mt-1">左側のログを入力して「JSONに変換」を押してください。</p>
      </div>
    `;
    return;
  }

  const myChar = state.characters[state.myId] || {
    id: state.myId,
    name: state.myId,
  };
  const partnerChar = state.characters[state.partnerId] || {
    id: state.partnerId,
    name: state.partnerId,
  };

  el.previewContainer.innerHTML = logs
    .map((log, index) => {
      const numBadge = `<span class="code-font text-[10px] text-slate-400">#${index + 1}</span>`;
      const tsBadge = log.timestamp
        ? `<span class="code-font text-[10px] text-slate-400">${escapeHtml(log.timestamp)}</span>`
        : "";

      if (log.type === "scene") {
        return `
          <div class="rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs text-rose-950 shadow-2xs">
            <div class="flex items-center justify-between gap-2 mb-1">
              <span class="inline-flex items-center gap-1.5 font-bold text-[11px] text-rose-700">
                <span class="px-1.5 py-0.5 rounded bg-rose-200/80 text-rose-800 code-font text-[10px]">type: "scene"</span>
                状況説明（単独分離）
              </span>
              <div class="flex items-center gap-2">${tsBadge}${numBadge}</div>
            </div>
            <p class="leading-relaxed whitespace-pre-wrap">${escapeHtml(log.text)}</p>
          </div>
        `;
      }

      if (log.type === "honshin") {
        return `
          <div class="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
            <div class="flex items-center justify-between gap-2 mb-1">
              <span class="inline-flex items-center gap-1.5 font-bold text-[11px] text-amber-800">
                <span class="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900 code-font text-[10px]">type: "honshin"</span>
                ${escapeHtml(log.characterId)}
              </span>
              <div class="flex items-center gap-2">${tsBadge}${numBadge}</div>
            </div>
            <p class="leading-relaxed whitespace-pre-wrap">${escapeHtml(log.text)}</p>
          </div>
        `;
      }

      const isMe = log.senderId === state.myId;
      const senderObj = isMe ? myChar : partnerChar;
      const senderName = senderObj.name || log.senderId;

      if (isMe) {
        return `
          <div class="flex flex-col items-end">
            <div class="flex items-center gap-1.5 mb-1 px-1">
              ${numBadge}
              ${tsBadge}
              <span class="code-font text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 font-semibold">
                message / ${escapeHtml(log.senderId)}
              </span>
              <span class="text-xs font-semibold text-slate-700">${escapeHtml(senderName)}</span>
            </div>
            <div class="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tr-sm bg-indigo-600 text-white px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-xs whitespace-pre-wrap">${escapeHtml(
              log.text,
            )}</div>
          </div>
        `;
      }

      return `
        <div class="flex flex-col items-start">
          <div class="flex items-center gap-1.5 mb-1 px-1">
            <span class="text-xs font-semibold text-slate-700">${escapeHtml(senderName)}</span>
            <span class="code-font text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
              message / ${escapeHtml(log.senderId)}
            </span>
            ${tsBadge}
            ${numBadge}
          </div>
          <div class="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tl-sm bg-white border border-slate-200 text-slate-800 px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-2xs whitespace-pre-wrap">${escapeHtml(
            log.text,
          )}</div>
        </div>
      `;
    })
    .join("");
}

function runConversion(notify = false) {
  try {
    state.myId = applyParticipantPair(
      el.inputMyId.value,
      el.inputMyName.value,
      state.myId,
    );
    state.partnerId = applyParticipantPair(
      el.inputPartnerId.value,
      el.inputPartnerName.value,
      state.partnerId,
    );
    state.threadId = el.inputThreadId.value;
    state.threadTitle = el.inputThreadTitle.value;
    state.sceneId = el.inputSceneId.value;
    state.sceneTitle = el.inputSceneTitle.value;
    state.options.includeTimestamp = el.optIncludeTimestamp.checked;
    state.options.keepDuplicateTimestamp = el.optKeepDuplicateTimestamp.checked;
    state.options.parseHonshin = el.optParseHonshin.checked;

    const logs = parseRawLogToChatLogs(el.rawLogInput.value, state);
    state.lastGeneratedLogs = logs;

    const outputObj = buildFormattedOutput(logs, state);
    const formattedJson = JSON.stringify(outputObj, null, 2);
    state.lastFormattedJson = formattedJson;

    el.jsonOutputCode.textContent = formattedJson;
    updateCounts(logs);
    renderPreview(logs);

    if (notify) {
      showToast(`JSON変換完了（全 ${logs.length} 件のログを生成）`, "success");
    }
  } catch (err) {
    console.error("変換エラー:", err);
    showToast("ログの変換中にエラーが発生しました", "error");
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  el.tabButtons.forEach((btn) => {
    const active = btn.getAttribute("data-tab") === tabName;
    btn.className = active
      ? "tab-btn px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-white text-indigo-600 shadow-xs transition"
      : "tab-btn px-3.5 py-1.5 text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition";
  });

  if (tabName === "json") {
    el.panelJson.classList.remove("hidden");
    el.panelPreview.classList.add("hidden");
  } else {
    el.panelJson.classList.add("hidden");
    el.panelPreview.classList.remove("hidden");
  }
}

function copyJsonToClipboard() {
  const text = state.lastFormattedJson || el.jsonOutputCode.textContent;
  if (!text) {
    showToast("コピーするJSONがありません", "error");
    return;
  }

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard
      .writeText(text)
      .then(() => showToast("JSONをクリップボードにコピーしました", "success"))
      .catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const tempArea = document.createElement("textarea");
  tempArea.value = text;
  tempArea.style.position = "fixed";
  tempArea.style.opacity = "0";
  document.body.appendChild(tempArea);
  tempArea.select();
  try {
    document.execCommand("copy");
    showToast("JSONをクリップボードにコピーしました", "success");
  } catch (e) {
    showToast("コピーに失敗しました", "error");
  } finally {
    document.body.removeChild(tempArea);
  }
}

function downloadJsonFile() {
  const text = state.lastFormattedJson || el.jsonOutputCode.textContent;
  if (!text) {
    showToast("ダウンロードするJSONがありません", "error");
    return;
  }

  const fileNameBase =
    state.outputFormat === "scene"
      ? state.sceneId.trim() || "scene"
      : state.outputFormat === "thread"
        ? state.threadId.trim() || "thread"
        : `${state.myId}-${state.partnerId}-logs`;

  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileNameBase}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`${fileNameBase}.json をダウンロードしました`, "success");
}

function handleSaveCharacter() {
  const rawId = el.charInputId.value.trim();
  const name = el.charInputName.value.trim();
  const avatarUrl = el.charInputAvatar.value.trim() || `images/${rawId}.png`;

  if (!rawId || !name) {
    showToast("キャラクターのIDと表示名を入力してください", "error");
    return;
  }

  const id = rawId.replace(/\s+/g, "_");
  state.characters[id] = { id, name, avatarUrl };

  renderCharacterSelects();
  showToast(`キャラクター「${name} (${id})」を保存しました`, "success");
  runConversion(false);
}

function loadSamplePreset() {
  state.characters = JSON.parse(JSON.stringify(INITIAL_CHARACTERS));
  state.myId = "kaoru";
  state.partnerId = "keika";

  el.rawLogInput.value = SAMPLE_LOG_TEXT;

  renderCharacterSelects();
  syncMetaFromParticipants();
  updateInputStats();
  runConversion(false);
}

function initEvents() {
  el.btnToggleCharManager.addEventListener("click", () => {
    el.charManagerPanel.classList.toggle("hidden");
  });

  el.btnSaveCharacter.addEventListener("click", handleSaveCharacter);

  el.btnResetCharForm.addEventListener("click", () => {
    el.charInputId.value = "";
    el.charInputName.value = "";
    el.charInputAvatar.value = "";
  });

  el.selectOutputFormat.addEventListener("change", () => {
    state.outputFormat = el.selectOutputFormat.value;
    runConversion(false);
  });

  el.tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab(btn.getAttribute("data-tab"));
    });
  });

  el.rawLogInput.addEventListener("input", () => {
    updateInputStats();
  });

  [
    el.inputThreadId,
    el.inputThreadTitle,
    el.inputSceneId,
    el.inputSceneTitle,
    el.optIncludeTimestamp,
    el.optKeepDuplicateTimestamp,
    el.optParseHonshin,
  ].forEach((ctrl) => {
    ctrl.addEventListener("change", () => runConversion(false));
  });

  el.btnConvert.addEventListener("click", () => runConversion(true));

  el.btnLoadSample.addEventListener("click", () => {
    loadSamplePreset();
    showToast("サンプルログと初期キャラクターを復元しました", "info");
  });

  el.btnClearLog.addEventListener("click", () => {
    el.rawLogInput.value = "";
    updateInputStats();
    runConversion(false);
    showToast("ログ入力欄をクリアしました", "info");
  });

  el.btnCopyJson.addEventListener("click", copyJsonToClipboard);
  el.btnDownloadJson.addEventListener("click", downloadJsonFile);

  const applyMyInput = () => {
    state.myId = applyParticipantPair(
      el.inputMyId.value,
      el.inputMyName.value,
      state.myId,
    );
    renderCharacterSelects();
    syncMetaFromParticipants();
    runConversion(false);
  };

  const applyPartnerInput = () => {
    state.partnerId = applyParticipantPair(
      el.inputPartnerId.value,
      el.inputPartnerName.value,
      state.partnerId,
    );
    renderCharacterSelects();
    syncMetaFromParticipants();
    runConversion(false);
  };

  const handleQuickChipClick = (e) => {
    const btn = e.target.closest(".quick-id-chip");
    if (!btn) return;
    const role = btn.getAttribute("data-role");
    const charId = btn.getAttribute("data-char-id");
    if (!charId) return;

    if (role === "me") {
      state.myId = charId;
      el.inputMyId.value = charId;
    } else if (role === "partner") {
      state.partnerId = charId;
      el.inputPartnerId.value = charId;
    }
    renderCharacterSelects();
    syncMetaFromParticipants();
    runConversion(false);
  };

  el.quickMyIdChips.addEventListener("click", handleQuickChipClick);
  el.quickPartnerIdChips.addEventListener("click", handleQuickChipClick);

  el.inputMyId.addEventListener("change", applyMyInput);
  el.inputMyName.addEventListener("change", applyMyInput);
  el.inputPartnerId.addEventListener("change", applyPartnerInput);
  el.inputPartnerName.addEventListener("change", applyPartnerInput);

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      runConversion(true);
    }
  });
}

function syncMetaFromParticipants() {
  const myChar = state.characters[state.myId] || {
    id: state.myId,
    name: state.myId,
  };
  const partnerChar = state.characters[state.partnerId] || {
    id: state.partnerId,
    name: state.partnerId,
  };

  const myName = myChar.name || state.myId;
  const partnerName = partnerChar.name || state.partnerId;

  state.threadId = `${state.myId}-${state.partnerId}`;
  state.threadTitle = `${myName} × ${partnerName}`;
  state.sceneId = `new-scene-${state.myId}-${state.partnerId}`;
  state.sceneTitle = `${myName} × ${partnerName}の恋愛`;

  el.inputThreadId.value = state.threadId;
  el.inputThreadTitle.value = state.threadTitle;
  el.inputSceneId.value = state.sceneId;
  el.inputSceneTitle.value = state.sceneTitle;
}

window.addEventListener("DOMContentLoaded", () => {
  initEvents();
  loadSamplePreset();
});
