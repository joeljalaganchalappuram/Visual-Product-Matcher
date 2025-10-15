import React, { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { motion, AnimatePresence } from 'framer-motion'
import { Toaster, toast } from 'sonner'

type Product = {
  id: string
  name?: string
  category?: string
  image_url: string
  price?: number
  brand?: string
  score?: number
}

const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE || 'https://backend-l7r4.onrender.com' })

export default function App() {
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState<string>('')
  const [results, setResults] = useState<Product[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [category, setCategory] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [gender, setGender] = useState('')
  const [brand, setBrand] = useState('')
  const [minScore, setMinScore] = useState(0)
  const [topN, setTopN] = useState(12)

  const fileInputRef = useRef<HTMLInputElement>(null)

  const canSearch = useMemo(() => !!preview, [preview])

  useEffect(() => {
    api.get('/api/categories').then(r => setCategories(r.data || [])).catch(() => {})
  }, [])

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    const reader = new FileReader()
    reader.onload = () => setPreview(reader.result as string)
    reader.readAsDataURL(f)
    setUrl('')
    setResults([])
  }

  function onLoadUrl() {
    if (!url.trim()) return
    setFile(null)
    setPreview(url.trim())
    setResults([])
  }

  async function onSearch() {
    if (!canSearch) return
    setLoading(true)
    setError(null)
    try {
      let res
      if (file) {
        const form = new FormData()
        form.append('file', file)
        res = await api.post(`/api/search?topN=${topN}&minScore=${minScore/100}${category?`&category=${encodeURIComponent(category)}`:''}`, form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      } else if (preview.startsWith('http')) {
        res = await api.post(`/api/search-url?topN=${topN}&minScore=${minScore/100}${category?`&category=${encodeURIComponent(category)}`:''}`, { image_url: preview })
      } else {
        toast.error('Please upload a file or provide a valid image URL')
        setLoading(false)
        return
      }
      let items = res.data as Product[]
      if (brand) items = items.filter(p => (p.brand||'').toLowerCase().includes(brand.toLowerCase()))
      if (gender) items = items.filter(p => (p.name||'').toLowerCase().includes(gender.toLowerCase()))
      setResults(items)
    } catch (e: any) {
      console.error(e)
      setError(e?.response?.data?.detail || 'Search failed. Try again.')
      toast.error('Search failed')
    } finally {
      setLoading(false)
    }
  }

  function onRefine() {
    if (results.length === 0) return
    // client-side refine by threshold/topN/category without re-uploading
    const filtered = (results || [])
      .filter(r => (category ? (r.category||'').toLowerCase() === category.toLowerCase() : true))
      .filter(r => (typeof r.score === 'number' ? r.score >= (minScore/100) : true))
      .slice(0, Math.max(1, Math.min(50, topN)))
    setResults(filtered)
  }

  function onClear() {
    setFile(null)
    setUrl('')
    setPreview('')
    setResults([])
    setError(null)
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 via-white to-pink-50 text-gray-900">
      <Toaster position="top-center" richColors />

      <header className="max-w-6xl mx-auto px-4 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="logo" className="w-6 h-6" />
          <div className="font-semibold">visualmatcher</div>
        </div>
        <div className="flex items-center gap-2">
          <a href="#/docs" className="text-sm px-3 py-1.5 rounded-md border">Documentation</a>
          <a href="#" className="text-sm px-3 py-1.5 rounded-md border">Source</a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4">
        <section className="text-center py-8">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-gray-900 via-indigo-700 to-fuchsia-700 bg-clip-text text-transparent">Your image on a custom match.</h1>
          <p className="mt-3 text-gray-600">Capture the look you love. Upload a photo and we’ll find visually similar fashion products across our catalog.</p>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-3xl mx-auto">
            <div className="flex items-start gap-2"><span className="text-blue-600 mt-1">✓</span><div>High‑quality visual similarity search</div></div>
            <div className="flex items-start gap-2"><span className="text-blue-600 mt-1">✓</span><div>Fast results with adjustable similarity</div></div>
            <div className="flex items-start gap-2"><span className="text-blue-600 mt-1">✓</span><div>Works on desktop and mobile</div></div>
          </div>
        </section>

        <section className="bg-white/80 backdrop-blur rounded-2xl shadow-sm border border-indigo-100 p-5 md:p-6">
          <div className="border-2 border-dashed rounded-xl p-5 border-transparent bg-gradient-to-r from-indigo-100 to-pink-100">
            <div className="flex flex-col items-center gap-3">
              <button onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded-md text-sm text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:from-indigo-500 hover:to-fuchsia-500">Choose image</button>
              <input ref={fileInputRef} onChange={onFileChange} type="file" accept="image/*" className="hidden" />
              <div className="w-full max-w-2xl">
                <input value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border px-3 py-2 text-sm" />
                <div className="flex justify-end mt-2">
                  <button onClick={onLoadUrl} className="px-3 py-1.5 text-sm rounded-md border bg-gradient-to-r from-white to-indigo-50">Load URL</button>
                </div>
              </div>
              <div className="w-full max-w-2xl mt-3 aspect-video bg-gradient-to-br from-gray-50 to-indigo-50 rounded-md overflow-hidden flex items-center justify-center">
                {preview ? (
                  <motion.img initial={{ opacity: 0 }} animate={{ opacity: 1 }} src={preview} alt="preview" className="max-h-full" />
                ) : (
                  <span className="text-sm text-gray-500">Drop an image or paste a URL above</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-5">
            <div>
              <div className="text-sm text-gray-700">Similarity slider: {(minScore).toFixed(0)}%</div>
              <input type="range" min={0} max={100} value={minScore} onChange={e=>setMinScore(Number(e.target.value))} className="w-full" />
              <div className="text-[11px] text-gray-500 mt-1">Higher = more similar results.</div>
            </div>
            <div>
              <div className="text-sm text-gray-700">Gender</div>
              <select value={gender} onChange={e=>setGender(e.target.value)} className="w-full rounded-md border px-3 py-2 text-sm">
                <option value="">Any gender</option>
                <option value="men">Men</option>
                <option value="women">Women</option>
                <option value="boys">Boys</option>
                <option value="girls">Girls</option>
              </select>
            </div>
            <div>
              <div className="text-sm text-gray-700">Brand</div>
              <input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Any brand" className="w-full rounded-md border px-3 py-2 text-sm" />
            </div>
            <div>
              <div className="text-sm text-gray-700">Category</div>
              <select value={category} onChange={e=>setCategory(e.target.value)} className="w-full rounded-md border px-3 py-2 text-sm">
                <option value="">Any category</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

          <div className="mt-4 flex items-center gap-3 justify-end">
            <button onClick={onClear} className="px-4 py-2 rounded-md bg-white border hover:bg-gradient-to-r hover:from-white hover:to-indigo-50">Clear</button>
            <button onClick={onSearch} disabled={!canSearch || loading} className="px-4 py-2 rounded-md text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:from-indigo-500 hover:to-fuchsia-500 disabled:opacity-50">{loading ? 'Searching…' : 'Search'}</button>
          </div>
        </section>

        <section className="mt-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            <AnimatePresence>
              {loading
                ? Array.from({ length: 12 }).map((_, i) => (
                    <motion.div key={`sk-${i}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="h-52 bg-white rounded-lg shadow-sm overflow-hidden">
                      <div className="animate-pulse w-full h-full bg-gradient-to-r from-indigo-50 via-gray-100 to-pink-50" />
                    </motion.div>
                  ))
                : results.map((p) => (
                    <motion.div key={p.id} layout initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="bg-white rounded-lg shadow-sm overflow-hidden">
                      <div className="aspect-square bg-gradient-to-br from-gray-100 to-indigo-50 overflow-hidden">
                        <img src={p.image_url} alt={p.name || p.id} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-3 space-y-1">
                        <div className="text-sm font-medium line-clamp-2">{p.name || p.id}</div>
                        <div className="text-xs text-transparent bg-gradient-to-r from-indigo-700 to-fuchsia-700 bg-clip-text">{p.category}</div>
                        {typeof p.score === 'number' && (
                          <div className="text-xs font-medium text-transparent bg-gradient-to-r from-blue-600 to-fuchsia-600 bg-clip-text">{(p.score * 100).toFixed(2)}%</div>
                        )}
                      </div>
                    </motion.div>
                  ))}
            </AnimatePresence>
          </div>
        </section>
      </main>
    </div>
  )
}
