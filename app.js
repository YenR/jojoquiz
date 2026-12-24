const PARTS = [
  { num: 1, name: "Phantom Blood", color: "#5c85d6", defaultOn: true },
  { num: 2, name: "Battle Tendency", color: "#d95b5b", defaultOn: true },
  { num: 3, name: "Stardust Crusaders", color: "#7b68ee", defaultOn: true },
  { num: 4, name: "Diamond is Unbreakable", color: "#e6b84c", defaultOn: true },
  { num: 5, name: "Golden Wind", color: "#e070b8", defaultOn: true },
  { num: 6, name: "Stone Ocean", color: "#3fb8a8", defaultOn: true },
  { num: 7, name: "Steel Ball Run", color: "#78c257", defaultOn: false, spoiler: true },
  { num: 8, name: "JoJolion", color: "#58b4e3", defaultOn: false, spoiler: true }
];

const QUIZ_LENGTH = 20;
const STARTING_JOKERS = 2;
const STORAGE_SEEN = "jojo_quiz_seen_v1";
const STORAGE_HISTORY = "jojo_quiz_history_v1";

const QUESTION_FILES = [
  "./questions/part1.json",
  "./questions/part2.json",
  "./questions/part3.json",
  "./questions/part4.json",
  "./questions/part5.json",
  "./questions/part6.json",
  "./questions/part7.json",
  "./questions/part8.json",
  "./questions/cross-part.json"
];

const state = {
  allQuestions: [],
  selectedParts: new Set(PARTS.filter(p => p.defaultOn).map(p => p.num)),
  includeManga: false,
  runQuestions: [],
  currentIndex: 0,
  jokersLeft: STARTING_JOKERS,
  jokerUsedOnCurrent: false,
  answered: false,
  multiSelected: new Set(),
  answersLog: []
};

const $ = (id) => document.getElementById(id);

/* ---------- Storage Helpers ---------- */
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

/* ---------- Init ---------- */
async function init() {
  renderPartToggles();
  bindEvents();
  updateHistoryButton();

	try {
    const results = await Promise.all(
      QUESTION_FILES.map(async (url) => {
        const res = await fetch(url);
        return res.ok ? res.json() : [];
      })
    );
    state.allQuestions = results.flat();
    updatePoolStatus();
  } catch (err) {
    $("pool-status").textContent = "Could not load question files.";
    console.error(err);
  }
/*
  try {
    const res = await fetch("./questions.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.allQuestions = await res.json();
    updatePoolStatus();
  } catch (err) {
    $("pool-status").textContent =
      "Could not load questions.json. (Note: opening index.html directly via file:// blocks fetch — host on GitHub Pages or use a local dev server.)";
    console.error(err);
  }*/
}

function renderPartToggles() {
  const container = $("part-toggles");
  container.innerHTML = "";
  PARTS.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `part-chip ${state.selectedParts.has(p.num) ? "selected" : ""}`;
    btn.style.setProperty("--chip-color", p.color);
    btn.dataset.part = p.num;
    btn.innerHTML = `
      <span class="part-chip-top">
        <span>Part ${p.num}</span>
        ${p.spoiler ? `<span class="spoiler-tag">Manga</span>` : ""}
      </span>
      <span class="part-chip-sub">${p.name}</span>
    `;
    btn.addEventListener("click", () => {
      if (state.selectedParts.has(p.num)) state.selectedParts.delete(p.num);
      else state.selectedParts.add(p.num);
      btn.classList.toggle("selected");
      updatePoolStatus();
    });
    container.appendChild(btn);
  });
}

function getEligibleQuestions() {
  return state.allQuestions.filter((q) => {
    if (q.mangaOnly && !state.includeManga) return false;
    // Spoiler-safe: ALL parts referenced by a question must be enabled
    return q.parts.every((partNum) => state.selectedParts.has(partNum));
  });
}

function updatePoolStatus() {
  const eligible = getEligibleQuestions();
  const statusEl = $("pool-status");
  const startBtn = $("btn-start");

  if (state.selectedParts.size === 0) {
    statusEl.textContent = "Select at least one Part to begin.";
    startBtn.disabled = true;
    return;
  }
  if (eligible.length === 0) {
    statusEl.textContent = "No questions match these settings yet.";
    startBtn.disabled = true;
    return;
  }

  const runSize = Math.min(QUIZ_LENGTH, eligible.length);
  statusEl.textContent = `Pool: ${eligible.length} question${eligible.length === 1 ? "" : "s"} available · ${runSize} per run`;
  startBtn.disabled = false;
}

/* ---------- Balanced Weighted Question Picker ---------- */
function weightedPickOne(items, seenMap) {
  const weights = items.map((q) => {
    const rec = seenMap[q.id];
    return rec && rec.correctCount > 0 ? 0.2 : 1.0;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return items.length - 1;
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

  // Pull evenly from each difficulty tier
  tiers.forEach((tier) => {
    const bucket = buckets[tier];
    const take = Math.min(baseQuota, bucket.length);
    for (let i = 0; i < take; i++) {
      const idx = weightedPickOne(bucket, seenMap);
      chosen.push(bucket.splice(idx, 1)[0]);
    }
  });

  // Top up if any tier ran short or target wasn't divisible by 4
  const leftovers = tiers.flatMap((t) => buckets[t]);
  while (chosen.length < target && leftovers.length > 0) {
    const idx = weightedPickOne(leftovers, seenMap);
    chosen.push(leftovers.splice(idx, 1)[0]);
  }

  // Fisher-Yates shuffle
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

  showScreen("screen-quiz");
  renderQuestion();
}

function getPartMeta(partNum) {
  return PARTS.find((p) => p.num === partNum) || { num: partNum, name: `Part ${partNum}`, color: "#e6b84c" };
}

function applyAccentColor(q, reveal) {
  const bar = $("quiz-accent-bar");
  const badge = $("q-part-badge");

  if (q.hidePartHint && !reveal) {
    bar.style.background = "var(--gold)";
    badge.textContent = "Mystery Part";
    return;
  }

  if (q.parts.length === 1) {
    const meta = getPartMeta(q.parts[0]);
    bar.style.background = meta.color;
    badge.textContent = `Part ${meta.num} · ${meta.name}`;
  } else {
    bar.style.background = "var(--gold)";
    badge.textContent = `Parts ${q.parts.join(" & ")}`;
  }
}

function renderQuestion() {
  const q = state.runQuestions[state.currentIndex];
  state.answered = false;
  state.jokerUsedOnCurrent = false;
  state.multiSelected.clear();

  const total = state.runQuestions.length;
  $("q-counter").textContent = `${state.currentIndex + 1} / ${total}`;
  $("progress-fill").style.width = `${((state.currentIndex) / total) * 100}%`;

  const diff = Math.min(4, Math.max(1, q.difficulty || 1));
  $("q-difficulty").textContent = "●".repeat(diff) + "○".repeat(4 - diff);

  applyAccentColor(q, false);
  $("q-manga-badge").classList.toggle("hidden", !q.mangaOnly);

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

  q.options.forEach((opt) => {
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
  // Pick 2 random wrong answers to remove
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

  // Reveal Part badge if it was hidden
  if (q.hidePartHint) applyAccentColor(q, true);

  // Style option buttons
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

  // Save seen memory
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

  // Feedback box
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
  if (q.explanation) {
    fbExp.textContent = q.explanation;
    fbExp.classList.remove("hidden");
  } else {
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

/* ---------- Results & Stand Stat Radar ---------- */
function toStandGrade(ratio) {
  if (ratio >= 0.92) return "A";
  if (ratio >= 0.76) return "B";
  if (ratio >= 0.58) return "C";
  if (ratio >= 0.38) return "D";
  return "E";
}

function getOverallRank(pct) {
  if (pct >= 0.95) return { letter: "S", title: "Ultimate Lifeform" };
  if (pct >= 0.85) return { letter: "A", title: "Stand Master" };
  if (pct >= 0.70) return { letter: "B", title: "Hamon Warrior" };
  if (pct >= 0.55) return { letter: "C", title: "Passione Recruit" };
  if (pct >= 0.35) return { letter: "D", title: "Speedwagon Intern" };
  return { letter: "E", title: "Ordinary Bystander" };
}

function computeStandStats() {
  const log = state.answersLog;
  const total = log.length || 1;
  const correct = log.filter((x) => x.isCorrect).length;
  const scoreRatio = correct / total;

  // Hard questions (Tier 3-4)
  const hard = log.filter((x) => (x.question.difficulty || 1) >= 3);
  const precisionRatio = hard.length
    ? hard.filter((x) => x.isCorrect).length / hard.length
    : scoreRatio;

  // Longest correct streak
  let bestStreak = 0, cur = 0;
  log.forEach((x) => {
    if (x.isCorrect) { cur++; bestStreak = Math.max(bestStreak, cur); }
    else cur = 0;
  });
  const staminaRatio = Math.min(1, bestStreak / Math.max(4, total * 0.6));

  // Part coverage accuracy
  const partMap = {};
  log.forEach((x) => {
    x.question.parts.forEach((p) => {
      if (!partMap[p]) partMap[p] = { ok: 0, total: 0 };
      partMap[p].total++;
      if (x.isCorrect) partMap[p].ok++;
    });
  });
  const partAccs = Object.values(partMap).map((v) => v.ok / v.total);
  const rangeRatio = partAccs.length
    ? partAccs.reduce((a, b) => a + b, 0) / partAccs.length
    : scoreRatio;

  // Easy/Medium + Joker conservation
  const jokersUsed = STARTING_JOKERS - state.jokersLeft;
  const speedRatio = Math.max(0.15, Math.min(1, scoreRatio + (STARTING_JOKERS - jokersUsed) * 0.08));

  // Variety / Multi-select & Visual accuracy
  const special = log.filter((x) => x.question.type === "multi_select" || x.question.image);
  const potentialRatio = special.length
    ? special.filter((x) => x.isCorrect).length / special.length
    : Math.min(1, scoreRatio + 0.1);

  return {
    partMap,
    stats: [
      { label: "Power", desc: "Overall Score", val: scoreRatio },
      { label: "Speed", desc: "Lifeline Efficiency", val: speedRatio },
      { label: "Range", desc: "Part Breadth", val: rangeRatio },
      { label: "Stamina", desc: `Best Streak (${bestStreak})`, val: staminaRatio },
      { label: "Precision", desc: "Hard Questions", val: precisionRatio },
      { label: "Potential", desc: "Visual & Bonus", val: potentialRatio }
    ]
  };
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
  const total = state.answersLog.length;
  const correct = state.answersLog.filter((x) => x.isCorrect).length;
  const pct = total ? correct / total : 0;
  const rank = getOverallRank(pct);

  $("res-rank-badge").textContent = rank.letter;
  $("res-rank-title").textContent = rank.title;
  $("res-score-line").textContent = `${correct} / ${total} Correct (${Math.round(pct * 100)}%)`;

  const { partMap, stats } = computeStandStats();
  renderRadarChart(stats);

  // Per-part breakdown
  const breakdownEl = $("part-breakdown");
  breakdownEl.innerHTML = "";
  Object.keys(partMap)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach((pNum) => {
      const meta = getPartMeta(pNum);
      const { ok, total: pTotal } = partMap[pNum];
      const pPct = Math.round((ok / pTotal) * 100);
      const row = document.createElement("div");
      row.className = "breakdown-row";
      row.innerHTML = `
        <div class="breakdown-meta">
          <span>Part ${meta.num} · ${meta.name}</span>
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
  history.unshift({
    date: new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    score: correct,
    total,
    rank: rank.letter,
    parts: [...state.selectedParts].sort((a, b) => a - b)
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
          <div class="history-meta">Parts: ${h.parts.join(", ")}</div>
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
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setPartsSelection(nums) {
  state.selectedParts = new Set(nums);
  document.querySelectorAll(".part-chip").forEach((btn) => {
    btn.classList.toggle("selected", state.selectedParts.has(Number(btn.dataset.part)));
  });
  updatePoolStatus();
}

function bindEvents() {
  $("btn-anime-only").addEventListener("click", () => setPartsSelection([1, 2, 3, 4, 5, 6]));
  $("btn-all-parts").addEventListener("click", () => setPartsSelection([1, 2, 3, 4, 5, 6, 7, 8]));

  $("toggle-manga").addEventListener("change", (e) => {
    state.includeManga = e.target.checked;
    updatePoolStatus();
  });

  $("btn-start").addEventListener("click", startQuiz);
  $("btn-joker").addEventListener("click", useJoker);
  $("btn-submit-multi").addEventListener("click", () => {
    const q = state.runQuestions[state.currentIndex];
    submitAnswer(q, [...state.multiSelected]);
  });
  $("btn-next").addEventListener("click", nextStep);
  $("btn-quit").addEventListener("click", () => showScreen("screen-start"));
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