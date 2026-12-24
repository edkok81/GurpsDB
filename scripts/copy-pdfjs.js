import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../node_modules/pdfjs-dist/build/", import.meta.url));
const license = fileURLToPath(new URL("../node_modules/pdfjs-dist/LICENSE", import.meta.url));
const destination = fileURLToPath(new URL("../vendor/pdfjs/", import.meta.url));

mkdirSync(destination, { recursive: true });
copyFileSync(`${source}pdf.min.mjs`, `${destination}pdf.js`);
copyFileSync(`${source}pdf.worker.min.mjs`, `${destination}pdf.worker.js`);
copyFileSync(license, `${destination}LICENSE`);
