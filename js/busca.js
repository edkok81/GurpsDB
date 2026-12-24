document.addEventListener("DOMContentLoaded", async () => {
  const searchInput = document.getElementById("input-busca");
  const results = document.getElementById("resultados-busca");
  if (!searchInput || !results) return;

  const normalize = (value) => String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
  const formatCost = (value) => String(value ?? "")
    .replace(/\bAn extra\b/gi, "Adicional de")
    .replace(/\bpoint of Move\b/gi, "ponto de Deslocamento")
    .replace(/\bVariable\b/gi, "Variável")
    .replace(/\bpoints\b/gi, "pontos")
    .replace(/\bpoint\b/gi, "ponto")
    .replace(/\bpts\.?/gi, "pontos")
    .replace(/\bper\b/gi, "por")
    .replace(/\blevel\b/gi, "nível")
    .replace(/\bskill\b/gi, "perícia")
    .replace(/\bquirk\b/gi, "peculiaridade")
    .replace(/\bfeature\b/gi, "característica")
    .replace(/\bform\b/gi, "forma")
    .replace(/\blife\b/gi, "vida")
    .replace(/\battack\b/gi, "ataque")
    .replace(/\bcopy\b/gi, "cópia")
    .replace(/\bRank\b/gi, "Hierarquia")
    .replace(/\bcontrolled\b/gi, "controlados")
    .replace(/\bup to\b/gi, "até")
    .replace(/\bof\b/gi, "de")
    .replace(/\bto\b/gi, "a")
    .replace(/\bor\b/gi, "ou")
    .replace(/\bmore\b/gi, "mais");

  const bookNames = {
    MB: "Módulo Básico (com apêndice)",
    CI: "Compêndio I",
    CII: "Compêndio II",
    PI: "Prontuário de Informações",
  };
  const typeNames = {
    pericia: "Perícia",
    vantagem: "Vantagem",
    desvantagem: "Desvantagem",
  };

  const makeText = (tagName, className, text) => {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = text;
    return element;
  };
  const displayName = (item) => {
    const translatedName = item.nome_pt || item.nome || "Item sem nome";
    return item.nome_pt && normalize(item.nome_pt) !== normalize(item.nome)
      ? `${translatedName} (${item.nome})`
      : translatedName;
  };

  const baseItemKey = (item) => `${normalize(item.tipo)}\u0000${normalize(item.nome)}`;

  const render = (items, locations, summaries) => {
    const query = searchInput.value.trim();
    results.replaceChildren();
    if (!query) return;

    const itemsById = new Map(items.map((item) => [item.id, item]));
    const itemKey = (item) => {
      const groupedItem = item.grupo && itemsById.get(item.grupo);
      return groupedItem ? baseItemKey(groupedItem) : item.grupo || baseItemKey(item);
    };
    const typeFilters = [...query.matchAll(/tipo:([^\s]+)/gi)].map((match) => normalize(match[1]));
    const bookFilters = [...query.matchAll(/livro:([^\s]+)/gi)].map((match) => normalize(match[1]));
    const terms = normalize(query.replace(/(?:tipo|livro):[^\s]+/gi, " "))
      .split(/\s+/)
      .filter(Boolean);

    const matchesFilters = (item) => {
      if (typeFilters.length && !typeFilters.includes(normalize(item.tipo))) return false;
      if (bookFilters.length && !bookFilters.includes(normalize(item.fonte))) return false;
      return true;
    };

    const filteredItems = items.filter((item) => {
      if (!matchesFilters(item)) return false;
      const searchableText = normalize([
        item.nome,
        item.nome_pt,
        item.tipo,
        item.custo,
        item.fonte,
        item.descricao,
        item.descricao_base,
        summaries[item.id],
      ].join(" "));
      return terms.every((term) => searchableText.includes(term));
    });

    if (filteredItems.length === 0) {
      results.appendChild(makeText("p", "search-message", "Nenhum item encontrado."));
      return;
    }

    const matchingKeys = new Set(filteredItems.map(itemKey));
    const groupedItems = new Map();
    items.forEach((item) => {
      const key = itemKey(item);
      if (!matchingKeys.has(key) || !matchesFilters(item)) return;
      if (!groupedItems.has(key)) groupedItems.set(key, []);
      groupedItems.get(key).push(item);
    });

    const fragment = document.createDocumentFragment();
    groupedItems.forEach((matchedSources) => {
      const sources = [...new Map(matchedSources.map((source) => [source.fonte, source])).values()];
      const item = sources.find((source) => source.fonte === "MB") || sources[0];
      const card = document.createElement("article");
      card.className = "glass-card catalog-card";

      const heading = document.createElement("div");
      heading.className = "catalog-card-heading";
      const secondaryName = sources.find((source) => source.id !== item.id && source.nome !== item.nome)?.nome
        || (item.nome_pt && normalize(item.nome_pt) !== normalize(item.nome) ? item.nome : "");
      const cardTitle = `${item.nome_pt || item.nome || "Item sem nome"}${secondaryName ? ` (${secondaryName})` : ""}`;
      heading.appendChild(makeText("h3", "", cardTitle));
      heading.appendChild(makeText("span", "catalog-type", typeNames[item.tipo] || item.tipo || "Tipo não informado"));
      card.appendChild(heading);

      const metadata = makeText("p", "catalog-metadata", sources.map((source) => {
        const code = source.fonte || "Livro";
        const label = bookNames[code] ? `${code} — ${bookNames[code]}` : code;
        const page = source.pagina_pdf == null ? "página não informada" : `pág. ${source.pagina_pdf}`;
        return `${label}, ${page}${source.custo ? ` · ${formatCost(source.custo)}` : ""}`;
      }).join(" | "));
      card.appendChild(metadata);

      sources.forEach((source) => {
        const bookCode = source.fonte || "";
        const bookName = bookNames[bookCode] || bookCode || "Livro";
        if (source.pagina_pdf == null) {
          card.appendChild(makeText("p", "catalog-source-unavailable", `Página não cadastrada em ${bookName}.`));
          return;
        }

        const viewerUrl = new URL("visualizador.html", window.location.href);
        viewerUrl.searchParams.set("book", bookCode);
        viewerUrl.searchParams.set("page", String(source.pagina_pdf));
        viewerUrl.searchParams.set("item", source.nome || "Item");
        const bbox = locations[source.id];
        if (bbox) viewerUrl.searchParams.set("bbox", bbox.join(","));

        const link = document.createElement("a");
        link.className = "catalog-source-link";
        link.href = viewerUrl.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = `Abrir no livro ${bookName}`;
        link.setAttribute(
          "aria-label",
          `Abrir ${bookName}, página ${source.pagina_pdf}, na localização de ${displayName(source)}`,
        );
        card.appendChild(link);
      });

      const descriptionSource = sources.find((source) => source.fonte === "MB") || item;
      const description = descriptionSource.descricao
        || descriptionSource.descricao_base
        || summaries[descriptionSource.id]
        || sources.map((source) => summaries[source.id]).find(Boolean);
      card.appendChild(makeText("p", "catalog-description-label", "Resumo"));
      card.appendChild(makeText(
        "p",
        description ? "catalog-description" : "catalog-description catalog-description-missing",
        description || "Resumo não cadastrado.",
      ));

      fragment.appendChild(card);
    });
    results.appendChild(fragment);
  };

  try {
    const books = ["MB", "CI", "CII"];
    const dataByBook = await Promise.all(books.map(async (book) => {
      const basePath = `data/json_imports/${book.toLowerCase()}`;
      const files = ["catalogo", "localizacoes", "resumos"];
      const responses = await Promise.all(files.map((file) => fetch(`${basePath}/${file}.json`)));
      const failedResponse = responses.find((response) => !response.ok);
      if (failedResponse) {
        throw new Error(`Falha ao carregar os dados de ${book} (HTTP ${failedResponse.status}).`);
      }

      const [items, locations, summaries] = await Promise.all(responses.map((response) => response.json()));
      if (!Array.isArray(items)) throw new Error(`O catálogo de ${book} não possui o formato esperado.`);
      if (!locations || typeof locations !== "object" || Array.isArray(locations)) {
        throw new Error(`As localizações de ${book} não possuem o formato esperado.`);
      }
      if (!summaries || typeof summaries !== "object" || Array.isArray(summaries)) {
        throw new Error(`Os resumos de ${book} não possuem o formato esperado.`);
      }
      return { items, locations, summaries };
    }));

    const items = dataByBook.flatMap((data) => data.items);
    const locations = Object.assign({}, ...dataByBook.map((data) => data.locations));
    const summaries = Object.assign({}, ...dataByBook.map((data) => data.summaries));

    render(items, locations, summaries);
    searchInput.addEventListener("input", () => render(items, locations, summaries));
  } catch (error) {
    console.error("Não foi possível carregar os catálogos.", error);
    results.appendChild(makeText("p", "search-message search-error", "Não foi possível carregar o catálogo. Verifique a conexão e tente recarregar a página."));
  }
});