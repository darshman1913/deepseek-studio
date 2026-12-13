import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'

const theme = {
  background: '#141517', foreground: '#e9eaee', cursor: '#6689e8', cursorAccent: '#141517',
  selectionBackground: 'rgba(102,137,232,.28)',
  black: '#1b1c1f', red: '#e17878', green: '#64bd91', yellow: '#d6ae65', blue: '#6689e8',
  magenta: '#b58be0', cyan: '#5fb7c4', white: '#c9ccd3',
  brightBlack: '#565a63', brightRed: '#ea8c8c', brightGreen: '#79cda4', brightYellow: '#e0bd7f',
  brightBlue: '#8aa6ef', brightMagenta: '#c6a4ea', brightCyan: '#7fccd8', brightWhite: '#f0f0f3'
}

export function AgentTerminal({ id, active }: { id: string; active: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  useEffect(() => {
    if (!hostRef.current) return
    const term = new Terminal({
      fontFamily: 'Cascadia Mono, JetBrains Mono, Consolas, monospace',
      fontSize: 13, lineHeight: 1.35, letterSpacing: 0,
      cursorBlink: true, cursorStyle: 'bar', theme, allowProposedApi: true,
      scrollback: 5000, macOptionIsMeta: false
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon((_e, uri) => window.studio.openExternal(uri)))
    term.open(hostRef.current)
    termRef.current = term; fitRef.current = fit
    try { fit.fit() } catch { /* ignore */ }

    // ---- clipboard: terminals need this wired explicitly ----
    const doPaste = () => { window.studio.clipboardRead().then((t) => { if (t) term.paste(t) }).catch(() => {}) }
    const doCopy = () => { const s = term.getSelection(); if (s) window.studio.clipboardWrite(s) }
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown' || !e.ctrlKey || e.altKey) return true
      const k = e.key.toLowerCase()
      // Ctrl+V / Ctrl+Shift+V: let xterm's own native paste event insert the text once.
      // Returning false suppresses the literal ^V (\x16) xterm would otherwise send, without
      // double-pasting (doing a manual paste here too fires alongside the native one).
      if (k === 'v') return false
      if (k === 'c') {
        if (e.shiftKey) { doCopy(); return false }             // Ctrl+Shift+C -> copy
        if (term.hasSelection()) { doCopy(); return false }    // Ctrl+C with selection -> copy
        return true                                            // Ctrl+C, no selection -> interrupt
      }
      return true
    })
    const host = hostRef.current
    const onCtx = (e: MouseEvent) => {
      e.preventDefault()
      if (term.hasSelection()) { doCopy(); term.clearSelection() } else { doPaste() }
    }
    host.addEventListener('contextmenu', onCtx)

    const offData = window.studio.onPtyData((p) => { if (p.id === id) term.write(p.data) })
    const onInput = term.onData((d) => window.studio.writeSession(id, d))
    const push = () => { try { fit.fit(); window.studio.resizeSession(id, term.cols, term.rows) } catch { /* ignore */ } }
    push()
    const ro = new ResizeObserver(() => push())
    ro.observe(hostRef.current)

    return () => { offData(); onInput.dispose(); ro.disconnect(); host.removeEventListener('contextmenu', onCtx); term.dispose(); termRef.current = null }
  }, [id])

  useEffect(() => {
    if (active && fitRef.current && termRef.current) {
      requestAnimationFrame(() => { try { fitRef.current!.fit(); termRef.current!.focus(); window.studio.resizeSession(id, termRef.current!.cols, termRef.current!.rows) } catch { /* ignore */ } })
    }
  }, [active, id])

  return <div ref={hostRef} className="term-host" style={{ display: active ? 'block' : 'none' }} />
}
