import * as pdfjsLib from "../vendor/pdfjs/pdf.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "../vendor/pdfjs/pdf.worker.js",
  import.meta.url,
).href;

const params = new URLSearchParams(window.location.search);
const book = params.get("book") || "";
const itemName = params.get("item") || "Item";
const targetPage = Number.parseInt(params.get("page") || "1", 10);
const bbox = (params.get("bbox") || "").split(",").map(Number);
const hasBoundingBox = bbox.length === 4 && bbox.every(Number.isFinite);
const bookNames = {
  MB: "Módulo Básico (com apêndice)",
  CI: "Compêndio I",
  CII: "Compêndio II",
  PI: "Prontuário de Informações",
};

const stage = document.getElementById("pdf-stage");
const status = document.getElementById("viewer-status");
const pageWrap = document.getElementById("pdf-page-wrap");
const canvas = document.getElementById("pdf-canvas");
const highlight = document.getElementById("pdf-location-highlight");
const itemTitle = document.getElementById("viewer-item-title");
const reference = document.getElementById("viewer-reference");
const pageIndicator = document.getElementById("page-indicator");
const zoomIndicator = document.getElementById("zoom-indicator");
const previousButton = document.getElementById("page-previous");
const nextButton = document.getElementById("page-next");

let pdfDocument;
let currentPage = targetPage;
let zoom = 2;
let renderTask;
let renderSequence = 0;

itemTitle.textContent = itemName;
reference.textContent = `${bookNames[book] || book || "Livro"} · página ${targetPage}`;
document.title = `${itemName} — ${bookNames[book] || "GURPS DB"}`;

const readStoredPdf = (bookCode) => new Promise((resolve, reject) => {
  const openRequest = indexedDB.open("gurps-book-pdfs", 1);
  openRequest.onupgradeneeded = () => {
    if (!openRequest.result.objectStoreNames.contains("pdfs")) {
      openRequest.result.createObjectStore("pdfs");
    }
  };
  openRequest.onerror = () => reject(openRequest.error || new Error("Falha ao abrir os livros armazenados."));
  openRequest.onsuccess = () => {
    const database = openRequest.result;
    const request = database.transaction("pdfs", "readonly").objectStore("pdfs").get(bookCode);
    request.onerror = () => {
      database.close();
      reject(request.error || new Error("Falha ao ler o PDF armazenado."));
    };
    request.onsuccess = () => {
      const record = request.result;
      database.close();
      if (!record || !(record.blob instanceof Blob)) {
        reject(new Error(`O PDF do ${bookNames[bookCode] || bookCode} ainda não foi carregado. Selecione-o na aba Fontes & Livros.`));
        return;
      }
      resolve(record);
    };
  };
});

const showError = (error) => {
  console.error("Não foi possível exibir o PDF.", error);
  status.hidden = false;
  status.classList.add("viewer-status-error");
  status.textContent = error.message || "Não foi possível abrir o livro.";
  pageWrap.hidden = true;
};

const updateControls = () => {
  pageIndicator.textContent = `${currentPage} / ${pdfDocument.numPages}`;
  zoomIndicator.textContent = `${Math.round(zoom * 100)}%`;
  previousButton.disabled = currentPage <= 1;
  nextButton.disabled = currentPage >= pdfDocument.numPages;
};

const renderPage = async (pageNumber) => {
  if (!pdfDocument || pageNumber < 1 || pageNumber > pdfDocument.numPages) return;
  currentPage = pageNumber;
  const sequence = ++renderSequence;
  if (renderTask) renderTask.cancel();

  status.hidden = false;
  status.classList.remove("viewer-status-error");
  status.textContent = "Renderizando página...";
  highlight.hidden = true;

  const page = await pdfDocument.getPage(pageNumber);
  const viewport = page.getViewport({ scale: zoom });
  const pixelRatio = window.devicePixelRatio || 1;
  const context = canvas.getContext("2d");
  canvas.width = Math.floor(viewport.width * pixelRatio);
  canvas.height = Math.floor(viewport.height * pixelRatio);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;
  pageWrap.style.width = `${viewport.width}px`;
  pageWrap.style.height = `${viewport.height}px`;

  renderTask = page.render({
    canvasContext: context,
    viewport,
    transform: pixelRatio === 1 ? null : [pixelRatio, 0, 0, pixelRatio, 0, 0],
  });
  try {
    await renderTask.promise;
  } catch (error) {
    if (error.name === "RenderingCancelledException") return;
    throw error;
  }
  if (sequence !== renderSequence) return;

  if (hasBoundingBox && pageNumber === targetPage) {
    const pageTop = page.view[3];
    const topLeft = viewport.convertToViewportPoint(bbox[0] + page.view[0], pageTop - bbox[1]);
    const bottomRight = viewport.convertToViewportPoint(bbox[2] + page.view[0], pageTop - bbox[3]);
    const left = Math.min(topLeft[0], bottomRight[0]);
    const top = Math.min(topLeft[1], bottomRight[1]);
    highlight.style.left = `${left}px`;
    highlight.style.top = `${top}px`;
    highlight.style.width = `${Math.abs(bottomRight[0] - topLeft[0])}px`;
    highlight.style.height = `${Math.abs(bottomRight[1] - topLeft[1])}px`;
    highlight.hidden = false;
  }

  status.hidden = true;
  pageWrap.hidden = false;
  updateControls();
  if (hasBoundingBox && pageNumber === targetPage) {
    highlight.scrollIntoView({ block: "center", inline: "center", behavior: "auto" });
  } else {
    stage.scrollTo({ top: 0, behavior: "auto" });
  }
};

const loadBook = async () => {
  if (!bookNames[book]) throw new Error("O código do livro no link não é reconhecido.");
  const record = await readStoredPdf(book);
  const data = await record.blob.arrayBuffer();
  pdfDocument = await pdfjsLib.getDocument({ data }).promise;
  if (!Number.isInteger(targetPage) || targetPage < 1 || targetPage > pdfDocument.numPages) {
    throw new Error(`A página ${targetPage} não existe neste PDF.`);
  }

  updateControls();
  await renderPage(targetPage);
};

previousButton.addEventListener("click", () => {
  renderPage(currentPage - 1).catch(showError);
});
nextButton.addEventListener("click", () => {
  renderPage(currentPage + 1).catch(showError);
});
document.getElementById("zoom-out").addEventListener("click", () => {
  zoom = Math.max(0.6, zoom - 0.15);
  renderPage(currentPage).catch(showError);
});
document.getElementById("zoom-in").addEventListener("click", () => {
  zoom = Math.min(2.4, zoom + 0.15);
  renderPage(currentPage).catch(showError);
});

loadBook().catch(showError);
