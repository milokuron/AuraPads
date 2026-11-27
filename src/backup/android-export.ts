interface AndroidExportBridge {
  begin(filename: string): boolean
  append(base64: string): boolean
  finish(): boolean
  abort(): void
}

declare global {
  interface Window {
    AuraPadsAndroid?: AndroidExportBridge
  }
}

function readChunk(chunk: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1])
    reader.onerror = () => reject(new Error('No se pudo preparar el archivo.'))
    reader.readAsDataURL(chunk)
  })
}

export async function saveAndroidFile(bridge: AndroidExportBridge, blob: Blob, filename: string) {
  if (!bridge.begin(filename)) throw new Error('No se pudo iniciar la exportación.')
  try {
    const chunkSize = 128 * 1024
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const data = await readChunk(blob.slice(offset, offset + chunkSize))
      if (!bridge.append(data)) throw new Error('No se pudo preparar el archivo.')
    }
    await new Promise<void>((resolve, reject) => {
      const onResult = (event: Event) => {
        const detail = (event as CustomEvent<string | null>).detail
        if (detail) reject(new Error(detail))
        else resolve()
      }
      window.addEventListener('aurapads-export', onResult, { once: true })
      if (!bridge.finish()) {
        window.removeEventListener('aurapads-export', onResult)
        reject(new Error('No se pudo abrir el selector de archivos.'))
      }
    })
  } catch (error) {
    bridge.abort()
    throw error
  }
}
