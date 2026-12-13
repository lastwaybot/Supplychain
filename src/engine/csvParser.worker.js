import { parseCsv } from "./parseCsv.js";

self.onmessage = async ({ data: file }) => {
  try {
    self.postMessage({ result: await parseCsv(file) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
