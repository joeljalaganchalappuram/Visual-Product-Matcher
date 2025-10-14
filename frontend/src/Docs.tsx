import React from 'react'

export default function Docs() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 via-white to-pink-50 text-gray-900">
      <header className="max-w-6xl mx-auto px-4 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <a href="#/" className="flex items-center gap-2">
            <img src="/logo.svg" alt="logo" className="w-6 h-6" />
            <div className="font-semibold">visualmatcher</div>
          </a>
        </div>
        <div className="flex items-center gap-2">
          <a href="#/" className="text-sm px-3 py-1.5 rounded-md border">Back to app</a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pb-20">
        <section className="text-center py-8">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-gray-900 via-indigo-700 to-fuchsia-700 bg-clip-text text-transparent">Documentation</h1>
          <p className="mt-3 text-gray-600">Overview, features, stack, structure, and flow.</p>
        </section>

        <div className="space-y-8">
          <section className="bg-white/80 backdrop-blur rounded-2xl shadow-sm border border-indigo-100 p-6">
            <div className="flex items-start gap-3">
              <span className="text-2xl">📘</span>
              <div>
                <h2 className="text-xl font-semibold">Project Overview</h2>
                <p className="mt-2 text-gray-700">Visual Product Matcher is an AI-powered web application that helps users discover visually similar products by uploading an image or providing an image URL. The system analyzes the image using a pre-trained model to generate visual embeddings and compares them against a curated product index to return the most visually similar results.</p>
                <p className="mt-2 text-gray-700">It mimics e-commerce image search, combining machine vision with an intuitive, responsive interface.</p>
              </div>
            </div>
          </section>

          <section className="bg-white/80 backdrop-blur rounded-2xl shadow-sm border border-indigo-100 p-6">
            <div className="flex items-start gap-3">
              <span className="text-2xl">✨</span>
              <div className="w-full">
                <h2 className="text-xl font-semibold">Features List</h2>
                <ul className="mt-3 grid sm:grid-cols-2 gap-2 text-gray-700 list-disc pl-5">
                  <li>Image Upload & URL Input</li>
                  <li>Visual Search with AI-based similarity matching</li>
                  <li>Similarity Scores on each result</li>
                  <li>Filtering by similarity threshold and category</li>
                  <li>Product Metadata: name, category, price, brand</li>
                  <li>Responsive Design (desktop & mobile)</li>
                  <li>Error Handling & Loading States</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white/80 backdrop-blur rounded-2xl shadow-sm border border-indigo-100 p-6">
            <div className="flex items-start gap-3">
              <span className="text-2xl">🧰</span>
              <div className="w-full">
                <h2 className="text-xl font-semibold">Tech Stack Used</h2>
                <div className="mt-3 grid md:grid-cols-2 gap-4 text-gray-700">
                  <div>
                    <div className="font-medium">Frontend</div>
                    <div>React + Tailwind CSS + Framer Motion</div>
                  </div>
                  <div>
                    <div className="font-medium">Backend</div>
                    <div>FastAPI (Python) with REST endpoints</div>
                  </div>
                  <div>
                    <div className="font-medium">AI Model</div>
                    <div>CLIP (Contrastive Language–Image Pre-training)</div>
                  </div>
                  <div>
                    <div className="font-medium">Data</div>
                    <div>Local JSON products + NumPy embeddings
                    </div>
                  </div>
                  <div>
                    <div className="font-medium">Hosting</div>
                    <div>Frontend: Vite build (Netlify/Vercel ready) • Backend: Uvicorn on Render/Railway</div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white/80 backdrop-blur rounded-2xl shadow-sm border border-indigo-100 p-6">
            <div className="flex items-start gap-3">
              <span className="text-2xl">🗂</span>
              <div className="w-full">
                <h2 className="text-xl font-semibold">Folder Structure</h2>
                <pre className="mt-3 text-sm bg-gradient-to-br from-gray-50 to-indigo-50 p-4 rounded-lg overflow-auto">
{`visual-product-matcher/
├── frontend/
│   ├── public/
│   │   └── logo.svg
│   ├── src/
│   │   ├── App.tsx
│   │   ├── Docs.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   └── vite.config.ts
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── clip_model.py
│   │   └── index_store.py
│   ├── data/
│   │   ├── products.json
│   │   └── embeddings.npy
│   └── scripts/
│       └── build_index.py
│
└── README.md`}
                </pre>
              </div>
            </div>
          </section>

          <section className="bg-white/80 backdrop-blur rounded-2xl shadow-sm border border-indigo-100 p-6">
            <div className="flex items-start gap-3">
              <span className="text-2xl">⚙️</span>
              <div className="w-full">
                <h2 className="text-xl font-semibold">How It Works (Flow Summary)</h2>
                <ol className="mt-3 list-decimal pl-5 space-y-2 text-gray-700">
                  <li>User Input: Upload an image or paste a URL.</li>
                  <li>Backend Processing: FastAPI loads the image and extracts a CLIP embedding.</li>
                  <li>Database Comparison: Pre-computed product embeddings are compared via cosine similarity.</li>
                  <li>Ranking & Filtering: Top matches ranked by score; optional category filtering.</li>
                  <li>Frontend Display: Results show product image, name, category, and similarity.</li>
                  <li>Interactivity: Adjust filters or try another image without refreshing.</li>
                </ol>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
