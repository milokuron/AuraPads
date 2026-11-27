import { createServer } from 'node:http'
import { createReadStream, existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { host, port as defaultPort } from './address.mjs'

const port = Number(process.env.AURAPADS_PORT ?? defaultPort)
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error('AURAPADS_PORT debe ser un entero de 1024 a 65535.')
  process.exit(1)
}

const root = fileURLToPath(new URL('../dist', import.meta.url))
if (!existsSync(resolve(root, 'index.html'))) {
  console.error('Falta la compilación de producción. Ejecuta pnpm install y luego pnpm build.')
  process.exit(1)
}

const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
}
const authority = host + ':' + port
const address = 'http://' + authority

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff')
  if (request.headers.host !== authority) {
    response.writeHead(421).end()
    return
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  let target
  try {
    const path = decodeURIComponent(new URL(request.url, address).pathname)
    if (path.includes('\\') || path.includes('\0')) throw new Error('Ruta inválida')
    target = resolve(root, '.' + (path === '/' ? '/index.html' : path))
    if (!target.startsWith(root + sep) || !contentTypes[extname(target)]) throw new Error('Ruta inválida')
    const entry = await stat(target)
    if (!entry.isFile()) throw new Error('Archivo inválido')
    response.setHeader('Content-Type', contentTypes[extname(target)])
    response.setHeader('Content-Length', entry.size)
    response.setHeader('Cache-Control', 'no-cache')
  } catch {
    response.writeHead(404).end('Archivo no encontrado.')
    return
  }
  if (request.method === 'HEAD') response.end()
  else createReadStream(target).on('error', () => response.destroy()).pipe(response)
})
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? `El puerto ${port} está ocupado. Cierra la otra instancia antes de iniciar AuraPads.`
    : `No se pudo iniciar el servidor: ${error.message}`)
  process.exitCode = 1
})
server.listen(port, host, () => {
  console.log(`AuraPads está disponible en ${address}. Pulsa Ctrl+C para cerrar.`)
  if (process.argv.includes('--open') && process.platform === 'win32') {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {
      detached: true, stdio: 'ignore', windowsHide: true,
    })
    browser.on('error', () => console.error(`Abre manualmente ${address} en el navegador.`))
    browser.unref()
  }
})
