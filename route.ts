// src/app/api/jobs/analyze/route.ts
import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { searchRAG } from '@/lib/rag'
import { systemPrompt, userPrompt } from '@/lib/prompt'
import type { AnalyzeInput } from '@/lib/types'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    // 1) 入力
    const body = (await req.json()) as AnalyzeInput & { rdf?: boolean }
    const { mode, tone, payload } = body || ({} as any)

    // 2) 前提チェック（ここで落ちるときはメッセージを返す）
    const key = process.env.OPENAI_API_KEY
    const baseURL = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
    const chatModel = process.env.MODEL_CHAT || 'gpt-4o-mini'
    const embedModel = process.env.MODEL_EMBED || 'text-embedding-3-small'
    if (!key) {
      return NextResponse.json(
        { error: 'OPENAI_API_KEY が未設定です（.env.local を確認）' },
        { status: 500 }
      )
    }
    if (!mode || !tone) {
      return NextResponse.json(
        { error: 'mode / tone が未指定です（フロントからのPOSTを確認）' },
        { status: 400 }
      )
    }

    // 3) RAG（こけても無視して進める）
    let context = ''
    try {
      const query = payload && typeof payload === 'object'
        ? JSON.stringify(payload).slice(0, 400)
        : String(payload ?? '')
      const docs = await searchRAG(query)
      context = docs.map(d => `# ${d.title}\n${d.text}`).join('\n---\n')
    } catch {
      // 失敗しても context は空のまま
    }

    // 4) OpenAI呼び出し
    const client = new OpenAI({ apiKey: key, baseURL })
    const sys = systemPrompt(tone, (body as any).rdf === true)
    const usr = `${userPrompt(mode, payload)}\n\n# 参考（Jobs風コーパス要約）\n${context}`

    const r = await client.chat.completions.create({
      model: chatModel,
      temperature: 0.5,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: usr }
      ]
    })

    const text = r.choices?.[0]?.message?.content?.trim() || ''
    const parsed = parseJobsOutput(text)

    const res = {
      score: heuristicScore(parsed),
      heading: parsed.heading,
      bullets: parsed.bullets,
      decision: parsed.decision,
      next_action: parsed.next
    }
    return NextResponse.json(res)
  } catch (e: any) {
    // 5) 例外の内容を見やすく返す（HTMLでなくJSONで）
    const msg = e?.message || String(e)
    return NextResponse.json(
      { error: msg.startsWith('Error: ') ? msg.slice(7) : msg },
      { status: 500 }
    )
  }
}

function parseJobsOutput(out: string) {
  const heading = (out.match(/^(.*)$/m)?.[1] || '').trim()
  const bullets = Array.from(out.matchAll(/^[-•・]\s*(.+)$/gm)).map(m => m[1].trim()).slice(0, 3)
  const decision = (out.match(/決断[:：]\s*(.+)/)?.[1] || '').trim()
  const next = (out.match(/次アクション[:：]\s*(.+)/)?.[1] || '').trim()
  return { heading, bullets, decision, next }
}

function heuristicScore(p: { heading: string; bullets: string[]; decision: string }) {
  let s = 0
  if (p.heading.length <= 24) s += 25
  if (p.bullets.length === 3) s += 25
  if (p.decision) s += 25
  if (/捨て|削る|一点|集中|最小|シンプル/.test(p.decision)) s += 25
  return s
}
