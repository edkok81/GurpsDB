document.addEventListener("DOMContentLoaded", async () => {
  const inputs = [...document.querySelectorAll("input[type='file'][data-book]")];
  if (inputs.length === 0) return;

  const setStatus = (book, message, isError = false) => {
    const status = document.getElementById(`status-pdf-${book.toLowerCase()}`);
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("book-file-error", isError);
  };
  const openDatabase = () => new Promise((resolve, reject) => {
    const request = indexedDB.open("gurps-book-pdfs", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("pdfs")) {
        request.result.createObjectStore("pdfs");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Falha ao abrir o armazenamento local."));
  });

  const readStoredFiles = (database) => new Promise((resolve, reject) => {
    const request = database.transaction("pdfs", "readonly").objectStore("pdfs").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Falha ao ler os PDFs armazenados."));
  });

  const storeFile = (database, book, file) => new Promise((resolve, reject) => {
    const transaction = database.transaction("pdfs", "readwrite");
    transaction.objectStore("pdfs").put({
      book,
      fileName: file.name,
      blob: file,
    }, book);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Falha ao salvar o PDF."));
    transaction.onabort = () => reject(transaction.error || new Error("O armazenamento do PDF foi cancelado."));
  });

  try {
    const database = await openDatabase();
    const storedFiles = await readStoredFiles(database);
    storedFiles.forEach((record) => {
      if (record.blob instanceof Blob && record.book) {
        setStatus(record.book, `${record.fileName} carregado`);
      }
    });

    inputs.forEach((input) => {
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        const book = input.dataset.book;
        if (!file || !book) return;
        if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
          setStatus(book, "Selecione um arquivo PDF.", true);
          input.value = "";
          return;
        }

        try {
          await storeFile(database, book, file);
          setStatus(book, `${file.name} carregado`);
        } catch (error) {
          console.error(`Não foi possível salvar o PDF ${book}.`, error);
          setStatus(book, "Falha ao salvar o PDF neste navegador.", true);
          input.value = "";
        }
      });
    });
  } catch (error) {
    console.error("Não foi possível inicializar o armazenamento dos PDFs.", error);
    inputs.forEach((input) => setStatus(input.dataset.book, "Armazenamento local indisponível.", true));
  }
});
