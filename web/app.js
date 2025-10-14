/*
Core client-side logic for Visual Product Matcher
- Loads MobileNet via TF.js
- Builds embeddings for a small gallery (from sample-index.json)
- Supports file upload or URL image input
- Computes cosine similarity and renders top-N results with scores and metadata
- Filtering by category and minimum score
- Responsive layout and basic error handling
*/

const els = {
  file: document.getElementById('file-input'),
  url: document.getElementById('url-input'),
  loadUrl: document.getElementById('load-url'),
  preview: document.getElementById('preview'),
  previewPlaceholder: document.getElementById('preview-placeholder'),
  find: document.getElementById('find-similar'),
  gallery: document.getElementById('gallery'),
  results: document.getElementById('results'),
  status: document.getElementById('status'),
  filterCategory: document.getElementById('filter-category'),
  filterMinScore: document.getElementById('filter-minscore'),
  minScoreLabel: document.getElementById('minscore-label'),
  filterTopN: document.getElementById('filter-topn'),
  cardTemplate: document.getElementById('card-template')
};

let mobilenetModel = null;
let gallery = [];
let galleryEmbeddings = new Map(); // id -> Float32Array
let minScore = 0.0; // 0..1

async function loadModel() {
  setStatus('Loading MobileNet model...');
  mobilenetModel = await mobilenet.load({ version: 2, alpha: 1.0 });
  setStatus('Model ready. Loading gallery...');
}

async function loadSampleIndex() {
  const res = await fetch('./sample-index.json');
  if (!res.ok) throw new Error('Failed to load sample-index.json');
  gallery = await res.json();
}

function setStatus(msg) {
  els.status.textContent = msg || '';
}

function renderCard(container, item, showScore) {
  const node = els.cardTemplate.content.firstElementChild.cloneNode(true);
  const img = node.querySelector('img');
  const name = node.querySelector('.name');
  const category = node.querySelector('.category');
  const score = node.querySelector('.score');

  img.src = item.url;
  img.alt = item.name || item.id;
  name.textContent = item.name || item.id;
  category.textContent = item.category || '';
  if (showScore && typeof item.score === 'number') {
    score.textContent = `${(item.score * 100).toFixed(2)}%`;
    score.classList.remove('hidden');
  }
  container.appendChild(node);
}

function clearChildren(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function updateMinScoreLabel() {
  const v = Number(els.filterMinScore.value) / 100.0;
  els.minScoreLabel.textContent = v.toFixed(2);
  minScore = v;
}

function populateCategoryFilter() {
  const cats = [...new Set(gallery.map(g => g.category).filter(Boolean))].sort();
  for (const c of cats) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    els.filterCategory.appendChild(opt);
  }
}

async function imageToTensorFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const t = tf.tidy(() => tf.browser.fromPixels(img).toFloat());
        resolve(t);
      } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = url;
  });
}

async function imageToTensorFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result;
      imageToTensorFromUrl(url).then(resolve).catch(reject);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function embedTensor(t) {
  // mobilenet.infer returns a Tensor of embeddings when passed {embedding:true} or a specific layer name
  const logits = mobilenetModel.infer(t, { embedding: true });
  // Ensure 1D vector
  const vec = tf.tidy(() => logits.squeeze());
  const arr = vec.dataSync();
  logits.dispose();
  vec.dispose();
  t.dispose();
  return new Float32Array(arr);
}

function cosineSim(a, b) {
  let dot = 0.0, na = 0.0, nb = 0.0;
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    const bi = b[i];
    dot += ai * bi;
    na += ai * ai;
    nb += bi * bi;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

async function buildGalleryEmbeddings() {
  setStatus('Building gallery embeddings (first load may take ~10-20s)...');
  let done = 0;
  for (const item of gallery) {
    try {
      const t = await imageToTensorFromUrl(item.url);
      const emb = embedTensor(t);
      galleryEmbeddings.set(item.id, emb);
    } catch (e) {
      console.warn('Failed to embed', item, e);
    } finally {
      done++;
      setStatus(`Embedding ${done}/${gallery.length} images...`);
      await new Promise(r => setTimeout(r)); // yield
    }
  }
  setStatus('Gallery ready.');
}

function applyFilters(itemsWithScore) {
  const cat = els.filterCategory.value;
  const topN = Math.max(1, Math.min(50, Number(els.filterTopN.value) || 12));
  return itemsWithScore
    .filter(x => x.score >= minScore)
    .filter(x => (cat ? x.category === cat : true))
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

async function findSimilarFromPreview() {
  if (!mobilenetModel) return;
  const src = els.preview.getAttribute('src');
  if (!src) return;
  setStatus('Embedding query image...');
  try {
    const t = await imageToTensorFromUrl(src);
    const q = embedTensor(t);
    const scored = [];
    for (const item of gallery) {
      const emb = galleryEmbeddings.get(item.id);
      if (!emb) continue;
      const score = cosineSim(q, emb);
      scored.push({ ...item, score });
    }
    q.fill(0); // minor cleanup
    const filtered = applyFilters(scored);
    clearChildren(els.results);
    for (const r of filtered) renderCard(els.results, r, true);
    setStatus(`Found ${filtered.length} similar results.`);
  } catch (e) {
    console.error(e);
    setStatus('Failed to compute similarity. Try another image.');
  }
}

function showPreview(url) {
  els.preview.src = url;
  els.preview.classList.remove('hidden');
  els.previewPlaceholder.classList.add('hidden');
  els.find.disabled = false;
}

function renderGallery() {
  clearChildren(els.gallery);
  for (const item of gallery) renderCard(els.gallery, item, false);
}

function wireEvents() {
  els.file.addEventListener('change', () => {
    const [file] = els.file.files || [];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => showPreview(reader.result);
    reader.readAsDataURL(file);
  });

  els.loadUrl.addEventListener('click', () => {
    const url = (els.url.value || '').trim();
    if (!url) return;
    showPreview(url);
  });

  els.filterMinScore.addEventListener('input', () => {
    updateMinScoreLabel();
  });

  els.filterCategory.addEventListener('change', () => {
    if (els.results.children.length) findSimilarFromPreview();
  });
  els.filterTopN.addEventListener('change', () => {
    if (els.results.children.length) findSimilarFromPreview();
  });

  els.find.addEventListener('click', () => {
    findSimilarFromPreview();
  });
}

async function init() {
  try {
    updateMinScoreLabel();
    wireEvents();
    await loadModel();
    await loadSampleIndex();
    populateCategoryFilter();
    renderGallery();
    await buildGalleryEmbeddings();
  } catch (e) {
    console.error(e);
    setStatus('Initialization failed. Check console for details.');
  }
}

init();
