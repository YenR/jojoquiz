/* ---------- Editable Secret Note Settings ---------- */
const SECRET_NOTE = "I knew you could do it, goober!";
const SECRET_NOTE_MIN_PCT = 0.70; // Appears as a subtle corner star on Rank B, A, or S (set to 0 for any run)

const PARTS = [
  { id: 1, label: "Part 1", name: "Phantom Blood", color: "#5c85d6", glow: "rgba(92, 133, 214, 0.17)", defaultOn: true },
  { id: 2, label: "Part 2", name: "Battle Tendency", color: "#d95b5b", glow: "rgba(217, 91, 91, 0.16)", defaultOn: true },
  { id: 3, label: "Part 3", name: "Stardust Crusaders", color: "#8c75ff", glow: "rgba(140, 117, 255, 0.17)", defaultOn: true },
  { id: 4, label: "Part 4", name: "Diamond is Unbreakable", color: "#e6b84c", glow: "rgba(230, 184, 76, 0.16)", defaultOn: true },
  { id: 5, label: "Part 5", name: "Golden Wind", color: "#e070b8", glow: "rgba(224, 112, 184, 0.16)", defaultOn: true },
  { id: 6, label: "Part 6", name: "Stone Ocean", color: "#3fb8a8", glow: "rgba(63, 184, 168, 0.16)", defaultOn: true },
  { id: "7a", label: "Part 7 (Anime)", name: "SBR · Stages 1–3", color: "#78c257", glow: "rgba(120, 194, 87, 0.16)", defaultOn: false },
  { id: "7m", label: "Part 7 (Manga)", name: "SBR · Stage 4+", color: "#58b4e3", glow: "rgba(88, 180, 227, 0.16)", defaultOn: false, spoiler: true }
];

const PART_MASTERY_TITLES = {
  "1": { title: "Gentleman's Resolve", desc: "100% accuracy on Part 1 questions" },
  "2": { title: "Your Next Line Is...", desc: "100% accuracy on Part 2 questions" },
  "3": { title: "Walk Like an Egyptian", desc: "100% accuracy on Part 3 questions" },
  "4": { title: "Crazy Noisy Bizarre Expert", desc: "100% accuracy on Part 4 questions" },
  "5": { title: "Golden Dreamer", desc: "100% accuracy on Part 5 questions" },
  "6": { title: "Gravity Believer", desc: "100% accuracy on Part 6 questions" },
  "7": { title: "Golden Ratio", desc: "100% accuracy on Part 7 questions" }
};

const QUESTION_FILES = [
  "./questions/part1.json",
  "./questions/part2.json",
  "./questions/part3.json",
  "./questions/part4.json",
  "./questions/part5.json",
  "./questions/part6.json",
  "./questions/part7-anime.json",
  "./questions/part7-manga.json",
  "./questions/cross-part.json",
  "./questions/bonus-extras.json"
];

const DEFAULT_THEME = {
  color: "#e6b84c",
  glow: "rgba(230, 184, 76, 0.14)",
  border: "rgba(230, 184, 76, 0.22)"
};

const QUIZ_LENGTH = 20;
const STARTING_JOKERS = 2;
const MAX_MANGA_TRIVIA_PER_RUN = 1;
const MAX_STAND_ID_PER_RUN = 3;
const STORAGE_SEEN = "jojo_quiz_seen_v1";
const STORAGE_HISTORY = "jojo_quiz_history_v1";

const state = {
  allQuestions: [],
  selectedParts: new Set(PARTS.filter((p) => p.defaultOn).map((p) => p.id)),
  runQuestions: [],
  currentIndex: 0,
  jokersLeft: STARTING_JOKERS,
  jokerUsedOnCurrent: false,
  answered: false,
  multiSelected: new Set(),
  answersLog: [],
  harvestQuestionIndex: -1,
  harvestFound: false,
  tetraphobiaTriggered: false,
  menacingEnabled: false,
  titleTapCount: 0,
  titleTapTimer: null,
  toastTimer: null
};

const $ = (id) => document.getElementById(id);

/* ---------- Storage & UI Helpers ---------- */
function loadJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore private-mode quota errors */ }
}

function showToast(msg, duration = 2600) {
  const el = $("toast");
  clearTimeout(state.toastTimer);
  el.textContent = msg;
  el.classList.remove("hidden");
  state.toastTimer = setTimeout(() => el.classList.add("hidden"), duration);
}

function setTheme(accent, glow, border) {
  const root = document.documentElement.style;
  root.setProperty("--accent", accent);
  root.setProperty("--part-glow", glow);
  root.setProperty("--part-border", border);
}

function resetTheme() {
  setTheme(DEFAULT_THEME.color, DEFAULT_THEME.glow, DEFAULT_THEME.border);
}

function syncMenacingLayer(activeScreenId) {
  const shouldShow = state.menacingEnabled && activeScreenId === "screen-start";
  document.body.classList.toggle("menacing-active", shouldShow);
}

/* ---------- Init ---------- */
async function init() {
  renderPartToggles();
  bindEvents();
  updateHistoryButton();
  resetTheme();
  $("secret-note-text").textContent = SECRET_NOTE;

  try {
    const results = await Promise.all(
      QUESTION_FILES.map(async (url) => {
        try {
          const res = await fetch(url);
          return res.ok ? res.json() : [];
        } catch {
          return [];
        }
      })
    );
    state.allQuestions = results.flat();
    if (state.allQuestions.length === 0) {
      showStartError("Could not load question files. Make sure your JSON files are inside the questions/ folder.");
    }
    updateStartButtonState();
  } catch (err) {
    showStartError("Could not load question files.");
    console.error(err);
  }
}

function showStartError(msg) {
  const el = $("start-error");
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
  } else {
    el.textContent = msg;
    el.classList.remove("hidden");
  }
}

function renderPartToggles() {
  const container = $("part-toggles");
  container.innerHTML = "";
  PARTS.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `part-chip ${state.selectedParts.has(p.id) ? "selected" : ""}`;
    btn.style.setProperty("--chip-color", p.color);
    btn.dataset.part = String(p.id);
    btn.innerHTML = `
      <span class="part-chip-top">
        <span>${p.label}</span>
        ${p.spoiler ? `<span class="spoiler-tag">Spoiler</span>` : ""}
      </span>
      <span class="part-chip-sub">${p.name}</span>
    `;
    btn.addEventListener("click", () => {
      if (state.selectedParts.has(p.id)) state.selectedParts.delete(p.id);
      else state.selectedParts.add(p.id);
      btn.classList.toggle("selected");
      updateStartButtonState();
    });
    container.appendChild(btn);
  });
}

function getEligibleQuestions() {
  return state.allQuestions.filter((q) =>
    q.parts.every((partId) => state.selectedParts.has(partId))
  );
}

function updateStartButtonState() {
  const eligible = getEligibleQuestions();
  const canStart = state.selectedParts.size > 0 && eligible.length > 0;
  $("btn-start").disabled = !canStart;
  if (state.allQuestions.length > 0) {
    showStartError(state.selectedParts.size === 0 ? "Select at least one Part to begin." : "");
  }
}

/* ---------- Balanced Weighted Question Picker ---------- */
function isCappedMangaTrivia(q) {
  return Boolean(q.mangaOnly) && !q.parts.includes("7m");
}

function isStandIdQuestion(q) {
  return q.category === "stands";
}

function weightedPickFromBucket(bucket, seenMap, allowCappedManga, allowStandId) {
  const validIndices = [];
  for (let i = 0; i < bucket.length; i++) {
    const q = bucket[i];
    if (!allowCappedManga && isCappedMangaTrivia(q)) continue;
    if (!allowStandId && isStandIdQuestion(q)) continue;
    validIndices.push(i);
  }
  if (validIndices.length === 0) return -1;

  const weights = validIndices.map((idx) => {
    const rec = seenMap[bucket[idx].id];
    return rec && rec.correctCount > 0 ? 0.2 : 1.0;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < validIndices.length; i++) {
    r -= weights[i];
    if (r <= 0) return validIndices[i];
  }
  return validIndices[validIndices.length - 1];
}

function buildRunQuestions(eligible) {
  const target = Math.min(QUIZ_LENGTH, eligible.length);
  const seenMap = loadJSON(STORAGE_SEEN, {});
  const tiers = [1, 2, 3, 4];
  const buckets = { 1: [], 2: [], 3: [], 4: [] };

  eligible.forEach((q) => {
    const d = Math.min(4, Math.max(1, q.difficulty || 1));
    buckets[d].push(q);
  });

  const chosen = [];
  const baseQuota = Math.floor(target / tiers.length);
  let mangaTriviaCount = 0;
  let standIdCount = 0;

  tiers.forEach((tier) => {
    const bucket = buckets[tier];
    for (let i = 0; i < baseQuota; i++) {
      const idx = weightedPickFromBucket(
        bucket,
        seenMap,
        mangaTriviaCount < MAX_MANGA_TRIVIA_PER_RUN,
        standIdCount < MAX_STAND_ID_PER_RUN
      );
      if (idx === -1) break;
      const picked = bucket.splice(idx, 1)[0];
      if (isCappedMangaTrivia(picked)) mangaTriviaCount++;
      if (isStandIdQuestion(picked)) standIdCount++;
      chosen.push(picked);
    }
  });

  const leftovers = tiers.flatMap((t) => buckets[t]);
  while (chosen.length < target && leftovers.length > 0) {
    const idx = weightedPickFromBucket(
      leftovers,
      seenMap,
      mangaTriviaCount < MAX_MANGA_TRIVIA_PER_RUN,
      standIdCount < MAX_STAND_ID_PER_RUN
    );
    if (idx === -1) break;
    const picked = leftovers.splice(idx, 1)[0];
    if (isCappedMangaTrivia(picked)) mangaTriviaCount++;
    if (isStandIdQuestion(picked)) standIdCount++;
    chosen.push(picked);
  }

  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
  }
  return chosen;
}

/* ---------- Quiz Flow ---------- */
function startQuiz() {
  const eligible = getEligibleQuestions();
  if (!eligible.length) return;

  state.runQuestions = buildRunQuestions(eligible);
  state.currentIndex = 0;
  state.jokersLeft = STARTING_JOKERS;
  state.answersLog = [];
  state.harvestFound = false;
  state.tetraphobiaTriggered = false;
  state.harvestQuestionIndex = Math.floor(Math.random() * state.runQuestions.length);

  showScreen("screen-quiz");
  renderQuestion();
}

function getPartMeta(partId) {
  return PARTS.find((p) => String(p.id) === String(partId)) || {
    id: partId,
    label: `Part ${partId}`,
    name: "",
    color: DEFAULT_THEME.color,
    glow: DEFAULT_THEME.glow
  };
}

function applyQuestionTheme(q, reveal) {
  const badge = $("q-part-badge");

  if (q.hidePartHint && !reveal) {
    resetTheme();
    badge.textContent = "Mystery Part";
    return;
  }

  if (q.parts.length === 1) {
    const meta = getPartMeta(q.parts[0]);
    setTheme(meta.color, meta.glow, `color-mix(in srgb, ${meta.color} 28%, rgba(255,255,255,0.08))`);
    badge.textContent = meta.name ? `${meta.label} · ${meta.name}` : meta.label;
  } else {
    resetTheme();
    badge.textContent = q.parts.map((id) => getPartMeta(id).label).join(" & ");
  }
}

function renderQuestion() {
  const q = state.runQuestions[state.currentIndex];
  state.answered = false;
  state.jokerUsedOnCurrent = false;
  state.multiSelected.clear();

  const total = state.runQuestions.length;
  $("q-counter").textContent = `${state.currentIndex + 1} / ${total}`;
  $("progress-fill").style.width = `${(state.currentIndex / total) * 100}%`;

  const diff = Math.min(4, Math.max(1, q.difficulty || 1));
  $("q-difficulty").textContent = "●".repeat(diff) + "○".repeat(4 - diff);

  applyQuestionTheme(q, false);
  $("q-manga-badge").classList.toggle("hidden", !isCappedMangaTrivia(q));

  // Hidden Harvest Easter egg
  const showHarvest = state.currentIndex === state.harvestQuestionIndex && !state.harvestFound;
  $("btn-harvest").classList.toggle("hidden", !showHarvest);

  // Joker button: enabled only on 4-choice single questions
  const canJoker = state.jokersLeft > 0 && q.type === "single" && q.options.length === 4;
  $("joker-count").textContent = state.jokersLeft;
  $("btn-joker").disabled = !canJoker;

  // Optional question image
  const imgWrap = $("q-image-wrap");
  const imgEl = $("q-image");
  if (q.image) {
    imgEl.src = q.image;
    imgEl.onerror = () => imgWrap.classList.add("hidden");
    imgWrap.classList.remove("hidden");
  } else {
    imgWrap.classList.add("hidden");
    imgEl.removeAttribute("src");
  }

  $("q-text").textContent = q.question;

  const hintEl = $("q-hint");
  if (q.type === "multi_select") {
    hintEl.textContent = "Select all that apply, then tap Check Answer.";
    hintEl.classList.remove("hidden");
  } else {
    hintEl.classList.add("hidden");
  }

  // Render options
  const optContainer = $("options-container");
  optContainer.innerHTML = "";
  const hasOptionImages = q.options.some((o) => Boolean(o.image));
  optContainer.classList.toggle("grid-options", hasOptionImages);

  //q.options.forEach((opt) => {
  const displayOptions = [...q.options];
  if (q.type !== "true_false") {
    for (let i = displayOptions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [displayOptions[i], displayOptions[j]] = [displayOptions[j], displayOptions[i]];
    }
  }

  displayOptions.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn";
    btn.dataset.id = opt.id;

    if (opt.image) {
      const img = document.createElement("img");
      img.className = "option-img";
      img.src = opt.image;
      img.alt = opt.text;
      img.onerror = () => img.remove();
      btn.appendChild(img);
    }

    const label = document.createElement("span");
    label.textContent = opt.text;
    btn.appendChild(label);

    btn.addEventListener("click", () => handleOptionClick(q, opt.id, btn));
    optContainer.appendChild(btn);
  });

  $("btn-submit-multi").classList.toggle("hidden", q.type !== "multi_select");
  $("btn-submit-multi").disabled = true;
  $("feedback-box").classList.add("hidden");
}

function handleOptionClick(q, optionId, btn) {
  if (state.answered) return;

  if (q.type === "multi_select") {
    if (state.multiSelected.has(optionId)) {
      state.multiSelected.delete(optionId);
      btn.classList.remove("selected");
    } else {
      state.multiSelected.add(optionId);
      btn.classList.add("selected");
    }
    $("btn-submit-multi").disabled = state.multiSelected.size === 0;
  } else {
    submitAnswer(q, [optionId]);
  }
}

function useJoker() {
  const q = state.runQuestions[state.currentIndex];
  if (state.answered || state.jokersLeft <= 0 || state.jokerUsedOnCurrent) return;
  if (q.type !== "single" || q.options.length !== 4) return;

  const wrongIds = q.options.map((o) => o.id).filter((id) => !q.correct.includes(id));
  for (let i = wrongIds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [wrongIds[i], wrongIds[j]] = [wrongIds[j], wrongIds[i]];
  }
  const toRemove = new Set(wrongIds.slice(0, 2));

  document.querySelectorAll("#options-container .option-btn").forEach((btn) => {
    if (toRemove.has(btn.dataset.id)) {
      btn.classList.add("eliminated");
      btn.disabled = true;
    }
  });

  state.jokersLeft--;
  state.jokerUsedOnCurrent = true;
  $("joker-count").textContent = state.jokersLeft;
  $("btn-joker").disabled = true;
}

function submitAnswer(q, pickedIds) {
  if (state.answered) return;
  state.answered = true;
  $("btn-joker").disabled = true;
  $("btn-submit-multi").classList.add("hidden");

  const pickedSet = new Set(pickedIds);
  const correctSet = new Set(q.correct);
  const isCorrect =
    pickedSet.size === correctSet.size && [...correctSet].every((id) => pickedSet.has(id));

  if (q.hidePartHint) applyQuestionTheme(q, true);

  document.querySelectorAll("#options-container .option-btn").forEach((btn) => {
    const id = btn.dataset.id;
    btn.disabled = true;
    if (correctSet.has(id) && pickedSet.has(id)) {
      btn.classList.add("correct");
    } else if (!correctSet.has(id) && pickedSet.has(id)) {
      btn.classList.add("wrong");
    } else if (correctSet.has(id) && !pickedSet.has(id)) {
      btn.classList.add(q.type === "multi_select" ? "missed" : "correct");
    }
  });

  const seenMap = loadJSON(STORAGE_SEEN, {});
  const prev = seenMap[q.id] || { correctCount: 0, lastSeen: 0 };
  seenMap[q.id] = {
    correctCount: isCorrect ? prev.correctCount + 1 : 0,
    lastSeen: Date.now()
  };
  saveJSON(STORAGE_SEEN, seenMap);

  state.answersLog.push({
    question: q,
    pickedIds,
    isCorrect,
    usedJoker: state.jokerUsedOnCurrent
  });

  const fbTitle = $("feedback-title");
  fbTitle.textContent = isCorrect ? "Correct!" : "Not quite!";
  fbTitle.className = `feedback-title ${isCorrect ? "is-correct" : "is-wrong"}`;

  const fbImgWrap = $("feedback-image-wrap");
  const fbImg = $("feedback-image");
  if (q.explanationImage) {
    fbImg.src = q.explanationImage;
    fbImg.onerror = () => fbImgWrap.classList.add("hidden");
    fbImgWrap.classList.remove("hidden");
  } else {
    fbImgWrap.classList.add("hidden");
    fbImg.removeAttribute("src");
  }

  const fbExp = $("feedback-explanation");
  const cleanExp = typeof q.explanation === "string" ? q.explanation.trim() : "";
  if (cleanExp) {
    fbExp.textContent = cleanExp;
    fbExp.classList.remove("hidden");
  } else {
    fbExp.textContent = "";
    fbExp.classList.add("hidden");
  }

  const isLast = state.currentIndex === state.runQuestions.length - 1;
  $("btn-next").textContent = isLast ? "See Stand Stats →" : "Next Question →";
  $("feedback-box").classList.remove("hidden");
}

function nextStep() {
  if (state.currentIndex < state.runQuestions.length - 1) {
    state.currentIndex++;
    renderQuestion();
  } else {
    showResults();
  }
}

/* ---------- Results, Achievements & Stand Stat Radar ---------- */
function toStandGrade(ratio) {
  if (ratio >= 0.92) return "A";
  if (ratio >= 0.76) return "B";
  if (ratio >= 0.58) return "C";
  if (ratio >= 0.38) return "D";
  return "E";
}

function getOverallRank(pct) {
  if (pct >= 0.95) return { letter: "S", title: "Ultimate Lifeform" };
  if (pct >= 0.85) return { letter: "A", title: "Stardust Crusader" };
  if (pct >= 0.70) return { letter: "B", title: "Morioh's Golden Heart" };
  if (pct >= 0.55) return { letter: "C", title: "Passione Capo" };
  if (pct >= 0.35) return { letter: "D", title: "Green Dolphin Inmate" };
  return { letter: "E", title: "Speedwagon Intern" };
}

function computeStandStats(effectiveRatio) {
  const log = state.answersLog;
  const total = log.length || 1;

  const hard = log.filter((x) => (x.question.difficulty || 1) >= 3);
  const precisionRatio = hard.length
    ? hard.filter((x) => x.isCorrect).length / hard.length
    : effectiveRatio;

  let bestStreak = 0, cur = 0;
  log.forEach((x) => {
    if (x.isCorrect) { cur++; bestStreak = Math.max(bestStreak, cur); }
    else cur = 0;
  });
  const staminaRatio = Math.min(1, bestStreak / Math.max(4, total * 0.6));

  const partMap = {};
  log.forEach((x) => {
    x.question.parts.forEach((p) => {
      const key = String(p);
      if (!partMap[key]) partMap[key] = { ok: 0, total: 0 };
      partMap[key].total++;
      if (x.isCorrect) partMap[key].ok++;
    });
  });
  const partAccs = Object.values(partMap).map((v) => v.ok / v.total);
  const rangeRatio = partAccs.length
    ? partAccs.reduce((a, b) => a + b, 0) / partAccs.length
    : effectiveRatio;

  const jokersUsed = STARTING_JOKERS - state.jokersLeft;
  const speedRatio = Math.max(0.15, Math.min(1, effectiveRatio + (STARTING_JOKERS - jokersUsed) * 0.08));

  const special = log.filter((x) => x.question.type === "multi_select" || x.question.image);
  const potentialRatio = special.length
    ? special.filter((x) => x.isCorrect).length / special.length
    : Math.min(1, effectiveRatio + 0.1);

  return {
    partMap,
    bestStreak,
    stats: [
      { label: "Power", desc: "Overall Score", val: effectiveRatio },
      { label: "Speed", desc: "Lifeline Efficiency", val: speedRatio },
      { label: "Range", desc: "Part Breadth", val: rangeRatio },
      { label: "Stamina", desc: `Best Streak (${bestStreak})`, val: staminaRatio },
      { label: "Precision", desc: "Hard Questions", val: precisionRatio },
      { label: "Potential", desc: "Visual & Bonus", val: potentialRatio }
    ]
  };
}

function computeRunAchievements(rawCorrect, total, bestStreak, partMap) {
  const earned = [];

  if (total > 0 && rawCorrect === total) {
    earned.push({ icon: "★", title: "Over Heaven", desc: "Flawless 100% run" });
  }
  if (bestStreak >= 7) {
    earned.push({ icon: "◆", title: "Diamond is Unbreakable", desc: `Hit a streak of ${bestStreak} in a row` });
  }
  if (state.jokersLeft === STARTING_JOKERS && rawCorrect / (total || 1) >= 0.6) {
    earned.push({ icon: "✦", title: "True Man's World", desc: "Finished without using a 50/50 lifeline" });
  }

  // Group 7a + 7m together as Part 7 mastery
  const masteryBuckets = {};
  Object.entries(partMap).forEach(([key, val]) => {
    const groupKey = key === "7a" || key === "7m" ? "7" : key;
    if (!masteryBuckets[groupKey]) masteryBuckets[groupKey] = { ok: 0, total: 0 };
    masteryBuckets[groupKey].ok += val.ok;
    masteryBuckets[groupKey].total += val.total;
  });

  Object.keys(masteryBuckets)
    .sort((a, b) => Number(a) - Number(b))
    .forEach((groupKey) => {
      const b = masteryBuckets[groupKey];
      if (b.total >= 2 && b.ok === b.total && PART_MASTERY_TITLES[groupKey]) {
        const meta = PART_MASTERY_TITLES[groupKey];
        earned.push({ icon: "♛", title: meta.title, desc: meta.desc });
      }
    });

  if (state.harvestFound) {
    earned.push({ icon: "✧", title: "Shigechi's Stash", desc: "Spotted the hidden Harvest (+1 bonus point)" });
  }
  if (state.tetraphobiaTriggered) {
    earned.push({ icon: "4", title: "Tetraphobia", desc: "Dodged Mista's unlucky number 4" });
  }

  return earned;
}

function renderRadarChart(stats) {
  const cx = 180, cy = 148, maxR = 78;
  const angleFor = (i) => ((-90 + i * 60) * Math.PI) / 180;

  const rings = [0.2, 0.4, 0.6, 0.8, 1.0].map((r) => {
    const pts = stats
      .map((_, i) => {
        const a = angleFor(i);
        return `${(cx + Math.cos(a) * maxR * r).toFixed(1)},${(cy + Math.sin(a) * maxR * r).toFixed(1)}`;
      })
      .join(" ");
    return `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>`;
  });

  const axes = stats.map((_, i) => {
    const a = angleFor(i);
    const x = cx + Math.cos(a) * maxR;
    const y = cy + Math.sin(a) * maxR;
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>`;
  });

  const dataPts = stats
    .map((s, i) => {
      const a = angleFor(i);
      const r = Math.max(0.18, s.val) * maxR;
      return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
    })
    .join(" ");

  const labels = stats.map((s, i) => {
    const a = angleFor(i);
    const lx = cx + Math.cos(a) * (maxR + 24);
    const ly = cy + Math.sin(a) * (maxR + 22);
    const anchor = Math.abs(Math.cos(a)) < 0.1 ? "middle" : Math.cos(a) > 0 ? "start" : "end";
    const grade = toStandGrade(s.val);
    return `
      <text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" fill="#f4f1ea" font-size="11" font-weight="700">${s.label}</text>
      <text x="${lx.toFixed(1)}" y="${(ly + 12).toFixed(1)}" text-anchor="${anchor}" fill="#e6b84c" font-size="12" font-weight="800">${grade}</text>
    `;
  });

  $("radar-container").innerHTML = `
    <svg viewBox="0 0 360 296" aria-label="Stand Parameter Radar Chart">
      ${rings.join("")}
      ${axes.join("")}
      <polygon points="${dataPts}" fill="rgba(230, 184, 76, 0.28)" stroke="#e6b84c" stroke-width="2.5"/>
      ${labels.join("")}
    </svg>
  `;

  $("stat-legend").innerHTML = stats
    .map((s) => `<div><strong>${toStandGrade(s.val)}</strong> ${s.label}: ${s.desc}</div>`)
    .join("");
}

function showResults() {
  resetTheme();
  const total = state.answersLog.length;
  const rawCorrect = state.answersLog.filter((x) => x.isCorrect).length;
  const bonus = state.harvestFound ? 1 : 0;
  const effectiveScore = rawCorrect + bonus;
  const effectiveRatio = total ? Math.min(1, effectiveScore / total) : 0;
  const rank = getOverallRank(effectiveRatio);

  $("res-rank-badge").textContent = rank.letter;
  $("res-rank-title").textContent = rank.title;

  const pctDisplay = Math.round(effectiveRatio * 100);
  const bonusNote = bonus > 0 ? " · +1 Harvest bonus" : "";
  $("res-score-line").textContent = `${effectiveScore} / ${total} Correct (${pctDisplay}%)${bonusNote}`;

  // Subtle secret star for personal note
  $("btn-secret-star").classList.toggle("hidden", effectiveRatio < SECRET_NOTE_MIN_PCT);

  const { partMap, bestStreak, stats } = computeStandStats(effectiveRatio);
  renderRadarChart(stats);

  // Per-run achievements
  const achievements = computeRunAchievements(rawCorrect, total, bestStreak, partMap);
  const achPanel = $("achievements-panel");
  const achList = $("achievements-list");
  if (achievements.length > 0) {
    achList.innerHTML = achievements
      .map(
        (a) => `
      <div class="achievement-chip">
        <span class="achievement-icon" aria-hidden="true">${a.icon}</span>
        <div>
          <div class="achievement-title">${a.title}</div>
          <div class="achievement-desc">${a.desc}</div>
        </div>
      </div>`
      )
      .join("");
    achPanel.classList.remove("hidden");
  } else {
    achPanel.classList.add("hidden");
  }

  // Per-part breakdown
  const partOrder = PARTS.map((p) => String(p.id));
  const breakdownEl = $("part-breakdown");
  breakdownEl.innerHTML = "";
  Object.keys(partMap)
    .sort((a, b) => partOrder.indexOf(a) - partOrder.indexOf(b))
    .forEach((pKey) => {
      const meta = getPartMeta(pKey);
      const { ok, total: pTotal } = partMap[pKey];
      const pPct = Math.round((ok / pTotal) * 100);
      const row = document.createElement("div");
      row.className = "breakdown-row";
      row.innerHTML = `
        <div class="breakdown-meta">
          <span>${meta.label} · ${meta.name}</span>
          <span>${ok}/${pTotal} (${pPct}%)</span>
        </div>
        <div class="breakdown-track">
          <div class="breakdown-fill" style="width:${pPct}%; background:${meta.color}"></div>
        </div>
      `;
      breakdownEl.appendChild(row);
    });

  // Review list
  const reviewEl = $("review-list");
  reviewEl.innerHTML = "";
  state.answersLog.forEach((entry, idx) => {
    const item = document.createElement("div");
    item.className = "review-item";
    const correctTexts = entry.question.options
      .filter((o) => entry.question.correct.includes(o.id))
      .map((o) => o.text)
      .join(", ");

    const statusSpan = document.createElement("span");
    statusSpan.className = entry.isCorrect ? "rev-status-ok" : "rev-status-no";
    statusSpan.textContent = entry.isCorrect ? "✓ " : "✕ ";

    const qText = document.createElement("span");
    qText.textContent = `${idx + 1}. ${entry.question.question}`;

    const ansDiv = document.createElement("div");
    ansDiv.className = "rev-ans";
    ansDiv.textContent = `Answer: ${correctTexts}`;

    item.appendChild(statusSpan);
    item.appendChild(qText);
    item.appendChild(ansDiv);
    reviewEl.appendChild(item);
  });

  // Save to Run History
  const history = loadJSON(STORAGE_HISTORY, []);
  const orderedSelected = PARTS.filter((p) => state.selectedParts.has(p.id)).map((p) => p.label);
  history.unshift({
    date: new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    score: effectiveScore,
    total,
    rank: rank.letter,
    parts: orderedSelected
  });
  saveJSON(STORAGE_HISTORY, history.slice(0, 15));
  updateHistoryButton();

  showScreen("screen-results");
}

/* ---------- History Modal ---------- */
function updateHistoryButton() {
  const history = loadJSON(STORAGE_HISTORY, []);
  $("btn-history").classList.toggle("hidden", history.length === 0);
}

function openHistory() {
  const history = loadJSON(STORAGE_HISTORY, []);
  const list = $("history-list");
  list.innerHTML = history.length
    ? history
        .map(
          (h) => `
      <div class="history-item">
        <div>
          <strong>Rank ${h.rank}</strong> · ${h.score}/${h.total}
          <div class="history-meta">${h.parts.join(", ")}</div>
        </div>
        <span class="history-meta">${h.date}</span>
      </div>`
        )
        .join("")
    : `<p class="subtitle">No runs saved yet.</p>`;
  $("history-modal").classList.remove("hidden");
}

/* ---------- Navigation & Events ---------- */
function showScreen(id) {
  document.querySelectorAll(".screen").forEach((el) => el.classList.remove("active"));
  $(id).classList.add("active");
  if (id === "screen-start" || id === "screen-results") resetTheme();
  syncMenacingLayer(id);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function bindEvents() {
  // Start-screen Menacing gag (tap title 3 times)
  $("start-title").addEventListener("click", () => {
    state.titleTapCount++;
    clearTimeout(state.titleTapTimer);
    if (state.titleTapCount >= 3) {
      state.titleTapCount = 0;
      state.menacingEnabled = !state.menacingEnabled;
      syncMenacingLayer("screen-start");
    } else {
      state.titleTapTimer = setTimeout(() => { state.titleTapCount = 0; }, 1400);
    }
  });

  // Hidden Harvest Easter egg
  $("btn-harvest").addEventListener("click", () => {
    if (state.harvestFound) return;
    state.harvestFound = true;
    $("btn-harvest").classList.add("hidden");
    showToast("Harvest found a spare point! (+1)");
  });

  // Mista's Tetraphobia Easter egg (tap "4 / 20" on Question 4)
  $("q-counter").addEventListener("click", () => {
    if (state.currentIndex === 3 && !state.tetraphobiaTriggered) {
      state.tetraphobiaTriggered = true;
      $("q-counter").textContent = `3.5 / ${state.runQuestions.length}`;
      showToast("Number 4 is bad luck! Skipping it...");
    }
  });

  // Secret note star on Results screen
  $("btn-secret-star").addEventListener("click", () => {
    $("secret-modal").classList.remove("hidden");
  });
  $("btn-close-secret").addEventListener("click", () => {
    $("secret-modal").classList.add("hidden");
  });

  $("btn-start").addEventListener("click", startQuiz);
  $("btn-joker").addEventListener("click", useJoker);
  $("btn-submit-multi").addEventListener("click", () => {
    const q = state.runQuestions[state.currentIndex];
    submitAnswer(q, [...state.multiSelected]);
  });
  $("btn-next").addEventListener("click", nextStep);
  $("btn-play-again").addEventListener("click", startQuiz);
  $("btn-home").addEventListener("click", () => showScreen("screen-start"));

  $("btn-history").addEventListener("click", openHistory);
  $("btn-close-history").addEventListener("click", () => $("history-modal").classList.add("hidden"));
  $("btn-clear-history").addEventListener("click", () => {
    localStorage.removeItem(STORAGE_HISTORY);
    localStorage.removeItem(STORAGE_SEEN);
    $("history-modal").classList.add("hidden");
    updateHistoryButton();
  });
}

init();