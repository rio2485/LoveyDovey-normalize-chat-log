/**
 * 表示名またはIDからキャラクターIDを解決する
 */
function resolveSpeakerId(rawSpeaker, state) {
  const cleaned = rawSpeaker.trim();
  if (!cleaned) return state.partnerId;

  if (state.characters[cleaned]) {
    return cleaned;
  }

  for (const charObj of Object.values(state.characters)) {
    if (charObj.name === cleaned) {
      return charObj.id;
    }
  }

  const lower = cleaned.toLowerCase();
  if (state.characters[lower]) {
    return lower;
  }

  return state.partnerId;
}

/**
 * ヘッダー行や区切り行（==== 等）を判定する
 */
function isHeaderOrSeparatorLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^[=\-*_~#]{4,}$/.test(trimmed)) return true;
  if (/^AI生成コンテンツ$/i.test(trimmed)) return true;
  if (
    /^\d{4}[./-]\d{1,2}[./-]\d{1,2}(\s+\d{1,2}:\d{2}(:\d{2})?)?$/.test(trimmed)
  )
    return true;
  if (/^[^\[:：]+\s+[-—–－]\s+[^\]:：]+$/.test(trimmed)) return true;
  return false;
}

/**
 * パース前にテキスト内の不可視文字（ゼロ幅スペース等）と改行コードを正規化する
 */
function normalizeRawText(rawText) {
  return String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");
}

/**
 * 行頭のタイムスタンプとキャラクター名を解析する
 */
function matchMessageHeader(line, state) {
  const normalizedLine = line.replace(/[\u200B-\u200D\uFEFF]/g, "").trimStart();

  const tsPattern =
    /^(?:\[(\d{4}[-/]\d{1,2}[-/]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}:\d{2}(?::\d{2})?)\]|(\d{4}[-/]\d{1,2}[-/]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?))\s*([^:：\r\n]{1,24})[:：]\s*(.*)$/;
  const m1 = normalizedLine.match(tsPattern);
  if (m1) {
    const timestamp = (m1[1] || m1[2] || "").trim();
    const speaker = (m1[3] || "").trim();
    const body = m1[4] ?? "";
    return { timestamp, speaker, body };
  }

  if (!normalizedLine.startsWith("[")) {
    const plainPattern = /^([^:：\r\n]{1,20})[:：]\s+(.*)$/;
    const m2 = normalizedLine.match(plainPattern);
    if (m2) {
      const speaker = m2[1].trim();
      const body = m2[2] ?? "";
      const resolved = resolveSpeakerId(speaker, state);
      if (state.characters[resolved] || speaker.length <= 12) {
        return { timestamp: "", speaker, body };
      }
    }
  }

  return null;
}

/**
 * 相手（partnerId）の本文を解析し、状況説明（scene）と会話（message）に分割する
 */
function splitPartnerBodyIntoLogs(
  rawBody,
  timestamp,
  state,
  speakerId = state.partnerId,
) {
  const results = [];
  const text = rawBody.replace(/\r\n/g, "\n");

  const tokenRegex = /\*([\s\S]*?)\*/g;
  let lastIndex = 0;
  let match;

  const pushSpeechChunk = (chunkText) => {
    const cleaned = chunkText
      .split("\n")
      .map((l) => l.trim())
      .filter((l, idx, arr) => {
        if (l !== "") return true;
        if (idx === 0 || idx === arr.length - 1) return false;
        return arr[idx - 1].trim() !== "";
      })
      .join("\n")
      .trim();

    if (!cleaned) return;

    if (
      state.options.parseHonshin &&
      /^(?:【本心】|\[本心\]|本心[:：])\s*/.test(cleaned)
    ) {
      const honshinText = cleaned
        .replace(/^(?:【本心】|\[本心\]|本心[:：])\s*/, "")
        .trim();
      const entry = {
        type: "honshin",
        characterId: speakerId,
        text: honshinText,
      };
      if (state.options.includeTimestamp && timestamp) {
        entry.timestamp = timestamp;
      }
      results.push(entry);
      return;
    }

    const msgEntry = {
      type: "message",
      senderId: speakerId,
      text: cleaned,
    };
    if (state.options.includeTimestamp && timestamp) {
      msgEntry.timestamp = timestamp;
    }
    results.push(msgEntry);
  };

  const pushSceneChunk = (sceneRaw) => {
    let sceneText = sceneRaw.trim();
    if (/^\([\s\S]*\)$/.test(sceneText)) {
      sceneText = sceneText.slice(1, -1).trim();
    }
    sceneText = sceneText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join(" ");

    if (!sceneText) return;

    const sceneEntry = {
      type: "scene",
      text: sceneText,
    };
    if (state.options.includeTimestamp && timestamp) {
      sceneEntry.timestamp = timestamp;
    }
    results.push(sceneEntry);
  };

  while ((match = tokenRegex.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    if (before.trim()) {
      pushSpeechChunk(before);
    }
    pushSceneChunk(match[1]);
    lastIndex = tokenRegex.lastIndex;
  }

  const remaining = text.slice(lastIndex);
  if (remaining.trim()) {
    pushSpeechChunk(remaining);
  }

  return results;
}

/**
 * 自分（myId）の本文を改行保持の1つの message として整形する
 */
function formatMyBodyAsMessage(rawBody, timestamp, state) {
  const normalized = rawBody.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;

  const trimmedText = lines
    .slice(start, end)
    .map((l) => l.replace(/[ \t]+$/g, ""))
    .join("\n");

  if (!trimmedText) return [];

  if (
    state.options.parseHonshin &&
    /^(?:【本心】|\[本心\]|本心[:：])\s*/.test(trimmedText)
  ) {
    const honshinText = trimmedText
      .replace(/^(?:【本心】|\[本心\]|本心[:：])\s*/, "")
      .trim();
    const entry = {
      type: "honshin",
      characterId: state.myId,
      text: honshinText,
    };
    if (state.options.includeTimestamp && timestamp) {
      entry.timestamp = timestamp;
    }
    return [entry];
  }

  const msgEntry = {
    type: "message",
    senderId: state.myId,
    text: trimmedText,
  };
  if (state.options.includeTimestamp && timestamp) {
    msgEntry.timestamp = timestamp;
  }
  return [msgEntry];
}

/**
 * 生ログテキスト全体をパースして ChatLog[] を生成する
 */
function parseRawLogToChatLogs(rawText, state) {
  const lines = normalizeRawText(rawText).split("\n");
  const blocks = [];
  let currentBlock = null;
  let lastSeenTimestamp = "";

  for (const line of lines) {
    if (isHeaderOrSeparatorLine(line)) {
      continue;
    }

    const headerMatch = matchMessageHeader(line, state);
    if (headerMatch) {
      if (currentBlock) {
        blocks.push(currentBlock);
      }

      const speakerId = resolveSpeakerId(headerMatch.speaker, state);
      let ts = headerMatch.timestamp;

      if (!ts && state.options.keepDuplicateTimestamp && lastSeenTimestamp) {
        ts = lastSeenTimestamp;
      } else if (ts) {
        lastSeenTimestamp = ts;
      }

      currentBlock = {
        speakerId,
        rawSpeaker: headerMatch.speaker,
        timestamp: ts,
        bodyLines: [headerMatch.body],
      };
    } else if (currentBlock) {
      currentBlock.bodyLines.push(line);
    } else if (line.trim() !== "") {
      currentBlock = {
        speakerId: state.partnerId,
        rawSpeaker: state.characters[state.partnerId]?.name || state.partnerId,
        timestamp: lastSeenTimestamp,
        bodyLines: [line],
      };
    }
  }

  if (currentBlock) {
    blocks.push(currentBlock);
  }

  const logs = [];
  let prevTimestamp = "";

  for (const block of blocks) {
    const joinedBody = block.bodyLines.join("\n");
    let effectiveTs = block.timestamp;

    if (
      !state.options.keepDuplicateTimestamp &&
      effectiveTs &&
      effectiveTs === prevTimestamp
    ) {
      effectiveTs = "";
    }
    if (block.timestamp) {
      prevTimestamp = block.timestamp;
    }

    if (block.speakerId === state.myId) {
      logs.push(...formatMyBodyAsMessage(joinedBody, effectiveTs, state));
    } else {
      const partnerLogs = splitPartnerBodyIntoLogs(
        joinedBody,
        effectiveTs,
        state,
        block.speakerId || state.partnerId,
      );
      logs.push(...partnerLogs);
    }
  }

  return logs;
}

/**
 * 選択中の出力形式に合わせてオブジェクトを構築する
 */
function buildFormattedOutput(logs, state) {
  if (state.outputFormat === "scene") {
    return {
      id: state.sceneId.trim() || "scene-1",
      title: state.sceneTitle.trim() || "無題のシーン",
      logs,
    };
  }

  if (state.outputFormat === "thread") {
    const participants = Array.from(
      new Set([state.myId, state.partnerId].filter(Boolean)),
    );
    return {
      id: state.threadId.trim() || `${state.myId}-${state.partnerId}`,
      title:
        state.threadTitle.trim() ||
        `${state.characters[state.myId]?.name || state.myId} × ${
          state.characters[state.partnerId]?.name || state.partnerId
        }`,
      myId: state.myId,
      participantIds: participants,
      scenes: [
        {
          id: state.sceneId.trim() || "scene-1",
          title: state.sceneTitle.trim() || "無題のシーン",
          logs,
        },
      ],
    };
  }

  if (state.outputFormat === "store") {
    const thread = buildFormattedOutput(logs, {
      ...state,
      outputFormat: "thread",
    });
    return {
      characters: state.characters,
      threads: [thread],
    };
  }

  return logs;
}
