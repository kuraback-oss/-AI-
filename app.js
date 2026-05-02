const data = window.STUDY_DATA || { questions: [] };
const state = {
  chapter: "all",
  mode: "study",
  query: "",
  reviewed: new Set(JSON.parse(localStorage.getItem("finance-ai-reviewed") || "[]")),
};

const list = document.querySelector("#questionList");
const template = document.querySelector("#questionTemplate");
const tabs = document.querySelector("#chapterTabs");
const overview = document.querySelector("#overview");
const search = document.querySelector("#searchInput");
const totalCount = document.querySelector("#totalCount");
const doneCount = document.querySelector("#doneCount");

function saveReviewed() {
  localStorage.setItem("finance-ai-reviewed", JSON.stringify([...state.reviewed]));
  doneCount.textContent = state.reviewed.size;
}

function chapters() {
  return [...new Map(data.questions.map((q) => [q.chapter, q.chapterTitle])).entries()];
}

function makeButton(label, value, active, onClick) {
  const button = document.createElement("button");
  button.textContent = label;
  button.className = active ? "active" : "";
  button.addEventListener("click", () => onClick(value));
  return button;
}

function renderTabs() {
  tabs.replaceChildren();
  tabs.append(makeButton("全章", "all", state.chapter === "all", setChapter));
  chapters().forEach(([chapter, title]) => {
    tabs.append(makeButton(`${chapter}章`, chapter, state.chapter === chapter, setChapter));
  });
}

function setChapter(chapter) {
  state.chapter = chapter;
  render();
}

function filteredQuestions() {
  const query = state.query.trim().toLowerCase();
  return data.questions.filter((q) => {
    const inChapter = state.chapter === "all" || q.chapter === state.chapter;
    const inReview = state.mode !== "review" || !state.reviewed.has(q.id);
    const haystack = [q.title, q.prompt, q.summary, ...q.explanation, ...q.choices.map((c) => c.text)]
      .join(" ")
      .toLowerCase();
    const inSearch = !query || haystack.includes(query);
    return inChapter && inReview && inSearch;
  });
}

function renderOverview() {
  const cards = chapters().map(([chapter, title]) => {
    const count = data.questions.filter((q) => q.chapter === chapter).length;
    const card = document.createElement("div");
    card.className = "overview-card";
    card.innerHTML = `<strong>${count}</strong><span>第${chapter}章 ${title}</span>`;
    return card;
  });
  overview.replaceChildren(...cards);
}

function reveal(card, question) {
  card.querySelector(".answer-panel").hidden = false;
  card.querySelectorAll(".choice").forEach((node) => {
    if (node.dataset.number === question.answer) node.classList.add("correct");
  });
}

function renderQuestion(question) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.querySelector(".chapter-label").textContent = `第${question.chapter}章 ${question.chapterTitle}`;
  node.querySelector("h2").textContent = question.title;
  node.querySelector(".prompt").textContent = question.prompt;

  const checkbox = node.querySelector("input[type='checkbox']");
  checkbox.checked = state.reviewed.has(question.id);
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) state.reviewed.add(question.id);
    else state.reviewed.delete(question.id);
    saveReviewed();
    if (state.mode === "review") render();
  });

  const choices = node.querySelector(".choices");
  question.choices.forEach((choice) => {
    const choiceNode = document.createElement("div");
    choiceNode.className = "choice";
    choiceNode.dataset.number = choice.number;
    choiceNode.innerHTML = `<span class="choice-number">${choice.number}</span><span>${choice.text}</span>`;
    choiceNode.addEventListener("click", () => {
      if (state.mode === "quiz") reveal(node, question);
    });
    choices.append(choiceNode);
  });

  node.querySelector(".answer").textContent = `正解: ${question.answer}）`;
  node.querySelector(".summary").textContent = question.summary || "解説を確認しましょう。";
  const explanation = node.querySelector(".explanation");
  explanation.replaceChildren(
    ...question.explanation.slice(0, 12).map((text) => {
      const p = document.createElement("p");
      p.textContent = text;
      return p;
    }),
  );

  const link = node.querySelector(".detail-link");
  if (question.links[0]) {
    link.href = question.links[0];
  } else {
    link.hidden = true;
  }

  node.querySelector(".answer-btn").addEventListener("click", () => reveal(node, question));
  if (state.mode === "study") reveal(node, question);
  return node;
}

function renderList() {
  const questions = filteredQuestions();
  if (!questions.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "該当する問題がありません。検索語や章フィルターを変えてみてください。";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...questions.map(renderQuestion));
}

function renderModes() {
  document.querySelectorAll(".mode-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === state.mode);
  });
}

function render() {
  totalCount.textContent = data.count || data.questions.length;
  doneCount.textContent = state.reviewed.size;
  renderTabs();
  renderModes();
  renderOverview();
  renderList();
}

document.querySelectorAll(".mode-btn").forEach((button) => {
  button.addEventListener("click", () => {
    state.mode = button.dataset.mode;
    render();
  });
});

search.addEventListener("input", (event) => {
  state.query = event.target.value;
  renderList();
});

render();
