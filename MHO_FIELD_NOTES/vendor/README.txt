Offline OCR: tesseract.js 7.0.0, its matching tesseract.js-core, and tesseract-ocr/tessdata_fast jpn/eng.
Sources: https://github.com/naptha/tesseract.js ; https://github.com/naptha/tesseract.js-core ; https://github.com/tesseract-ocr/tessdata_fast
LSTM-only WASM core and compressed model data are embedded for file:// use. The application intercepts model requests inside its worker and blocks other requests. Screenshots remain on the device.
