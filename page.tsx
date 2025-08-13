'use client'
import { useEffect, useMemo, useState } from 'react'
import type { AnalyzeResult } from '@/lib/types'

const modes = [
  { key: 'pitch', label: 'Pitch' },
  { key: 'critique', label: 'Critique' },
  { key: 'copy', label: 'Copy' },
  { key: 'prioritizer', label: 'Prioritize' },
  { key: 'launch', label: 'Launch' },
  { key: 'therapy', label: 'Therapy' }
] as const

type Mode = typeof modes[number]['key']
const tones = ['Brutal', 'Kind', 'Neutral'] as const

export default function Page() {
  const [mode, setMode] = useState<Mode>('pitch')
  const [tone, setTone] = useState<'Brutal'|'Kind'|'Neutral'>('Brutal')
  const [rdf, setRdf] = useState(false) // Reality Distortion Field
  const [payload, setPayload] = useState('')
  const [loading, setLoading] = useState(false)
  const [res, setRes] = useState<AnalyzeResult | null>(null)

  async function run() {
    if (loading) return
    setLoading(true)
    setRes(null)
    try {
      const r = await fetch('/api/jobs/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, tone, rdf, payload: safeJson(payload) })
      })

      // HTMLエラーページ対策: まず text() で受けてから JSON.parse
      const text = await r.text()
      let data: any
      try { data = JSON.parse(text) } catch {
        throw new Error(`API ${r.status}: ${text.slice(0,200)}`)
      }
      if (!r.ok) throw new Error(data?.error || `API ${r.status}`)

      setRes(data as AnalyzeResult)
    } catch (e) {
      console.error(e)
      const msg = e instanceof Error ? e.message : String(e)
      alert(`Analyzeに失敗しました
${msg}`)
    } finally { setLoading(false) }
  }

  useEffect(()=>{
    function onKey(e: KeyboardEvent){
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run()
    }
    window.addEventListener('keydown', onKey)
    return ()=> window.removeEventListener('keydown', onKey)
  }, [mode, tone, payload, loading])

  const hint = useMemo(()=>{
    return mode === 'pitch'
      ? '{"目的":"誰のどの課題?","ユニーク":"一点差別化","証拠":"根拠","制約":"期間/予算"}'
      : '{"機能候補":["投稿","AI提案"],"制約":"2週間"}'
  }, [mode])

  return (
    <main className="min-h-screen">
      <header className="sticky top-0 z-10 backdrop-blur bg-white/70 border-b border-black/5">
        <div className="max-w-3xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="text-xl font-semibold">Jobs Wall</div>
          <div className="text-xs text-gray-500">Cmd/Ctrl + Enter で実行</div>
        </div>
      </header>

      <section className="max-w-3xl mx-auto px-5 py-10 space-y-8">
        <h1 className="text-4xl md:text-5xl font-semibold">削ぎ落とせ。核心だけ残す。</h1>
        <p className="text-gray-600 max-w-2xl">“Jobs風の審美眼”で、企画を <span className="underline decoration-black/20">見出し→要点3→決断</span> に圧縮。余分は切り捨てる。</p>

        {/* Controls */}
        <div className="card p-4 md:p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="seg" role="tablist" aria-label="Mode">
              {modes.map(m => (
                <button key={m.key} role="tab" aria-selected={mode===m.key}
                        data-active={mode===m.key} onClick={()=>setMode(m.key as Mode)}>
                  {m.label}
                </button>
              ))}
            </div>
            <div className="seg" role="tablist" aria-label="Tone">
              {tones.map(t => (
                <button key={t} role="tab" aria-selected={tone===t}
                        data-active={tone===t} onClick={()=>setTone(t)}>
                  {t}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" checked={rdf} onChange={e=>setRdf(e.target.checked)} />
              Reality Distortion
            </label>
            <button onClick={run} disabled={loading} className="btn ml-auto">
              {loading ? 'Analyzing…' : 'Analyze'}
            </button>
          </div>
          <textarea
            className="input font-mono h-44"
            placeholder={hint}
            value={payload}
            onChange={e=>setPayload(e.target.value)}
          />
          <small className="text-gray-500">入力はJSONでも自然文でもOK。RAGが有効なら参考ソースも表示。</small>
        </div>

        {res && (
          <ResultCard res={res} />
        )}

        <Disclosure />
      </section>
    </main>
  )
}

function ResultCard({ res }: { res: AnalyzeResult }){
  return (
    <div className="card p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-gray-500">Jobs Score</div>
        <div className="text-2xl font-semibold tabular-nums">{res.score}</div>
      </div>
      <h2 className="text-3xl font-semibold tracking-tight">{res.heading}</h2>
      <ul className="space-y-2">
        {res.bullets?.map((b,i)=> (
          <li key={i} className="flex gap-3">
            <span className="mt-1 h-1.5 w-1.5 rounded-full bg-black/80 shrink-0" />
            <p>{b}</p>
          </li>
        ))}
      </ul>
      <div className="border-t border-black/10 pt-4">
        <div className="text-sm text-gray-500">決断</div>
        <p className="text-lg">{res.decision}</p>
      </div>
      {res.next_action && (
        <div>
          <div className="text-sm text-gray-500">次アクション</div>
          <p>{res.next_action}</p>
        </div>
      )}
      {!!res.sources?.length && (
        <div className="text-sm text-gray-500">
          参考: {res.sources.map(s=> s.title).join(', ')}
        </div>
      )}
    </div>
  )
}

function safeJson(s: string) {
  try { return JSON.parse(s) } catch { return { text: s } }
}

function Disclosure() {
  return (
    <div className="text-xs text-gray-500">
      ※このシステムはスティーブ・ジョブズ本人ではなく、彼のスタイルを学習したコーチAIです。助言は法務・投資・医療の専門的助言の代替ではありません。
    </div>
  )
}