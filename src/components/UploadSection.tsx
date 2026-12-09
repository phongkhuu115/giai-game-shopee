import { useCallback, useEffect, useRef, useState } from 'react'

type Props = {
  onFile: (file: File | Blob) => void
  status: { html: string; cls: '' | 'ok' | 'err' } | null
  thumbUrl: string | null
}

export function UploadSection({ onFile, status, thumbUrl }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  const handleFiles = useCallback(
    (files: FileList | null) => {
      const f = files?.[0]
      if (f) onFile(f)
    },
    [onFile],
  )

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const it = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith('image/'))
      if (it) {
        const f = it.getAsFile()
        if (f) onFile(f)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [onFile])

  useEffect(() => {
    if (!previewOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [previewOpen])

  useEffect(() => {
    setPreviewOpen(false)
  }, [thumbUrl])

  return (
    <aside
      className={`source${over ? ' over' : ''}${thumbUrl ? ' has-thumb' : ''}`}
      aria-label="Ảnh nguồn"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        handleFiles(e.dataTransfer.files)
      }}
    >
      <div className="source-top">
        <span className="kicker-line">Ảnh nguồn</span>
        <div className="source-actions">
          <button type="button" className="btn sm" onClick={() => inputRef.current?.click()}>
            {thumbUrl ? 'Đổi ảnh' : 'Chọn ảnh'}
          </button>
          <button
            type="button"
            className="btn sm ghost"
            onClick={async () => {
              const res = await fetch(`${import.meta.env.BASE_URL}samples/puzzle.png`)
              onFile(await res.blob())
            }}
          >
            Mẫu
          </button>
        </div>
      </div>

      {thumbUrl ? (
        <button
          type="button"
          className="source-preview"
          onClick={() => setPreviewOpen(true)}
          aria-label="Xem ảnh đang chọn phóng to"
        >
          <img src={thumbUrl} alt="Ảnh đang chọn" />
          <span>Phóng to</span>
        </button>
      ) : (
        <button type="button" className="source-empty" onClick={() => inputRef.current?.click()}>
          Thả ảnh vào đây
          <small>hoặc Ctrl+V</small>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          handleFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {status ? (
        <div
          className={`status${status.cls ? ` ${status.cls}` : ''}`}
          dangerouslySetInnerHTML={{ __html: status.html }}
        />
      ) : null}

      {previewOpen && thumbUrl ? (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh đang chọn"
          onClick={() => setPreviewOpen(false)}
        >
          <div className="lightbox-panel" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-bar">
              <span className="lightbox-title">Ảnh đang chọn</span>
              <button type="button" className="btn sm" onClick={() => setPreviewOpen(false)}>
                Đóng
              </button>
            </div>
            <img className="lightbox-img" src={thumbUrl} alt="Ảnh đang chọn phóng to" />
          </div>
        </div>
      ) : null}
    </aside>
  )
}
