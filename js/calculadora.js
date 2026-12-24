const ATTRIBUTE_COSTS = [
  null, -80, -70, -60, -50, -40, -30, -20, -15, -10, 0,
  10, 20, 30, 45, 60, 80, 100, 125, 150, 175,
];

const SKILL_COSTS = {
  physical: {
    easy: [[-1, 0.5], [0, 1], [1, 2], [2, 4], [3, 8], [4, 16], [5, 24]],
    average: [[-2, 0.5], [-1, 1], [0, 2], [1, 4], [2, 8], [3, 16], [4, 24], [5, 32]],
    hard: [[-3, 0.5], [-2, 1], [-1, 2], [0, 4], [1, 8], [2, 16], [3, 24], [4, 32], [5, 40]],
  },
  mental: {
    easy: [[-1, 0.5], [0, 1], [1, 2], [2, 4], [3, 6], [4, 8], [5, 10]],
    average: [[-2, 0.5], [-1, 1], [0, 2], [1, 4], [2, 6], [3, 8], [4, 10], [5, 12]],
    hard: [[-3, 0.5], [-2, 1], [-1, 2], [0, 4], [1, 6], [2, 8], [3, 10], [4, 12], [5, 14]],
    'very hard': [[-4, 0.5], [-3, 1], [-2, 2], [-1, 4], [0, 8], [1, 12], [2, 16], [3, 20], [4, 24], [5, 28]],
  },
};

const normalize = (value) => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("pt-BR");

const formatPoints = (value) => Number.isInteger(value)
  ? String(value)
  : value.toFixed(1).replace(".", ",");

const parseFixedCost = (cost) => {
  const text = String(cost ?? "").trim();
  if (!text || /\b(variable|variavel)\b|\/|\bor\b|\bou\b/i.test(text)) return null;
  const match = text.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(?:points?|pontos?)$/i);
  if (!match) return null;
  return Number(match[1].replace(",", "."));
};

const difficultyKey = (difficulty) => {
  const key = normalize(difficulty).replace(/\s+/g, " ").trim();
  return ({
    facil: "easy",
    easy: "easy",
    media: "average",
    medio: "average",
    average: "average",
    dificil: "hard",
    hard: "hard",
    "muito dificil": "very hard",
    "very hard": "very hard",
  })[key] || key;
};

const costTableFor = (item) => {
  const attribute = String(item.atributo ?? "").toUpperCase();
  const isPhysical = attribute === "DX" || normalize(attribute) === "physical";
  const kind = isPhysical ? "physical" : "mental";
  const difficulty = difficultyKey(item.dificuldade);
  const table = SKILL_COSTS[kind][difficulty];
  return table ? { table, isPhysical, kind } : null;
};

const effectiveSkillPoints = (item, spent, eideticMultiplier) => {
  const name = normalize(`${item.nome_pt || ""} ${item.nome || ""}`);
  const group = normalize(item.grupo || "");
  const isMagicOrPsychic = /\b(magia\w*|magic\w*|spell\w*|psiquic\w*|psychic\w*|psionic\w*)\b/.test(`${name} ${group}`);
  const attribute = String(item.atributo ?? "").toUpperCase();
  const isSexAppeal = name.includes("sex appeal") || name.includes("apelo sexual");
  const mental = attribute === "IQ" || normalize(attribute) === "mental" || (attribute === "HT" && isSexAppeal);
  return mental && !isMagicOrPsychic ? spent * eideticMultiplier : spent;
};

const isEideticMemory = (item) => {
  const name = normalize(`${item.nome_pt || ""} ${item.nome || ""}`);
  return item.tipo === "vantagem" && (name.includes("memoria eidetica") || name.includes("eidetic memory"));
};

const skillLevelForPoints = (item, points, attributes, eideticMultiplier) => {
  const skill = costTableFor(item);
  if (!skill || points <= 0) return null;

  const name = normalize(`${item.nome_pt || ""} ${item.nome || ""}`);
  const rawAttribute = String(item.atributo ?? "").toUpperCase();
  const attribute = name.includes("sex appeal") || name.includes("apelo sexual")
    ? "HT"
    : rawAttribute === "DX" || normalize(rawAttribute) === "physical"
      ? "DX"
      : rawAttribute === "IQ" || normalize(rawAttribute) === "mental"
        ? "IQ"
        : null;
  if (!attribute) return null;
  const base = attributes[attribute];
  if (!Number.isFinite(base)) return null;

  const multiplier = effectiveSkillPoints(item, points, eideticMultiplier) / points;
  const adjustedPoints = points * multiplier;
  const [kind, difficulty] = [skill.kind, difficultyKey(item.dificuldade)];
  const table = skill.table;
  let offset = table[0][0] - 1;
  for (const [levelOffset, threshold] of table) {
    if (adjustedPoints < threshold) break;
    offset = levelOffset;
  }
  const highestOffset = table[table.length - 1][0];
  if (adjustedPoints >= table[table.length - 1][1]) {
    const increment = kind === "physical" ? 8 : difficulty === "very hard" ? 4 : 2;
    offset = highestOffset + Math.floor((adjustedPoints - table[table.length - 1][1]) / increment);
  }
  return { level: base + offset, offset, effectivePoints: adjustedPoints };
};

const attributeCost = (value) => {
  if (!Number.isInteger(value) || value < 1) return null;
  if (value <= 20) return ATTRIBUTE_COSTS[value];
  return ATTRIBUTE_COSTS[20] + (value - 20) * 25;
};

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", async () => {
    const body = document.getElementById("tabela-ficha-corpo");
    const search = document.getElementById("calc-item-search");
    const results = document.getElementById("calc-item-results");
    const addButton = document.getElementById("btn-add-calc-item");
    const status = document.getElementById("calc-item-status");
    const totalDisplay = document.getElementById("total-pp-display");
    if (!body || !search || !results || !addButton || !status || !totalDisplay) return;

    const attributes = {
      ST: document.getElementById("attr-st"),
      DX: document.getElementById("attr-dx"),
      IQ: document.getElementById("attr-iq"),
      HT: document.getElementById("attr-ht"),
    };
    const bookNames = { MB: "Módulo Básico", CI: "Compêndio I", CII: "Compêndio II" };
    const chosen = [];
    let catalog = [];
    let resultItems = [];

    const make = (tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    };

    const selectedAttributes = () => Object.fromEntries(
      Object.entries(attributes).map(([key, input]) => [key, Number(input?.value)]),
    );

    const eideticMultiplier = () => {
      const eidetic = chosen.find((entry) => {
        return isEideticMemory(entry.item);
      });
      if (!eidetic) return 1;
      const cost = Number(eidetic.cost);
      return cost === 60 ? 4 : cost === 30 ? 2 : 1;
    };

    const renderRows = () => {
      body.replaceChildren();
      const attrs = selectedAttributes();
      const multiplier = eideticMultiplier();
      let total = Object.values(attrs).reduce((sum, value) => {
        const cost = attributeCost(value);
        return sum + (Number.isFinite(cost) ? cost : 0);
      }, 0);

      chosen.forEach((entry) => {
        const { item } = entry;
        const row = make("tr");
        const nameCell = make("td");
        nameCell.appendChild(make("strong", "", item.nome_pt || item.nome));
        if (item.nome_pt && normalize(item.nome_pt) !== normalize(item.nome)) {
          nameCell.appendChild(make("small", "calc-secondary-name", `(${item.nome})`));
        }
        nameCell.appendChild(make("small", "calc-source", `${bookNames[item.fonte] || item.fonte} · ${item.pagina_pdf ? `pág. ${item.pagina_pdf}` : "página não informada"}`));
        if (item.tipo === "pericia") {
          nameCell.appendChild(make("small", "calc-warning", "Confira pré-requisitos no livro; ainda não estruturados."));
        } else if (isEideticMemory(item)) {
          const cost = Number(entry.cost);
          const active = cost === 30 || cost === 60;
          nameCell.appendChild(make(
            "small",
            active ? "calc-effect-status" : "calc-warning",
            active
              ? `Memória Eidética ativa: pontos mentais ×${cost === 60 ? 4 : 2}.`
              : "Informe 30 ou 60 PP para aplicar o efeito de Memória Eidética.",
          ));
        } else {
          nameCell.appendChild(make("small", "calc-warning", "Custo somado; efeito de jogo ainda não automatizado."));
        }
        row.appendChild(nameCell);

        const typeText = item.tipo === "pericia"
          ? `Perícia · ${item.atributo || "atributo não informado"} / ${item.dificuldade || "dificuldade não informada"}`
          : item.tipo === "vantagem" ? "Vantagem" : "Desvantagem";
        row.appendChild(make("td", "", typeText));

        const pointsCell = make("td");
        if (item.tipo === "pericia") {
          const input = make("input", "calc-points-input");
          input.type = "number";
          input.min = "0";
          input.step = "0.5";
          input.value = String(entry.spent);
          input.setAttribute("aria-label", `Pontos investidos em ${item.nome_pt || item.nome}`);
          input.addEventListener("change", () => {
            entry.spent = Math.max(0, Number(input.value) || 0);
            renderRows();
          });
          pointsCell.appendChild(input);
          total += entry.spent;
        } else {
          const label = make("label", "calc-custom-cost-label", entry.customCost ? "Custo personalizado (PP)" : "Custo do livro (PP)");
          const input = make("input", "calc-cost-input");
          input.type = "number";
          input.step = "0.5";
          input.value = entry.cost;
          input.setAttribute("aria-label", `Custo em pontos de ${item.nome_pt || item.nome}`);
          input.addEventListener("change", () => {
            entry.cost = input.value;
            entry.customCost = true;
            renderRows();
          });
          if (entry.customCost) {
            label.textContent = "Custo personalizado (PP)";
          } else {
            label.textContent = "Custo do livro (PP)";
          }
          pointsCell.append(label, input);
          if (entry.cost !== "") total += Number(entry.cost) || 0;
        }
        row.appendChild(pointsCell);

        if (item.tipo === "pericia") {
          const computed = skillLevelForPoints(item, entry.spent, attrs, multiplier);
          row.appendChild(make("td", "", computed ? formatPoints(computed.effectivePoints) : "—"));
          row.appendChild(make("td", "calc-skill-level", computed ? `${computed.level} (${computed.offset >= 0 ? "+" : ""}${computed.offset})` : "—"));
        } else {
          row.appendChild(make("td", "", "—"));
          row.appendChild(make("td", "", "—"));
        }

        const removeCell = make("td");
        const removeButton = make("button", "calc-remove-button", "Remover");
        removeButton.type = "button";
        removeButton.setAttribute("aria-label", `Remover ${item.nome_pt || item.nome}`);
        removeButton.addEventListener("click", () => {
          chosen.splice(chosen.indexOf(entry), 1);
          renderRows();
        });
        removeCell.appendChild(removeButton);
        row.appendChild(removeCell);
        body.appendChild(row);
      });

      totalDisplay.textContent = `${formatPoints(total)} PP`;
    };

    const updateResults = () => {
      results.replaceChildren();
      resultItems = [];
      addButton.disabled = true;
      const query = normalize(search.value.trim());
      if (query.length < 2) {
        const option = make("option", "", "Digite ao menos 2 caracteres");
        option.value = "";
        results.appendChild(option);
        results.disabled = true;
        status.textContent = "";
        return;
      }

      resultItems = catalog.filter((item) => normalize([
        item.nome, item.nome_pt, item.tipo, item.fonte, item.dificuldade, item.atributo,
      ].join(" ")).includes(query)).slice(0, 60);
      if (!resultItems.length) {
        const option = make("option", "", "Nenhum item encontrado");
        option.value = "";
        results.appendChild(option);
        results.disabled = true;
        status.textContent = "Tente outro termo ou nome em inglês.";
        return;
      }

      const placeholder = make("option", "", "Selecione um item");
      placeholder.value = "";
      results.appendChild(placeholder);
      resultItems.forEach((item, index) => {
        const label = `${item.nome_pt || item.nome}${item.nome_pt && normalize(item.nome_pt) !== normalize(item.nome) ? ` (${item.nome})` : ""} · ${item.tipo} · ${item.fonte}`;
        const option = make("option", "", label);
        option.value = String(index);
        results.appendChild(option);
      });
      results.disabled = false;
      status.textContent = resultItems.length === 60 ? "Mostrando os primeiros 60 resultados; refine a busca." : `${resultItems.length} resultado(s).`;
    };

    search.addEventListener("input", updateResults);
    results.addEventListener("change", () => {
      addButton.disabled = results.value === "";
    });
    addButton.addEventListener("click", () => {
      const item = resultItems[Number(results.value)];
      if (!item || chosen.some((entry) => entry.item.id === item.id)) return;
      const parsedCost = parseFixedCost(item.custo);
      chosen.push({
        item,
        spent: 0,
        cost: parsedCost === null ? "" : String(parsedCost),
        customCost: parsedCost === null,
      });
      renderRows();
      search.value = "";
      updateResults();
      status.textContent = `${item.nome_pt || item.nome} adicionado à ficha.`;
    });

    Object.values(attributes).forEach((input) => input?.addEventListener("change", renderRows));

    try {
      const books = ["MB", "CI"];
      const responses = await Promise.all(books.map(async (book) => {
        const response = await fetch(`data/json_imports/${book.toLowerCase()}/catalogo.json`);
        if (!response.ok) throw new Error(`Falha ao carregar o catálogo ${book} (HTTP ${response.status}).`);
        const items = await response.json();
        if (!Array.isArray(items)) throw new Error(`O catálogo ${book} não possui o formato esperado.`);
        return items;
      }));
      catalog = responses.flat().filter((item) => item && item.id && item.tipo);
      status.textContent = "Catálogos prontos. Busque uma perícia, vantagem ou desvantagem.";
    } catch (error) {
      console.error("Não foi possível carregar os dados da calculadora.", error);
      status.textContent = "Não foi possível carregar os catálogos da calculadora.";
      status.classList.add("calc-error");
    }

    renderRows();
  });
}

export {
  attributeCost,
  effectiveSkillPoints,
  parseFixedCost,
  skillLevelForPoints,
};
